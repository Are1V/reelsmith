import { describe, expect, it } from 'vitest';
import { SHORTS_TITLE_MAX, buildPostKit, hashtags, kitToText, normalize, toHashtag, truncate } from './postKit';
import { SAFE_ZONES, captionsCovered, safeCaptionY, type ZonePlatform } from './safeZones';
import type { Word } from './types';

/** Words spoken back to back, 0.4 s each. */
function words(text: string, start = 0): Word[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((t, i) => ({ text: t, start: start + i * 0.4, end: start + i * 0.4 + 0.36 }));
}

const PASTA = 'Today I want to talk about pasta. Pasta is simple. Boil the pasta in salted water.';
const MONEY = 'Investing is boring. Index funds beat most investors. Buy index funds and wait.';

describe('hashtags', () => {
  it('formats phrases as readable tags', () => {
    expect(toHashtag('machine learning')).toBe('#MachineLearning');
    expect(toHashtag('AI')).toBe('#AI');
    expect(toHashtag('iPhone')).toBe('#iPhone');
    expect(toHashtag('هوش مصنوعی')).toBe('#هوش_مصنوعی');
    expect(toHashtag('rock-n-roll!')).toBe('#Rocknroll');
    expect(toHashtag('…')).toBe('');
  });

  it('normalises tokens', () => {
    expect(normalize('“Pasta,”')).toBe('pasta');
    expect(normalize("Reelsmith's")).toBe('reelsmith');
  });

  it('picks what is special about the clip, and repeated phrases over their words', () => {
    const all = [...words(PASTA), ...words(MONEY, 20)];
    const clip = all.filter((w) => w.start >= 20);
    const tags = hashtags(clip, all);
    expect(tags[0]).toBe('#IndexFunds');
    expect(tags).not.toContain('#Index');
    expect(tags).not.toContain('#Funds');
    expect(tags).not.toContain('#Pasta');
    expect(tags.length).toBeLessThanOrEqual(5);
    expect(new Set(tags.map((t) => t.toLowerCase())).size).toBe(tags.length);
  });

  it('tags the topic of a short clip, not its hook words', () => {
    const w = words('Nobody tells you this. The secret to growing online is simple: post one short clip every single day. Here is why it works.');
    expect(hashtags(w, w)).toEqual(['#GrowingOnline', '#ShortClip', '#Post']);
  });

  it('does not join words across a comma', () => {
    expect(hashtags(words('We tested cameras, microphones and lights.'), [])).not.toContain('#CamerasMicrophones');
  });

  it('keeps deliberate capitals', () => {
    expect(hashtags(words('I finally bought an iPhone. The iphone camera is great.'), [])).toContain('#iPhone');
  });

  it('ignores filler and function words', () => {
    expect(hashtags(words('um so like you know the thing is basically'), [])).toEqual([]);
  });

  it('works in right-to-left languages', () => {
    const w = words('هوش مصنوعی آینده است. هوش مصنوعی همه چیز را تغییر می دهد.');
    const tags = hashtags(w, w);
    expect(tags[0]).toBe('#هوش_مصنوعی');
    expect(tags).not.toContain('#است');
  });
});

describe('post kit', () => {
  it('uses the opening line as the hook and fills every platform', () => {
    const kit = buildPostKit(words(MONEY), words(MONEY));
    expect(kit.hook).toBe('Investing is boring.');
    expect(kit.posts.map((p) => p.platform)).toEqual(['tiktok', 'reels', 'shorts']);
    const [tiktok, reels, shorts] = kit.posts;
    expect(tiktok.caption).toContain('Investing is boring.');
    expect(tiktok.caption).toContain('#IndexFunds');
    expect(reels.caption).toContain('Index funds beat most investors.');
    expect(shorts.title).toBe('Investing is boring.');
    expect(shorts.caption).toContain('#Shorts');
  });

  it('prefers the headline the user wrote', () => {
    const kit = buildPostKit(words(MONEY), words(MONEY), 'why I stopped picking stocks');
    expect(kit.hook).toBe('Why I stopped picking stocks');
    expect(kit.posts[2].title).toBe('Why I stopped picking stocks');
  });

  it('keeps the Shorts title within YouTube’s limit', () => {
    const long = words(`${'This sentence keeps going and going without ever stopping for breath '.repeat(4)}end.`);
    const title = buildPostKit(long, long).posts[2].title!;
    expect(title.length).toBeLessThanOrEqual(SHORTS_TITLE_MAX);
    expect(title.endsWith('…')).toBe(true);
  });

  it('skips filler words and handles an empty clip', () => {
    expect(buildPostKit(words('um Investing is boring.'), []).hook).toBe('Investing is boring.');
    const empty = buildPostKit([], []);
    expect(empty.hook).toBe('');
    expect(empty.hashtags).toEqual([]);
  });

  it('exports as plain text', () => {
    const text = kitToText(buildPostKit(words(MONEY), words(MONEY)), 'Clip 1');
    expect(text.startsWith('Clip 1\n')).toBe(true);
    for (const name of ['TikTok', 'Reels', 'Shorts']) expect(text).toContain(`── ${name} ──`);
    expect(text).toContain('Title: Investing is boring.');
  });

  it('truncates at a word boundary', () => {
    expect(truncate('short', 10)).toBe('short');
    const t = truncate('the quick brown fox jumps over the lazy dog', 20);
    expect(t.length).toBeLessThanOrEqual(20);
    expect(t).toBe('the quick brown fox…');
  });
});

describe('safe zones', () => {
  const platforms = Object.keys(SAFE_ZONES) as ZonePlatform[];

  it('flags captions under the bottom text, not at the default position', () => {
    for (const p of platforms) {
      expect(captionsCovered(p, 0.72)).toBe(false);
      expect(captionsCovered(p, 0.9)).toBe(true);
    }
  });

  it('suggests a position that is clear of every platform and inside the slider range', () => {
    for (const p of platforms) {
      const y = safeCaptionY(p);
      expect(captionsCovered(p, y)).toBe(false);
      expect(y).toBeGreaterThanOrEqual(0.05);
      expect(y).toBeLessThanOrEqual(0.95);
    }
  });
});
