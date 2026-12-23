/// <reference lib="webworker" />
// Translates sentences with Meta's NLLB-200 (600M, 8-bit), on the device. The model downloads
// once from Hugging Face and is then cached by the browser, so later translations work offline.
import { pipeline, type ProgressInfo } from '@huggingface/transformers';
import './ortLocal';

export type TranslateRequest = {
  texts: string[];
  /** FLORES-200 codes, e.g. pes_Arab -> eng_Latn. */
  src: string;
  tgt: string;
};

export type TranslateMessage =
  | { type: 'loading'; progress: number }
  | { type: 'text'; index: number; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

// Keep in step with NLLB_MODEL in translate.ts (used to tell whether it is already downloaded).
const MODEL = 'Xenova/nllb-200-distilled-600M';
const post = (m: TranslateMessage) => self.postMessage(m);

type Translator = (text: string, opts: Record<string, unknown>) => Promise<{ translation_text: string }[] | { translation_text: string }>;
let translator: Translator | null = null;

self.onmessage = async (e: MessageEvent<TranslateRequest>) => {
  const { texts, src, tgt } = e.data;
  try {
    // 8-bit weights run on the CPU (WebAssembly); WebGPU has no fast path for them.
    translator ??= (await pipeline('translation', MODEL, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: (p: ProgressInfo) => {
        if (p.status === 'progress_total') post({ type: 'loading', progress: p.progress });
      },
    })) as unknown as Translator;
    for (let i = 0; i < texts.length; i++) {
      const out = await translator(texts[i], { src_lang: src, tgt_lang: tgt, max_new_tokens: 256 });
      post({ type: 'text', index: i, text: (Array.isArray(out) ? out[0] : out).translation_text.trim() });
    }
    post({ type: 'done' });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
