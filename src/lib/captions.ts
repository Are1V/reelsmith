/**
 * Canvas caption renderer. The same function draws the live preview and every exported
 * frame, so what you see is exactly what you get.
 *
 * Handles right-to-left scripts (Arabic, Persian, Urdu, Pashto, Hebrew…) by laying words
 * out right-to-left and letting the browser shape each word — something many paid
 * caption tools still get wrong.
 */
import type { Line, Word } from './types';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type CaptionStyle = {
  id: string;
  name: string;
  pro: boolean;
  /** line: whole line, karaoke: line + active word, word: one word at a time, reveal: words appear as spoken */
  mode: 'line' | 'karaoke' | 'word' | 'reveal';
  font: string;
  weight: number;
  /** Font size as a fraction of the canvas's shorter side. */
  size: number;
  upper: boolean;
  color: string;
  active: string;
  stroke?: string;
  /** Background box behind each row. */
  box?: string;
  boxText?: string;
  /** Pill behind the active word. */
  activeBox?: string;
  glow?: boolean;
  shadow?: boolean;
  pop?: boolean;
  /** Max characters per caption line for this style. */
  maxChars: number;
};

const LATIN = '"Inter Variable", "Vazirmatn", system-ui, sans-serif';
const DISPLAY = '"Anton", "Vazirmatn", Impact, sans-serif';

export const STYLES: CaptionStyle[] = [
  { id: 'karaoke', name: 'Bold Karaoke', pro: false, mode: 'karaoke', font: DISPLAY, weight: 400, size: 0.085, upper: true, color: '#ffffff', active: '#ffe14d', stroke: '#000000', pop: true, maxChars: 20 },
  { id: 'clean', name: 'Clean', pro: false, mode: 'line', font: LATIN, weight: 700, size: 0.05, upper: false, color: '#ffffff', active: '#ffffff', box: 'rgba(0,0,0,0.72)', maxChars: 38 },
  { id: 'minimal', name: 'Minimal', pro: false, mode: 'karaoke', font: LATIN, weight: 650, size: 0.06, upper: false, color: 'rgba(255,255,255,0.5)', active: '#ffffff', shadow: true, maxChars: 28 },
  { id: 'highlight', name: 'Highlighter', pro: true, mode: 'karaoke', font: DISPLAY, weight: 400, size: 0.085, upper: true, color: '#ffffff', active: '#ffffff', stroke: '#000000', activeBox: '#7c3aed', pop: true, maxChars: 20 },
  { id: 'oneword', name: 'One Word', pro: true, mode: 'word', font: DISPLAY, weight: 400, size: 0.14, upper: true, color: '#ffffff', active: '#ffffff', stroke: '#000000', pop: true, maxChars: 12 },
  { id: 'neon', name: 'Neon', pro: true, mode: 'karaoke', font: LATIN, weight: 850, size: 0.075, upper: true, color: '#7df9ff', active: '#ff4fd8', glow: true, pop: true, maxChars: 20 },
  { id: 'reveal', name: 'Reveal', pro: true, mode: 'reveal', font: LATIN, weight: 850, size: 0.075, upper: true, color: '#ffffff', active: '#4ade80', stroke: '#000000', pop: true, maxChars: 22 },
  { id: 'bubble', name: 'Bubble', pro: true, mode: 'karaoke', font: DISPLAY, weight: 400, size: 0.075, upper: true, color: '#111111', active: '#ff3d6e', box: '#ffffff', boxText: '#111111', pop: true, maxChars: 22 },
];

export const HIGHLIGHT_COLORS = ['#ffe14d', '#4ade80', '#38bdf8', '#ff4fd8', '#ff5c7a', '#ffffff'];

export type CaptionTweaks = { scale: number; color: string | null; upper: boolean | null };

/** Apply user tweaks (size, highlight colour, caps) on top of a preset. */
export function customize(style: CaptionStyle, t: CaptionTweaks): CaptionStyle {
  const s = { ...style, size: style.size * t.scale, upper: t.upper ?? style.upper };
  if (t.color) {
    if (s.activeBox) s.activeBox = t.color;
    else s.active = t.color;
  }
  return s;
}

const EMOJI: [RegExp, string][] = [
  [/^(money|cash|dollars?|rich|pay|paid|price|profit)$/, '💰'],
  [/^(fire|hot|lit|amazing|insane|crazy)$/, '🔥'],
  [/^(love|heart|loved)$/, '❤️'],
  [/^(idea|think|thought|smart|learn|learned)$/, '💡'],
  [/^(laugh|funny|joke|lol)$/, '😂'],
  [/^(secret|secrets|hidden)$/, '🤫'],
  [/^(fast|quick|quickly|speed|rocket|grow|growth)$/, '🚀'],
  [/^(win|won|winner|success|goal|goals)$/, '🏆'],
  [/^(time|minutes?|hours?|seconds?)$/, '⏰'],
  [/^(wrong|mistake|mistakes|fail|failed|bad)$/, '❌'],
  [/^(right|correct|yes|true)$/, '✅'],
  [/^(wow|shocking|surprised?|unbelievable)$/, '😱'],
  [/^(world|global|everyone|people)$/, '🌍'],
  [/^(phone|app|apps|online|internet)$/, '📱'],
  [/^(food|eat|eating|hungry)$/, '🍔'],
];

export function emojiFor(word: string): string | null {
  const w = word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  for (const [re, e] of EMOJI) if (re.test(w)) return e;
  return null;
}

const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
export const isRTL = (s: string) => RTL.test(s);

