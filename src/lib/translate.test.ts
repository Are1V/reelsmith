import { describe, expect, it } from 'vitest';
import { LANGUAGES, guessLanguage, languageByCode } from './languages';
import { sourceCues, splitWords, translatedWords, type Cue } from './translate';
import type { Word } from './types';

/** Words spoken back to back from `start`, 0.4 s each. */
function words(text: string, start = 0): Word[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((t, i) => ({ text: t, start: start + i * 0.4, end: start + i * 0.4 + 0.36 }));
}

describe('languages', () => {
  it('has one entry per language, each with a valid NLLB code', () => {
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(LANGUAGES.length);
    expect(new Set(LANGUAGES.map((l) => l.nllb)).size).toBe(LANGUAGES.length);
    for (const l of LANGUAGES) expect(l.nllb).toMatch(/^[a-z]{3}_[A-Z][a-z]{3}$/);
    for (const code of ['ar', 'fa', 'prs', 'ps', 'ur', 'he', 'ckb']) expect(languageByCode(code)?.rtl).toBe(true);
    expect(languageByCode('en')?.rtl).toBeUndefined();
  });

  it.each([
    ['en', 'So what we are going to do today is talk about the thing that you need.'],
    ['es', 'Lo que vamos a hacer hoy es hablar de las cosas que no son muy fáciles.'],
    ['fr', 'Je pense que vous avez raison et que ce n’est pas une question pour elle.'],
    ['de', 'Ich glaube, das ist nicht die beste Idee, aber du kannst es mit mir versuchen.'],
    ['pt', 'Você não sabe que o problema é muito maior do que parece para a gente.'],
    ['tr', 'Bu çok güzel bir gün ve ben de seninle gitmek için hazırım ama daha erken.'],
    ['fa', 'این یک ویدیوی کوتاه است که می‌خواهم به شما نشان بدهم چگونه کار می‌کند.'],
    ['ps', 'زه غواړم چې تاسو ته ووایم چې دا ډېر ښه کار دی او موږ یې کوو.'],
    ['ur', 'میں آپ کو بتانا چاہتا ہوں کہ یہ کام بہت اچھا ہے اور ہم اسے کریں گے۔'],
    ['ar', 'هذه هي الطريقة التي يمكنك من خلالها تعلم اللغة بسرعة كبيرة في المنزل.'],
    ['ru', 'Сегодня мы поговорим о том, как быстро выучить новый язык дома.'],
    ['uk', 'Сьогодні ми поговоримо про те, як швидко вивчити нову мову і її історію.'],
    ['hi', 'आज हम बात करेंगे कि घर पर नई भाषा जल्दी कैसे सीखें।'],
    ['ja', '今日は家で新しい言語をすばやく学ぶ方法について話します。'],
    ['zh', '今天我们来谈谈如何在家里快速学习一门新语言。'],
    ['ko', '오늘은 집에서 새로운 언어를 빠르게 배우는 방법에 대해 이야기하겠습니다.'],
    ['vi', 'Hôm nay chúng ta sẽ nói về cách học một ngôn ngữ mới thật nhanh ở nhà.'],
  ])('guesses %s', (lang, text) => {
    expect(guessLanguage(text)).toBe(lang);
  });

  it('falls back to English when there is nothing to go on', () => {
    expect(guessLanguage('')).toBe('en');
    expect(guessLanguage('123 456')).toBe('en');
  });
});

describe('sentences to translate', () => {
  it('splits at sentence ends and long pauses, without fillers', () => {
    const w = [...words('Hello there. um This is a test'), ...words('After a pause.', 10)];
    const cues = sourceCues(w);
    expect(cues.map((c) => c.source)).toEqual(['Hello there.', 'This is a test', 'After a pause.']);
    expect(cues[0]).toMatchObject({ start: 0, text: '' });
    expect(cues[2].start).toBe(10);
  });

  it('breaks run-on sentences', () => {
    const long = words(Array.from({ length: 60 }, (_, i) => `w${i}`).join(' '));
    for (const c of sourceCues(long, 28)) expect(c.source.split(' ').length).toBeLessThanOrEqual(38);
  });
});

describe('translated captions', () => {
  it('splits languages written without spaces into words', () => {
    expect(splitWords('Hola a todos', 'es')).toEqual(['Hola', 'a', 'todos']);
    const ja = splitWords('今日は新しい言語を学びます。', 'ja');
    expect(ja.length).toBeGreaterThan(2);
    expect(ja.join('')).toBe('今日は新しい言語を学びます。');
    expect(splitWords('  ', 'en')).toEqual([]);
  });

  it('spreads each translation over the moments the speaker talks', () => {
    // Two spoken words with a 2 s pause between them.
    const heard: Word[] = [
      { text: 'Good', start: 0, end: 0.5 },
      { text: 'morning.', start: 2.5, end: 3 },
    ];
    const cues: Cue[] = [{ start: 0, end: 3, source: 'Good morning.', text: 'Buenos días amigos' }];
    const out = translatedWords(cues, heard, 'es');
    expect(out.map((w) => w.text)).toEqual(['Buenos', 'días', 'amigos']);
    for (const w of out) expect(w.end).toBeGreaterThan(w.start);
    // Starts with the voice, ends with it, and is in order.
    expect(out[0].start).toBe(0);
    expect(out[out.length - 1].end).toBeCloseTo(3, 5);
    for (let i = 1; i < out.length; i++) expect(out[i].start).toBeGreaterThanOrEqual(out[i - 1].start);
    // No word starts inside the pause.
    for (const w of out) expect(w.start <= 0.5 || w.start >= 2.5).toBe(true);
  });

  it('drops sentences that are no longer heard, e.g. cut out', () => {
    const cues: Cue[] = [
      { start: 0, end: 1, source: 'one', text: 'uno' },
      { start: 5, end: 6, source: 'two', text: 'dos' },
    ];
    const out = translatedWords(cues, [{ text: 'two', start: 5, end: 6 }], 'es');
    expect(out.map((w) => w.text)).toEqual(['dos']);
  });
});
