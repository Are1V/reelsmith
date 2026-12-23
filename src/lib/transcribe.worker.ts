/// <reference lib="webworker" />
import { env, pipeline, type ProgressInfo } from '@huggingface/transformers';
// ONNX Runtime (the engine that runs Whisper) is served from this site, not from a CDN: no
// third-party code runs in the app, the service worker can cache it for offline use, and the
// Content-Security-Policy stays closed. These files come from the same onnxruntime-web package
// Transformers.js uses (see src/lib/ort.test.ts), so the engine and its glue code always match.
import asyncifyMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import asyncifyWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import plainMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import plainWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type { ModelSize, Word } from './types';

/** Safari before 26 without WebGPU needs the plain build: the same rule Transformers.js applies. */
function oldSafariWithoutGpu() {
  const ua = navigator.userAgent;
  const safari = (navigator.vendor || '').includes('Apple') && !/CriOS|FxiOS|EdgiOS|OPiOS|mercury|brave/i.test(ua) && !ua.includes('Chrome') && !ua.includes('Android');
  const version = Number(ua.match(/Version\/(\d+)/)?.[1] ?? 99);
  return safari && version < 26 && !('gpu' in navigator);
}

const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } };
if (onnx.wasm) onnx.wasm.wasmPaths = oldSafariWithoutGpu() ? { mjs: plainMjs, wasm: plainWasm } : { mjs: asyncifyMjs, wasm: asyncifyWasm };

export type WorkerRequest = {
  audio: Float32Array;
  windows: [number, number][];
  /** Windows too quiet to contain speech; skipped to avoid Whisper hallucinations. */
  silent: boolean[];
  model: ModelSize;
  language: string;
  translate: boolean;
};

export type WorkerMessage =
  | { type: 'device'; device: 'webgpu' | 'wasm' }
  | { type: 'loading'; progress: number }
  | { type: 'words'; words: Word[]; done: number; total: number }
  | { type: 'done' }
  | { type: 'error'; message: string };

const SAMPLE_RATE = 16000;
const post = (m: WorkerMessage) => self.postMessage(m);

type Chunk = { text: string; timestamp: [number, number | null] };
type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string; chunks?: Chunk[] }>;

let asr: Asr | null = null;
let loadedKey = '';

async function detectDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    if (gpu && (await gpu.requestAdapter())) return 'webgpu';
  } catch {
    /* fall through */
  }
  return 'wasm';
}

async function load(model: ModelSize) {
  const device = await detectDevice();
  post({ type: 'device', device });
  const key = `${model}:${device}`;
  if (asr && loadedKey === key) return;
  asr = (await pipeline('automatic-speech-recognition', `onnx-community/whisper-${model}_timestamped`, {
    device,
    dtype:
      device === 'webgpu'
        ? { encoder_model: 'fp32', decoder_model_merged: 'q4' }
        : { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: (p: ProgressInfo) => {
      if (p.status === 'progress_total') post({ type: 'loading', progress: p.progress });
    },
  })) as unknown as Asr;
  loadedKey = key;
}

/** Fallback when word-level alignment fails: spread a segment's words evenly over its duration. */
function interpolateWords(chunks: Chunk[], windowEnd: number): Word[] {
  const words: Word[] = [];
  for (const c of chunks) {
    const [s, e0] = c.timestamp;
    const e = e0 ?? windowEnd;
    const parts = c.text.trim().split(/\s+/).filter(Boolean);
    const totalChars = parts.reduce((n, p) => n + p.length, 0) || 1;
    let t = s;
    for (const p of parts) {
      const d = ((e - s) * p.length) / totalChars;
      words.push({ text: p, start: t, end: t + d });
      t += d;
    }
  }
  return words;
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const { audio, windows, silent, model, language, translate } = e.data;
  try {
    await load(model);
    const base = {
      language: language || null,
      task: translate ? 'translate' : 'transcribe',
    };
    for (let i = 0; i < windows.length; i++) {
      const [ws, we] = windows[i];
      let words: Word[] = [];
      if (!silent[i]) {
        const slice = audio.subarray(Math.floor(ws * SAMPLE_RATE), Math.floor(we * SAMPLE_RATE));
        try {
          const out = await asr!(slice, { ...base, return_timestamps: 'word' });
          words = (out.chunks ?? []).map((c) => ({
            text: c.text.trim(),
            start: c.timestamp[0],
            end: c.timestamp[1] ?? we - ws,
          }));
        } catch {
          const out = await asr!(slice, { ...base, return_timestamps: true });
          words = interpolateWords(out.chunks ?? [], we - ws);
        }
        words = words
          .filter((w) => w.text)
          .map((w) => ({ text: w.text, start: w.start + ws, end: Math.max(w.end, w.start + 0.05) + ws }));
      }
      post({ type: 'words', words, done: i + 1, total: windows.length });
    }
    post({ type: 'done' });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
