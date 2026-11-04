/**
 * Hook Radar — finds the moments most likely to work as short clips.
 *
 * No LLM needed: every sentence is scored from signals that are cheap, explainable and
 * mostly language-independent:
 *   - vocal energy (loudness compared with the rest of the video)
 *   - speaking pace (words per second compared with the speaker's average)
 *   - hook language (questions, numbers, "you", curiosity/contrast words)
 * Clips are then assembled from consecutive sentences, weighting the opening sentence
 * extra — a short lives or dies in its first three seconds.
 */
import { meanEnergy } from './audio';
import { isFiller } from './cuts';
import type { Word } from './types';

export type Sentence = { start: number; end: number; text: string; words: Word[]; score: number; reasons: string[] };
export type ClipSuggestion = { start: number; end: number; score: number; reasons: string[]; title: string };

const HOOK_WORDS = new Set(
  (
    'secret secrets nobody never always mistake mistakes truth actually stop imagine why how what crazy insane ' +
    'best worst biggest wrong problem hack trick easy simple fast money free warning shocking surprising ' +
    'love hate fear honestly literally everyone remember listen wait but however instead finally first last only'
  ).split(' '),
);

function splitSentences(words: Word[]): Omit<Sentence, 'score' | 'reasons'>[] {
  const out: Omit<Sentence, 'score' | 'reasons'>[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) out.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: cur.map((w) => w.text).join(' '), words: cur });
    cur = [];
  };
  for (const w of words) {
    if (cur.length && (w.start - cur[cur.length - 1].end > 1.0 || cur.length > 40)) flush();
    cur.push(w);
    if (/[.!?。؟！？]$/.test(w.text)) flush();
  }
  flush();
  return out;
}

const zscores = (xs: number[]) => {
  const mean = xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length || 1)) || 1;
  return xs.map((x) => (x - mean) / sd);
};

export function scoreSentences(words: Word[], env: Float32Array): Sentence[] {
  const raw = splitSentences(words);
  if (!raw.length) return [];
  const energyZ = zscores(raw.map((s) => meanEnergy(env, s.start, s.end)));
  const paceZ = zscores(raw.map((s) => s.words.length / Math.max(0.5, s.end - s.start)));

  return raw.map((s, i) => {
    const reasons: string[] = [];
    let lexical = 0;
    const lower = s.words.map((w) => w.text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''));
    if (/[?؟？]/.test(s.text)) {
      lexical += 1.2;
      reasons.push('Asks a question');
    }
    if (lower.some((w) => /\d/.test(w))) {
      lexical += 0.6;
      reasons.push('Specific numbers');
    }
    const hooks = lower.filter((w) => HOOK_WORDS.has(w)).length;
    if (hooks) {
      lexical += Math.min(1.5, hooks * 0.5);
      reasons.push('Curiosity words');
    }
    if (lower.some((w) => w === 'you' || w === "you're" || w === 'your')) {
      lexical += 0.4;
      reasons.push('Talks to "you"');
    }
    if (/!/.test(s.text)) lexical += 0.4;
    if (energyZ[i] > 0.8) reasons.push('High energy');
    if (paceZ[i] > 0.8) reasons.push('Fast-paced');
    const score = 0.45 * energyZ[i] + 0.25 * paceZ[i] + 0.6 * lexical;
    return { ...s, score, reasons };
  });
}

/** Per-second heat values (0..1) for the timeline strip. */
export function heatmap(sentences: Sentence[], duration: number): number[] {
  const secs = Math.max(1, Math.ceil(duration));
  const heat = new Array<number>(secs).fill(0);
  if (!sentences.length) return heat;
  const min = Math.min(...sentences.map((s) => s.score));
  const max = Math.max(...sentences.map((s) => s.score));
  for (const s of sentences) {
    const v = (s.score - min) / (max - min || 1);
    for (let t = Math.floor(s.start); t < Math.ceil(s.end) && t < secs; t++) heat[t] = Math.max(heat[t], v);
  }
  return heat;
}

/** Best non-overlapping clips between minLen and maxLen seconds. */
export function suggestClips(sentences: Sentence[], minLen = 15, maxLen = 60, count = 5): ClipSuggestion[] {
  const candidates: ClipSuggestion[] = [];
  for (let i = 0; i < sentences.length; i++) {
    let sum = sentences[i].score * 2; // the hook counts double
    let weight = 2;
    for (let j = i; j < sentences.length; j++) {
      if (j > i) {
        sum += sentences[j].score;
        weight += 1;
      }
      const len = sentences[j].end - sentences[i].start;
      if (len > maxLen) break;
      if (len < minLen) continue;
      // Prefer clips that end on a complete thought.
      const cleanEnd = /[.!?。؟！？]$/.test(sentences[j].text) ? 0.15 : 0;
      const score = sum / weight + cleanEnd;
      const reasons = [...new Set(sentences.slice(i, j + 1).flatMap((s) => s.reasons))];
      if (sentences[i].reasons.length) reasons.unshift(`Strong opening: ${sentences[i].reasons[0].toLowerCase()}`);
      const title = sentences[i].words.filter((w) => !isFiller(w.text)).map((w) => w.text).join(' ');
      candidates.push({
        start: Math.max(0, sentences[i].start - 0.15),
        end: sentences[j].end + 0.3,
        score,
        reasons: [...new Set(reasons)].slice(0, 4),
        title: title.length > 70 ? title.slice(0, 67) + '…' : title,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const picked: ClipSuggestion[] = [];
  for (const c of candidates) {
    if (picked.length >= count) break;
    if (picked.every((p) => c.end <= p.start || c.start >= p.end)) picked.push(c);
  }
  // Map scores to a friendly 0–100 "hook score".
  const top = picked[0]?.score ?? 1;
  const bottom = Math.min(...candidates.map((c) => c.score), 0);
  return picked.map((p) => ({ ...p, score: Math.round(60 + 39 * ((p.score - bottom) / (top - bottom || 1))) }));
}