/** Wait for the caption fonts so the first exported frames don't render in a fallback font. */
export async function ensureFonts() {
  await Promise.all([
    document.fonts.load('400 40px "Anton"', 'AZ'),
    document.fonts.load('700 40px "Inter Variable"', 'AZ'),
    document.fonts.load('700 40px "Vazirmatn"', 'سلام'),
  ]).catch(() => undefined);
}

/** Binary search for the line visible at time t (with a short hold after it ends). */
export function lineAt(lines: Line[], t: number): Line | null {
  let lo = 0;
  let hi = lines.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start - 0.05 <= t) {
      idx = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (idx < 0) return null;
  const line = lines[idx];
  const next = lines[idx + 1];
  const holdUntil = Math.min(line.end + 0.35, next ? next.start - 0.05 : Infinity);
  return t <= Math.max(line.end, holdUntil) ? line : null;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export type DrawOptions = {
  style: CaptionStyle;
  /** Centre of the caption block, as a share of the frame height (and width: 0.5 when left out). */
  y: number;
  x?: number;
  emoji: boolean;
};

/** Where captions were drawn, in canvas pixels. */
export type Bounds = { x: number; y: number; w: number; h: number };

/** Draws the caption line at time t. Returns where it was drawn, or null when nothing is shown. */
export function drawCaptions(ctx: Ctx, W: number, H: number, lines: Line[], t: number, opts: DrawOptions): Bounds | null {
  const line = lineAt(lines, t);
  if (!line) return null;
  const { style } = opts;
  const rtl = isRTL(line.text);

  let words: Word[] = line.words;
  const activeIdx = words.findIndex((w, i) => t >= w.start && (t < (words[i + 1]?.start ?? line.end + 0.35)));
  if (style.mode === 'word') words = activeIdx >= 0 ? [words[activeIdx]] : [];
  if (style.mode === 'reveal') words = words.filter((w) => w.start <= t + 0.02);
  if (!words.length) return null;

  const px = Math.round(Math.min(W, H) * style.size);
  ctx.save();
  ctx.font = `${style.weight} ${px}px ${style.font}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';

  const label = (w: Word) => (style.upper ? w.text.toLocaleUpperCase() : w.text);
  // Generous spacing so the popping active word never collides with its neighbours.
  const space = Math.max(ctx.measureText(' ').width * 1.2, px * 0.3);
  const maxW = W * 0.86;

  // Wrap into rows.
  type Item = { w: Word; text: string; width: number };
  const rows: Item[][] = [[]];
  let rowW = 0;
  for (const w of words) {
    const text = label(w);
    const width = ctx.measureText(text).width;
    const row = rows[rows.length - 1];
    if (row.length && rowW + space + width > maxW) {
      rows.push([]);
      rowW = 0;
    }
    rows[rows.length - 1].push({ w, text, width });
    rowW += (rowW ? space : 0) + width;
  }

  const lineH = px * 1.22;
  const totalH = rows.length * lineH;
  const pad = px * 0.28;
  const widths = rows.map((row) => row.reduce((n, it) => n + it.width, 0) + space * (row.length - 1));
  const widest = Math.max(...widths);
  // The centre the user chose, moved in just enough to keep every row inside the frame.
  const keep = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  const cx = keep(W * (opts.x ?? 0.5), widest / 2 + pad + W * 0.02, W - widest / 2 - pad - W * 0.02);
  const cy = keep(H * opts.y, totalH / 2 + H * 0.02, H - totalH / 2 - H * 0.02);
  let y = cy - totalH / 2 + lineH / 2;
  let emoji: string | null = null;

  rows.forEach((row, r) => {
    const width = widths[r];
    if (style.box) {
      ctx.fillStyle = style.box;
      roundRect(ctx, cx - width / 2 - pad, y - lineH / 2 - pad * 0.2, width + pad * 2, lineH + pad * 0.4, px * 0.25);
    }
    // LTR: walk left→right. RTL: start at the right edge and walk left.
    let x = rtl ? cx + width / 2 : cx - width / 2;
    for (const it of row) {
      const cx = rtl ? x - it.width / 2 : x + it.width / 2;
      const isActive = style.mode !== 'line' && it.w === line.words[activeIdx];
      if (isActive && opts.emoji) emoji = emojiFor(it.w.text) ?? emoji;

      let scale = 1;
      if (isActive && style.pop) {
        const k = Math.min(1, (t - it.w.start) / 0.14);
        scale = 1 + 0.1 * Math.sin(Math.PI * k);
      }
      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(scale, scale);
      ctx.direction = isRTL(it.text) ? 'rtl' : 'ltr';

      if (isActive && style.activeBox) {
        ctx.fillStyle = style.activeBox;
        roundRect(ctx, -it.width / 2 - pad * 0.6, -lineH / 2 + pad * 0.15, it.width + pad * 1.2, lineH - pad * 0.3, px * 0.18);
      }
      const fill = isActive ? style.active : style.boxText ?? style.color;
      if (style.glow) {
        ctx.shadowColor = fill;
        ctx.shadowBlur = px * 0.45;
      } else if (style.shadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = px * 0.25;
        ctx.shadowOffsetY = px * 0.04;
      }
      if (style.stroke) {
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = px * 0.16;
        ctx.strokeText(it.text, 0, 0);
      }
      ctx.fillStyle = fill;
      ctx.fillText(it.text, 0, 0);
      ctx.restore();
      x += rtl ? -(it.width + space) : it.width + space;
    }
    y += lineH;
  });

  if (emoji) {
    ctx.font = `${Math.round(px * 1.3)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.shadowBlur = 0;
    ctx.fillText(emoji, cx, cy - totalH / 2 - px * 0.95);
  }
  ctx.restore();
  return { x: cx - widest / 2 - pad, y: cy - totalH / 2 - pad * 0.2, w: widest + pad * 2, h: totalH + pad * 0.4 };
}
