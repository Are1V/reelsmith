/**
 * Caption translation, on the device.
 *
 * The transcript is split into sentences (whole thoughts translate far better than caption
 * fragments) and each sentence is translated by:
 *   - the browser's built-in translator (Chrome) when it covers the language pair: fast and small;
 *   - otherwise Meta's NLLB-200 model in a worker: 200 languages, one ~900 MB download, then offline.
 *
 * Translated text has no word timings of its own, so its words are spread over the moments the
 * speaker is actually talking in that sentence. Captions then follow the voice, and still line up
 * after jump cuts remove the pauses.
 */
import { isFiller } from './cuts';
import { languageByCode, type Language } from './languages';
import type { Word } from './types';
import type { TranslateRequest, TranslateMessage } from './translate.worker';

export type Engine = 'browser' | 'nllb';

/** One translated sentence: when it is spoken, what was said, and its translation. */
export type Cue = { start: number; end: number; source: string; text: string };

export type Translation = { from: string; to: string; engine: Engine; cues: Cue[] };

const SENTENCE_END = /[.!?。؟！？]$/;

/** The sentences to translate, from the words that are heard (fillers and cut words left out). */
export function sourceCues(words: Word[], maxWords = 28): Cue[] {
  const cues: Cue[] = [];
  let cur: Word[] = [];
  const flush = () => {
    const spoken = cur.filter((w) => !isFiller(w.text));
    if (spoken.length) cues.push({ start: spoken[0].start, end: spoken[spoken.length - 1].end, source: spoken.map((w) => w.text).join(' '), text: '' });
    cur = [];
  };
  for (const w of words) {
    if (cur.length && w.start - cur[cur.length - 1].end > 1.0) flush();
    cur.push(w);
    // End at the sentence; a long run-on sentence may end at a comma, and must end eventually.
    if (SENTENCE_END.test(w.text) || (cur.length >= maxWords && /[,،;:]$/.test(w.text)) || cur.length >= maxWords + 10) flush();
  }
  flush();
  return cues;
}

/** Words of a translated sentence. Languages written without spaces are split into words, so captions can wrap. */
export function splitWords(text: string, lang: string): string[] {
  const t = text.trim();
  if (!t) return [];
  if (/\s/.test(t)) return t.split(/\s+/);
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const out: string[] = [];
    for (const s of new Intl.Segmenter(lang, { granularity: 'word' }).segment(t)) {
      // Punctuation stays with the word before it.
      if (s.isWordLike || !out.length) out.push(s.segment);
      else out[out.length - 1] += s.segment;
    }
    return out;
  }
  return t.match(/.{1,6}/gsu) ?? [t];
}

/**
 * Caption words for a translation: each sentence's words spread over the times its original
 * words are heard (`heard` = the transcript after cuts), weighted by length.
 */
export function translatedWords(cues: Cue[], heard: Word[], lang: string): Word[] {
  const out: Word[] = [];
  let k = 0;
  for (const cue of cues) {
    const slots: [number, number][] = [];
    while (k < heard.length && (heard[k].start + heard[k].end) / 2 < cue.start - 0.01) k++;
    for (let j = k; j < heard.length; j++) {
      const mid = (heard[j].start + heard[j].end) / 2;
      if (mid > cue.end + 0.01) break;
      if (heard[j].end > heard[j].start) slots.push([heard[j].start, heard[j].end]);
    }
    const parts = splitWords(cue.text, lang);
    if (!slots.length || !parts.length) continue;

    const total = slots.reduce((n, [a, b]) => n + (b - a), 0);
    const weights = parts.map((p) => [...p].length + 1);
    const sum = weights.reduce((a, b) => a + b, 0);
    // Speaking-time offset -> time in the video.
    const at = (offset: number) => {
      for (const [a, b] of slots) {
        if (offset <= b - a) return a + offset;
        offset -= b - a;
      }
      return slots[slots.length - 1][1];
    };
    let acc = 0;
    parts.forEach((text, i) => {
      const start = at((acc / sum) * total);
      acc += weights[i];
      const end = Math.max(at((acc / sum) * total), start + 0.05);
      out.push({ text, start, end });
    });
  }
  return out;
}

// ── Engines ──────────────────────────────────────────────────────────────────

