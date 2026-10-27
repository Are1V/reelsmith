import { ENERGY_HOP, meanEnergy, silenceAwareWindows } from './audio';
import type { TranscribeOptions, Word } from './types';
import type { WorkerMessage, WorkerRequest } from './transcribe.worker';

export type TranscribeEvents = {
  onDevice(device: 'webgpu' | 'wasm'): void;
  onLoading(progress: number): void;
  onWords(words: Word[], done: number, total: number): void;
};

/** Runs Whisper in a Web Worker, streaming words back window by window. Returns a cancel function. */
export function transcribe(
  audio: Float32Array,
  env: Float32Array,
  opts: TranscribeOptions,
  events: TranscribeEvents,
): { promise: Promise<void>; cancel: () => void } {
  const worker = new Worker(new URL('./transcribe.worker.ts', import.meta.url), { type: 'module' });
  const duration = env.length * ENERGY_HOP;
  const windows = silenceAwareWindows(env, Math.min(duration, audio.length / 16000));
  const silent = windows.map(([s, e]) => meanEnergy(env, s, e) < 0.02);

  const promise = new Promise<void>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const m = e.data;
      if (m.type === 'device') events.onDevice(m.device);
      else if (m.type === 'loading') events.onLoading(m.progress);
      else if (m.type === 'words') events.onWords(m.words, m.done, m.total);
      else if (m.type === 'done') {
        worker.terminate();
        resolve();
      } else if (m.type === 'error') {
        worker.terminate();
        reject(new Error(m.message));
      }
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message || 'Transcription worker crashed'));
    };
    const req: WorkerRequest = { audio, windows, silent, ...opts };
    worker.postMessage(req);
  });

  return { promise, cancel: () => worker.terminate() };
}
