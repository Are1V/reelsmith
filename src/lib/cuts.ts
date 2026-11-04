/**
 * Jump cuts: work out which parts of the source survive when long pauses, filler words
 * ("um", "uh") and hand-deleted words are removed. The preview, the captions and the
 * exporter all read the same list of kept segments, so they always agree.
 */
import type { Clip, Word } from './types';

/** A kept stretch of the source, in seconds. */
export type Segment = [start: number, end: number];

export type CutOptions = {
  /** Remove pauses longer than this many seconds, or null to keep every pause. */
  silence: number | null;
  /** Remove filler words. */
  fillers: boolean;
};

export const NO_CUTS: CutOptions = { silence: null, fillers: false };

// Breathing room kept before and after each word so cuts sound natural, not clipped.
const LEAD = 0.08;
const TAIL = 0.15;
// Segments closer than this are merged: a 30 ms jump is just a glitch.
const MIN_GAP = 0.05;

// Only unambiguous hesitation sounds. Words like "like" or "so" carry meaning too often.
const FILLER = /^(u+[hm]+|e+r+m+|a+h+|h+m+|m+h*m+|e+u+h+|ä+h+m*|ö+h+m*|e+h+m*|uhhuh)$/;

export const isFiller = (text: string) => FILLER.test(text.toLowerCase().replace(/[^\p{L}]/gu, ''));

export const isRemoved = (w: Word, opts: CutOptions) => !!w.cut || (opts.fillers && isFiller(w.text));

/** Words that will be heard (and captioned) after cuts. */
export const keptWords = (words: Word[], opts: CutOptions) => words.filter((w) => !isRemoved(w, opts));

export function keptSegments(words: Word[], clip: Clip, opts: CutOptions): Segment[] {
  const inClip = words.filter((w) => w.end > clip.start && w.start < clip.end);
  const removed = (w: Word) => isRemoved(w, opts);
  if (!inClip.length || (opts.silence === null && !inClip.some(removed))) return [[clip.start, clip.end]];

  // Padded span around every kept word; padding never reaches into a removed neighbour.
  type Span = { a: number; b: number; ws: number; we: number };
  const spans: Span[] = [];
  inClip.forEach((w, i) => {
    if (removed(w)) return;
    const prev = inClip[i - 1];
    const next = inClip[i + 1];
    let a = w.start - LEAD;
    let b = w.end + TAIL;
    if (prev && removed(prev)) a = Math.max(a, prev.end);
    if (next && removed(next)) b = Math.min(b, next.start);
    spans.push({
      a: Math.max(clip.start, Math.min(a, w.start)),
      b: Math.min(clip.end, Math.max(b, w.end)),
      ws: w.start,
      we: w.end,
    });
  });
  if (!spans.length) return [];

  // Between two kept words (raw times): a long pause goes entirely; otherwise only the
  // removed words go, and the natural pauses around them stay.
  const silent = (from: number, to: number) => opts.silence !== null && to - from > opts.silence + 1e-6;
  const removedIn = (from: number, to: number) =>
    inClip.filter((w) => removed(w) && (w.start + w.end) / 2 > from && (w.start + w.end) / 2 < to);

  const out: Segment[] = [];
  const first = spans[0];
  const lead = removedIn(clip.start, first.ws);
  let cur: Segment = [silent(clip.start, first.ws) ? first.a : lead.length ? lead[lead.length - 1].end : clip.start, first.b];
  for (let i = 1; i < spans.length; i++) {
    const [p, s] = [spans[i - 1], spans[i]];
    const gone = removedIn(p.we, s.ws);
    if (silent(p.we, s.ws)) {
      out.push(cur);
      cur = [s.a, s.b];
    } else if (gone.length) {
      cur[1] = Math.max(cur[1], gone[0].start);
      out.push(cur);
      cur = [gone[gone.length - 1].end, s.b];
    } else cur[1] = Math.max(cur[1], s.b);
  }
  const last = spans[spans.length - 1];
  const tail = removedIn(last.we, clip.end);
  if (!silent(last.we, clip.end)) cur[1] = tail.length ? Math.max(cur[1], tail[0].start) : clip.end;
  out.push(cur);

  const merged: Segment[] = [];
  for (const s of out) {
    const prev = merged[merged.length - 1];
    if (prev && s[0] - prev[1] < MIN_GAP) prev[1] = Math.max(prev[1], s[1]);
    else merged.push([s[0], s[1]]);
  }
  return merged;
}

export const outputDuration = (segs: Segment[]) => segs.reduce((n, [a, b]) => n + (b - a), 0);

/** Position of source time t on the cut timeline (gaps collapse to the previous cut). */
export function sourceToOutput(segs: Segment[], t: number): number {
  let out = 0;
  for (const [a, b] of segs) {
    if (t <= a) return out;
    if (t < b) return out + (t - a);
    out += b - a;
  }
  return out;
}

/**
 * During playback: if t sits in a removed gap between kept segments, where to jump to.
 * Returns null when t is kept, before the first segment or past the last one.
 */
export function skipTarget(segs: Segment[], t: number): number | null {
  for (let i = 0; i < segs.length; i++) {
    const [a, b] = segs[i];
    if (t < a - 0.02) return i === 0 ? null : a;
    if (t < b) return null;
  }
  return null;
}