type BrowserTranslator = { translate(text: string): Promise<string>; destroy?(): void };
type TranslatorApi = {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(o: { sourceLanguage: string; targetLanguage: string; monitor?(m: EventTarget): void }): Promise<BrowserTranslator>;
};
const translatorApi = () => (globalThis as { Translator?: TranslatorApi }).Translator;

/** Which engine will translate this pair. 'browser' only where the browser says it can. */
export async function engineFor(from: string, to: string): Promise<Engine> {
  const api = translatorApi();
  if (!api) return 'nllb';
  try {
    return (await api.availability({ sourceLanguage: from, targetLanguage: to })) === 'unavailable' ? 'nllb' : 'browser';
  } catch {
    return 'nllb';
  }
}

/** Size of the NLLB-200 download, for the warning shown before it starts. */
export const NLLB_DOWNLOAD_MB = 900;

const NLLB_MODEL = 'Xenova/nllb-200-distilled-600M';

/** True once the NLLB model is in the browser's cache (Transformers.js caches downloads by URL). */
export async function nllbCached(): Promise<boolean> {
  try {
    const cache = await caches.open('transformers-cache');
    return !!(await cache.match(`https://huggingface.co/${NLLB_MODEL}/resolve/main/onnx/decoder_model_merged_quantized.onnx`));
  } catch {
    return false;
  }
}

export type TranslateEvents = {
  /** 'download' while a model downloads (progress 0..1), 'translate' while sentences are done (done of total). */
  onProgress(phase: 'download' | 'translate', done: number, total: number): void;
};

/** Translate the cues' source text. Resolves with the same cues, translated. */
export function translateCues(
  cues: Cue[],
  from: string,
  to: string,
  engine: Engine,
  events: TranslateEvents,
): { promise: Promise<Translation>; cancel(): void } {
  const src = languageByCode(from);
  const tgt = languageByCode(to);
  let cancelled = false;
  let stop = () => {};
  const promise = (async (): Promise<Translation> => {
    if (!src || !tgt) throw new Error('Unknown language.');
    const texts = engine === 'browser' ? await withBrowser(cues, src, tgt, events, () => cancelled) : await withNllb(cues, src, tgt, events, (f) => (stop = f));
    return { from, to, engine, cues: cues.map((c, i) => ({ ...c, text: texts[i] ?? '' })) };
  })();
  return {
    promise,
    cancel: () => {
      cancelled = true;
      stop();
    },
  };
}

async function withBrowser(cues: Cue[], from: Language, to: Language, events: TranslateEvents, cancelled: () => boolean) {
  const api = translatorApi();
  if (!api) throw new Error("This browser doesn't have a built-in translator.");
  const translator = await api.create({
    sourceLanguage: from.code,
    targetLanguage: to.code,
    monitor: (m) => m.addEventListener('downloadprogress', (e) => events.onProgress('download', (e as ProgressEvent).loaded, 1)),
  });
  const out: string[] = [];
  try {
    for (let i = 0; i < cues.length; i++) {
      if (cancelled()) throw new Error('Translation cancelled.');
      out.push(await translator.translate(cues[i].source));
      events.onProgress('translate', i + 1, cues.length);
    }
  } finally {
    translator.destroy?.();
  }
  return out;
}

function withNllb(cues: Cue[], from: Language, to: Language, events: TranslateEvents, onStop: (f: () => void) => void): Promise<string[]> {
  // Keep the big model from being evicted when the device runs low on space.
  void navigator.storage?.persist?.().catch(() => undefined);
  const worker = new Worker(new URL('./translate.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<string[]>((resolve, reject) => {
    const out: string[] = new Array(cues.length).fill('');
    onStop(() => {
      worker.terminate();
      reject(new Error('Translation cancelled.'));
    });
    worker.onmessage = (e: MessageEvent<TranslateMessage>) => {
      const m = e.data;
      if (m.type === 'loading') events.onProgress('download', m.progress / 100, 1);
      else if (m.type === 'text') {
        out[m.index] = m.text;
        events.onProgress('translate', m.index + 1, cues.length);
      } else if (m.type === 'done') {
        worker.terminate();
        resolve(out);
      } else {
        worker.terminate();
        reject(new Error(m.message));
      }
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message || 'The translation worker stopped.'));
    };
    const req: TranslateRequest = { texts: cues.map((c) => c.source), src: from.nllb, tgt: to.nllb };
    worker.postMessage(req);
  });
}
