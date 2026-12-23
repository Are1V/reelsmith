import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = (path: string) => JSON.parse(readFileSync(new URL(`../../node_modules/${path}/package.json`, import.meta.url), 'utf8'));

describe('ONNX Runtime files', () => {
  // transcribe.worker.ts serves ONNX Runtime's WASM and glue from this site. They must come from
  // the exact onnxruntime-web version Transformers.js was built against, or the engine breaks.
  it('match the version Transformers.js depends on', () => {
    const wanted = pkg('@huggingface/transformers').dependencies['onnxruntime-web'];
    expect(pkg('onnxruntime-web').version).toBe(wanted.replace(/^[\^~]/, ''));
  });
});
