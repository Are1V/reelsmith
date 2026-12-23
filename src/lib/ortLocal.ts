// ONNX Runtime (the engine that runs the AI models) is served from this site, not from a CDN:
// no third-party code runs in the app, the service worker can cache it for offline use, and the
// Content-Security-Policy stays closed. These files come from the same onnxruntime-web package
// Transformers.js uses (see src/lib/ort.test.ts), so the engine and its glue code always match.
// Import this module once, first, in every worker that runs a model.
import { env } from '@huggingface/transformers';
import asyncifyMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import asyncifyWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import plainMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import plainWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

/** Safari before 26 without WebGPU needs the plain build: the same rule Transformers.js applies. */
function oldSafariWithoutGpu() {
  const ua = navigator.userAgent;
  const safari = (navigator.vendor || '').includes('Apple') && !/CriOS|FxiOS|EdgiOS|OPiOS|mercury|brave/i.test(ua) && !ua.includes('Chrome') && !ua.includes('Android');
  const version = Number(ua.match(/Version\/(\d+)/)?.[1] ?? 99);
  return safari && version < 26 && !('gpu' in navigator);
}

const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } };
if (onnx.wasm) onnx.wasm.wasmPaths = oldSafariWithoutGpu() ? { mjs: plainMjs, wasm: plainWasm } : { mjs: asyncifyMjs, wasm: asyncifyWasm };
