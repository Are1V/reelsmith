import { describe, expect, it } from 'vitest';
import { energyEnvelope, meanEnergy, silenceAwareWindows, SAMPLE_RATE } from './audio';
import { STYLES, customize, emojiFor, isRTL, lineAt } from './captions';
import { cropRect, outputSize } from './geometry';
import { fresh, record, redo, undo } from './history';
import { heatmap, scoreSentences, suggestClips } from './hookRadar';
import { levelAt } from './scene';
import type { Line, Word } from './types';

describe('history', () => {
  it('undoes and redoes', () => {
    let h = fresh(1);
    h = record(h, 2);
    h = record(h, 3);
    h = undo(h);
    expect(h.present).toBe(2);
    h = undo(h);
    h = undo(h); // nothing left: no-op
    expect(h.present).toBe(1);
    h = redo(h);
    expect(h.present).toBe(2);
    h = record(h, 9); // a new edit clears the redo stack
    expect(redo(h).present).toBe(9);
  });

  it('ignores no-op edits and caps its size', () => {
    let h = fresh(0);
    expect(record(h, 0)).toBe(h);
    for (let i = 1; i <= 250; i++) h = record(h, i);
    expect(h.past.length).toBe(100);
  });
});

describe('geometry', () => {
  it('crops 16:9 to 9:16 with even sizes', () => {
    const c = cropRect(1920, 1080, '9:16', 0.5);
    expect(c.height).toBe(1080);
    expect(c.width % 2).toBe(0);
    expect(c.width / c.height).toBeCloseTo(9 / 16, 2);
    expect(c.left).toBe(Math.round((1920 - c.width) / 2));
    expect(cropRect(1920, 1080, '9:16', 0).left).toBe(0);
    expect(cropRect(1920, 1080, '9:16', 1).left).toBe(1920 - c.width);
  });

  it('crops tall video to 16:9 vertically centred', () => {
    const c = cropRect(1080, 1920, '16:9', 0.5);
    expect(c.width).toBe(1080);
    expect(c.top).toBeGreaterThan(0);
  });

  it('sizes outputs', () => {
    expect(outputSize('9:16', false)).toEqual({ width: 720, height: 1280 });
    expect(outputSize('9:16', true)).toEqual({ width: 1080, height: 1920 });
    expect(outputSize('16:9', false)).toEqual({ width: 1280, height: 720 });
    expect(outputSize('1:1', true)).toEqual({ width: 1920, height: 1920 });
  });
});

describe('audio', () => {
  it('normalises the energy envelope', () => {
    const a = new Float32Array(SAMPLE_RATE * 2);
    for (let i = SAMPLE_RATE; i < a.length; i++) a[i] = Math.sin(i / 5) * 0.5;
    const env = energyEnvelope(a);
    expect(env.length).toBe(20);
    expect(env[2]).toBe(0);
    expect(env[15]).toBeCloseTo(1, 1);
    expect(meanEnergy(env, 0, 1)).toBe(0);
  });

  it('windows cover the whole file and cut at the quietest point', () => {
    const duration = 95;
    const env = new Float32Array(duration * 10).fill(1);
    env[250] = 0; // a pause at 25 s
    const wins = silenceAwareWindows(env, duration);
    expect(wins[0]).toEqual([0, 25]);
    expect(wins[wins.length - 1][1]).toBe(duration);
    for (let i = 1; i < wins.length; i++) expect(wins[i][0]).toBe(wins[i - 1][1]);
    for (const [a, b] of wins) expect(b - a).toBeLessThanOrEqual(29.5);
  });

  it('measures loudness for the audiogram', () => {
    const a = new Float32Array(SAMPLE_RATE * 2);
    for (let i = SAMPLE_RATE; i < a.length; i++) a[i] = Math.sin(i / 3) * 0.4;
    expect(levelAt(a, 0.5)).toBe(0);
    expect(levelAt(a, 1.5)).toBeGreaterThan(0.5);
    expect(levelAt(a, 99)).toBe(0);
  });
});

