import { describe, expect, it } from 'vitest';
import { NO_CUTS, isFiller, keptSegments, keptWords, outputDuration, skipTarget, sourceToOutput } from './cuts';
import type { Word } from './types';

const w = (text: string, start: number, end: number, cut?: boolean): Word => ({ text, start, end, ...(cut ? { cut } : {}) });
const close = (segs: [number, number][], expected: [number, number][]) => {
  expect(segs).toHaveLength(expected.length);
  segs.forEach(([a, b], i) => {
    expect(a).toBeCloseTo(expected[i][0], 5);
    expect(b).toBeCloseTo(expected[i][1], 5);
  });
};

describe('isFiller', () => {
  it.each(['um', 'Um,', 'uh', 'uhm', 'umm', 'Uhh...', 'erm', 'hmm', 'mhm', 'ah', 'euh', 'ähm', 'eh'])('%s is a filler', (t) => {
    expect(isFiller(t)).toBe(true);
  });
  it.each(['umbrella', 'her', 'er', 'a', 'I', 'hum', 'ahead', 'so', 'like', 'مم'])('%s is not', (t) => {
    expect(isFiller(t)).toBe(false);
  });
});

describe('keptSegments', () => {
  const talk = [w('Hello', 0.2, 0.6), w('there.', 0.7, 1.0), w('So', 3.0, 3.2), w('um', 3.3, 3.6), w('listen.', 3.7, 4.2)];
  const clip = { start: 0, end: 5 };

  it('keeps the whole clip when nothing is cut', () => {
    close(keptSegments(talk, clip, NO_CUTS), [[0, 5]]);
  });

  it('keeps the whole clip when it has no words', () => {
    close(keptSegments(talk, { start: 10, end: 12 }, { silence: 0.5, fillers: true }), [[10, 12]]);
  });

  it('removes long pauses, keeping a little breathing room', () => {
    // Leading 0.2 s is short; the 2 s pause goes; the trailing 0.8 s pause goes too.
    close(keptSegments(talk, clip, { silence: 0.6, fillers: false }), [
      [0, 1.15],
      [2.92, 4.35],
    ]);
  });

  it('removes filler words without padding into them', () => {
    close(keptSegments(talk, clip, { silence: null, fillers: true }), [
      [0, 3.3],
      [3.6, 5],
    ]);
  });

  it('honours words cut by hand', () => {
    const edited = talk.map((x) => (x.text === 'there.' ? { ...x, cut: true } : x));
    close(keptSegments(edited, clip, NO_CUTS), [
      [0, 0.7],
      [1.0, 5],
    ]);
  });

  it('trims a leading pause and a leading filler', () => {
    const words = [w('Uh', 0.5, 0.8), w('okay', 2.0, 2.4)];
    close(keptSegments(words, { start: 0, end: 3 }, { silence: 0.6, fillers: true }), [[1.92, 3]]);
  });

  it('returns nothing when every word is cut', () => {
    expect(keptSegments([w('um', 0, 1), w('uh', 1, 2)], { start: 0, end: 2 }, { silence: null, fillers: true })).toEqual([]);
  });

  it('merges segments that end up touching', () => {
    // Pauses of 0.3 s with a 0.2 s threshold: the padding (0.23 s) nearly bridges them.
    const words = [w('a', 0, 0.5), w('b', 0.8, 1.2), w('c', 1.5, 2)];
    const segs = keptSegments(words, { start: 0, end: 2 }, { silence: 0.2, fillers: false });
    for (let i = 1; i < segs.length; i++) expect(segs[i][0] - segs[i - 1][1]).toBeGreaterThanOrEqual(0.05);
    expect(outputDuration(segs)).toBeLessThan(2);
  });

  it('never extends past the clip', () => {
    const segs = keptSegments(talk, { start: 0.65, end: 3.9 }, { silence: 0.6, fillers: true });
    expect(segs[0][0]).toBeGreaterThanOrEqual(0.65);
    expect(segs[segs.length - 1][1]).toBeLessThanOrEqual(3.9);
  });
});

describe('timeline helpers', () => {
  const segs: [number, number][] = [
    [1, 2],
    [4, 6],
  ];

  it('sums kept time', () => {
    expect(outputDuration(segs)).toBe(3);
  });

  it('maps source time onto the cut timeline', () => {
    expect(sourceToOutput(segs, 0)).toBe(0);
    expect(sourceToOutput(segs, 1.5)).toBe(0.5);
    expect(sourceToOutput(segs, 3)).toBe(1);
    expect(sourceToOutput(segs, 5)).toBe(2);
    expect(sourceToOutput(segs, 9)).toBe(3);
  });

  it('jumps over removed gaps only', () => {
    expect(skipTarget(segs, 0.5)).toBeNull(); // before the clip: leave it alone
    expect(skipTarget(segs, 1.5)).toBeNull();
    expect(skipTarget(segs, 2.5)).toBe(4);
    expect(skipTarget(segs, 5)).toBeNull();
    expect(skipTarget(segs, 7)).toBeNull();
  });

  it('filters words for captions', () => {
    expect(keptWords([w('um', 0, 1), w('hi', 1, 2), w('x', 2, 3, true)], { silence: null, fillers: true }).map((x) => x.text)).toEqual(['hi']);
  });
});
