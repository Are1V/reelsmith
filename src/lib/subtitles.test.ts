import { describe, expect, it } from 'vitest';
import { buildLines, formatTime, parseSubtitles, toSRT, toTXT, toVTT } from './subtitles';
import type { Word } from './types';

const sentence = (text: string, start: number, step = 0.3): Word[] =>
  text.split(' ').map((t, i) => ({ text: t, start: start + i * step, end: start + i * step + step * 0.9 }));

describe('buildLines', () => {
  it('breaks on long pauses', () => {
    const words = [...sentence('one two', 0), ...sentence('three four', 5)];
    expect(buildLines(words, 40).map((l) => l.text)).toEqual(['one two', 'three four']);
  });

  it('respects the character limit', () => {
    const lines = buildLines(sentence('a quick brown fox jumps over the lazy dog again', 0, 0.2), 12);
    for (const l of lines) expect(l.text.length).toBeLessThanOrEqual(12);
    expect(lines.map((l) => l.text).join(' ')).toBe('a quick brown fox jumps over the lazy dog again');
  });

  it('keeps line timings from its words', () => {
    const [line] = buildLines(sentence('hi there', 1), 40);
    expect(line.start).toBe(1);
    expect(line.end).toBeCloseTo(1.57);
  });
});

describe('writers', () => {
  const lines = buildLines([...sentence('Hello world.', 0.5), ...sentence('Second line', 3725.25)], 40);

  it('writes SRT', () => {
    expect(toSRT(lines)).toBe('1\n00:00:00,500 --> 00:00:01,070\nHello world.\n\n2\n01:02:05,250 --> 01:02:05,820\nSecond line\n');
  });

  it('writes VTT', () => {
    expect(toVTT(lines).startsWith('WEBVTT\n\n00:00:00.500 --> 00:00:01.070\nHello world.')).toBe(true);
  });

  it('writes plain text with sentence breaks', () => {
    expect(toTXT(sentence('Hi. How are you? Fine', 0))).toBe('Hi.\nHow are you?\nFine');
  });

  it('formats times', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65.9)).toBe('1:05');
    expect(formatTime(3600)).toBe('60:00');
  });
});

describe('parseSubtitles', () => {
  it('reads SRT with a BOM, CRLF line endings and tags', () => {
    const srt = '﻿1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>Hello</i> {\\an8}big\r\nworld\r\n\r\n2\r\n00:00:04,500 --> 00:00:05,000\r\nBye\r\n';
    const words = parseSubtitles(srt);
    expect(words.map((x) => x.text)).toEqual(['Hello', 'big', 'world', 'Bye']);
    expect(words[0].start).toBe(1);
    expect(words[2].end).toBeCloseTo(3);
    expect(words[3]).toEqual({ text: 'Bye', start: 4.5, end: 5 });
  });

  it('shares a cue between words by length', () => {
    const [a, b] = parseSubtitles('1\n00:00:00,000 --> 00:00:01,000\nI understand\n');
    expect(a.end - a.start).toBeLessThan(b.end - b.start);
    expect(a.end).toBeCloseTo(b.start);
  });

  it('reads VTT with short timestamps and cue settings', () => {
    const vtt = 'WEBVTT\n\nNOTE made by hand\n\nintro\n00:01.000 --> 00:02.500 align:start\nسلام دنیا\n';
    const words = parseSubtitles(vtt);
    expect(words.map((x) => x.text)).toEqual(['سلام', 'دنیا']);
    expect(words[0].start).toBe(1);
    expect(words[1].end).toBeCloseTo(2.5);
  });

  it('round-trips its own SRT output', () => {
    const lines = buildLines([...sentence('This is a test.', 0), ...sentence('Of the round trip', 3)], 40);
    const back = parseSubtitles(toSRT(lines));
    expect(back.map((x) => x.text).join(' ')).toBe('This is a test. Of the round trip');
    expect(back[0].start).toBe(0);
  });

  it('ignores garbage', () => {
    expect(parseSubtitles('just some text\nwithout cues')).toEqual([]);
    expect(parseSubtitles('1\n00:00:05,000 --> 00:00:01,000\nbackwards\n')).toEqual([]);
  });
});