describe('captions', () => {
  const line = (start: number, end: number): Line => ({ words: [{ text: 'x', start, end }], start, end, text: 'x' });
  const lines = [line(1, 2), line(2.2, 3), line(10, 11)];

  it('finds the visible line, holding briefly after it ends', () => {
    expect(lineAt(lines, 0.5)).toBeNull();
    expect(lineAt(lines, 1.5)).toBe(lines[0]);
    expect(lineAt(lines, 2.1)).toBe(lines[0]);
    expect(lineAt(lines, 2.5)).toBe(lines[1]);
    expect(lineAt(lines, 3.2)).toBe(lines[1]);
    expect(lineAt(lines, 5)).toBeNull();
  });

  it('detects right-to-left text', () => {
    expect(isRTL('سلام')).toBe(true);
    expect(isRTL('שלום')).toBe(true);
    expect(isRTL('hello')).toBe(false);
  });

  it('maps words to emoji', () => {
    expect(emojiFor('Money!')).toBe('💰');
    expect(emojiFor('table')).toBeNull();
  });

  it('applies tweaks to a style', () => {
    const karaoke = STYLES.find((s) => s.id === 'karaoke')!;
    const highlight = STYLES.find((s) => s.id === 'highlight')!;
    const k = customize(karaoke, { scale: 2, color: '#00ff00', upper: false });
    expect(k.size).toBeCloseTo(karaoke.size * 2);
    expect(k.active).toBe('#00ff00');
    expect(k.upper).toBe(false);
    expect(customize(highlight, { scale: 1, color: '#00ff00', upper: null }).activeBox).toBe('#00ff00');
    expect(karaoke.active).toBe('#ffe14d'); // presets are never mutated
  });
});

describe('Hook Radar', () => {
  // 60 s of talk: calm sentences, with one loud question with a number in the middle.
  const words: Word[] = [];
  const env = new Float32Array(600).fill(0.3);
  const say = (text: string, start: number) =>
    text.split(' ').forEach((t, i) => words.push({ text: t, start: start + i * 0.4, end: start + i * 0.4 + 0.35 }));
  for (let s = 0; s < 60; s += 6) {
    if (s === 30) {
      say('Why do 90% of people get this wrong?', s);
      env.fill(1, 300, 340);
    } else say('This is a calm and ordinary sentence.', s);
  }

  it('explains why a sentence scores', () => {
    const sentences = scoreSentences(words, env);
    const hook = sentences.find((s) => s.text.startsWith('Why'))!;
    expect(hook.reasons).toEqual(expect.arrayContaining(['Asks a question', 'Specific numbers', 'Curiosity words', 'High energy']));
    expect(hook.score).toBe(Math.max(...sentences.map((s) => s.score)));
  });

  it('suggests non-overlapping clips within the length limits, best first', () => {
    const clips = suggestClips(scoreSentences(words, env), 10, 20, 3);
    expect(clips.length).toBeGreaterThan(0);
    expect(clips[0].title.startsWith('Why')).toBe(true);
    for (const c of clips) {
      expect(c.end - c.start).toBeGreaterThanOrEqual(10);
      expect(c.end - c.start).toBeLessThanOrEqual(21);
      expect(c.score).toBeGreaterThanOrEqual(60);
      expect(c.score).toBeLessThanOrEqual(99);
    }
    for (let i = 0; i < clips.length; i++)
      for (let j = i + 1; j < clips.length; j++) expect(clips[i].end <= clips[j].start || clips[i].start >= clips[j].end).toBe(true);
  });

  it('builds a per-second heatmap', () => {
    const heat = heatmap(scoreSentences(words, env), 60);
    expect(heat).toHaveLength(60);
    expect(Math.max(...heat)).toBe(1);
    expect(heat.indexOf(1)).toBeGreaterThanOrEqual(30);
  });
});
