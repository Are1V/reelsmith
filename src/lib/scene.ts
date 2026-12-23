/**
 * Everything drawn on a frame besides the source video: the audiogram background for
 * audio-only files, the headline, the progress bar, the logo and the captions.
 * Like the captions, the preview and the exporter share this code.
 */
import { SAMPLE_RATE } from './audio';
import { drawCaptions, isRTL, type Bounds, type DrawOptions } from './captions';
import type { Line } from './types';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type TitleOptions = { text: string; style: 'box' | 'plain' };

export type AudiogramOptions = {
  /** 16 kHz mono audio of the whole file. */
  audio: Float32Array;
  palette: number;
  cover: ImageBitmap | null;
};

export type LogoOptions = { image: ImageBitmap; corner: 'tl' | 'tr' | 'br' };

export type Scene = {
  lines: Line[];
  captions: DrawOptions | null;
  title: TitleOptions | null;
  /** Progress bar colour, or null for none. */
  progress: string | null;
  logo: LogoOptions | null;
  audiogram: AudiogramOptions | null;
};

export const PALETTES: { name: string; colors: [string, string] }[] = [
  { name: 'Sunset', colors: ['#ff5c7a', '#ffb347'] },
  { name: 'Ocean', colors: ['#4338ca', '#06b6d4'] },
  { name: 'Forest', colors: ['#065f46', '#a3e635'] },
  { name: 'Grape', colors: ['#7c3aed', '#ec4899'] },
  { name: 'Night', colors: ['#0f172a', '#475569'] },
];

const TITLE_FONT = '"Inter Variable", "Vazirmatn", system-ui, sans-serif';

// ── Audiogram ────────────────────────────────────────────────────────────────

const peakCache = new WeakMap<Float32Array, number>();

/** Loud-but-not-clipping reference level: the 98th percentile of |sample|, from a sparse scan. */
function reference(audio: Float32Array): number {
  let ref = peakCache.get(audio);
  if (ref === undefined) {
    const step = Math.max(1, Math.floor(audio.length / 20000));
    const xs: number[] = [];
    for (let i = 0; i < audio.length; i += step) xs.push(Math.abs(audio[i]));
    xs.sort((a, b) => a - b);
    ref = Math.max(1e-3, xs[Math.floor(xs.length * 0.98)] ?? 0);
    peakCache.set(audio, ref);
  }
  return ref;
}

/** Loudness 0..1 of a 30 ms window centred on t. */
export function levelAt(audio: Float32Array, t: number): number {
  const c = Math.round(t * SAMPLE_RATE);
  const half = 240;
  let sum = 0;
  let n = 0;
  for (let i = Math.max(0, c - half); i < Math.min(audio.length, c + half); i++) {
    sum += audio[i] * audio[i];
    n++;
  }
  if (!n) return 0;
  return Math.min(1, Math.sqrt(sum / n) / (reference(audio) * 0.5));
}

export function drawAudiogram(ctx: Ctx, W: number, H: number, a: AudiogramOptions, t: number) {
  const [c1, c2] = PALETTES[a.palette % PALETTES.length].colors;
  const m = Math.min(W, H);
  const tall = H > W * 1.2;
  const wide = W > H * 1.2;

  // Slowly turning gradient so even a still frame feels alive.
  const ang = t * 0.12;
  const r = Math.hypot(W, H) / 2;
  const g = ctx.createLinearGradient(W / 2 - Math.cos(ang) * r, H / 2 - Math.sin(ang) * r, W / 2 + Math.cos(ang) * r, H / 2 + Math.sin(ang) * r);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, W, H);

  const level = levelAt(a.audio, t);
  const size = (tall ? 0.5 : wide ? 0.34 : 0.4) * (wide ? H : m);
  const cy = H * (tall ? 0.36 : wide ? 0.45 : 0.4);
  const pulse = 1 + 0.04 * level;

  ctx.save();
  ctx.translate(W / 2, cy);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = m * 0.05;
  if (a.cover) {
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size / 2, size, size, size * 0.08);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.clip();
    // Cover-fit the image into the square.
    const s = Math.max(size / a.cover.width, size / a.cover.height);
    ctx.drawImage(a.cover, (-a.cover.width * s) / 2, (-a.cover.height * s) / 2, a.cover.width * s, a.cover.height * s);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = m * 0.012;
    ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.5 * level})`;
    ctx.beginPath();
    ctx.arc(0, 0, size * (0.44 + 0.05 * level), 0, Math.PI * 2);
    ctx.stroke();
    drawMic(ctx, size * 0.34);
  }
  ctx.restore();

  // Waveform: bars ripple outwards from the centre, each showing the loudness a moment earlier.
  const bars = 21;
  const span = W * (wide ? 0.5 : 0.78);
  const gap = span / (bars * 2 - 1);
  const bw = gap * 0.62;
  const wy = cy + size / 2 + m * (tall ? 0.12 : 0.09);
  const maxH = m * (tall ? 0.13 : 0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let k = 0; k < bars; k++) {
    const v = levelAt(a.audio, t - k * 0.035);
    const h = Math.max(bw, v * maxH * (1 - (k / bars) * 0.45));
    for (const side of k ? [-1, 1] : [1]) {
      ctx.beginPath();
      ctx.roundRect(W / 2 + side * k * gap - bw / 2, wy - h / 2, bw, h, bw / 2);
      ctx.fill();
    }
  }
}

/** A microphone outline centred on the origin, `size` px tall. Vector, so it looks the same on every device. */
function drawMic(ctx: Ctx, size: number) {
  const s = size / 24; // drawn on a 24-unit grid
  ctx.save();
  ctx.scale(s, s);
  ctx.translate(-12, -12);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const d of ['M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z', 'M19 10v2a7 7 0 0 1-14 0v-2', 'M12 19v3']) ctx.stroke(new Path2D(d));
  ctx.restore();
}

// ── Overlays ─────────────────────────────────────────────────────────────────

function wrap(ctx: Ctx, text: string, maxW: number, maxRows: number): string[] {
  const rows: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > maxW) {
      rows.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) rows.push(cur);
  if (rows.length > maxRows) {
    rows.length = maxRows;
    rows[maxRows - 1] += '…';
  }
  return rows;
}

function drawTitle(ctx: Ctx, W: number, H: number, title: TitleOptions) {
  const m = Math.min(W, H);
  const px = Math.round(m * (W > H ? 0.06 : 0.068));
  ctx.save();
  ctx.font = `800 ${px}px ${TITLE_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = isRTL(title.text) ? 'rtl' : 'ltr';
  ctx.lineJoin = 'round';
  const rows = wrap(ctx, title.text.trim(), W * 0.8, 3);
  const lineH = px * 1.32;
  let y = H * (W > H ? 0.07 : 0.085) + lineH / 2;
  for (const row of rows) {
    const w = ctx.measureText(row).width;
    if (title.style === 'box') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(W / 2 - w / 2 - px * 0.4, y - lineH / 2, w + px * 0.8, lineH, px * 0.22);
      ctx.fill();
      ctx.fillStyle = '#0b0b10';
    } else {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = px * 0.18;
      ctx.strokeText(row, W / 2, y);
      ctx.fillStyle = '#ffffff';
    }
    ctx.fillText(row, W / 2, y);
    y += lineH - (title.style === 'box' ? 1 : 0);
  }
  ctx.restore();
}

function drawProgress(ctx: Ctx, W: number, H: number, color: string, p: number) {
  const h = Math.max(4, Math.round(H * 0.008));
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(0, H - h, W, h);
  ctx.fillStyle = color;
  ctx.fillRect(0, H - h, W * Math.min(1, Math.max(0, p)), h);
  ctx.restore();
}

function drawLogo(ctx: Ctx, W: number, H: number, logo: LogoOptions) {
  const m = Math.min(W, H);
  const w = m * 0.14;
  const h = (w * logo.image.height) / logo.image.width;
  const pad = m * 0.04;
  const x = logo.corner === 'tl' ? pad : W - pad - w;
  const y = logo.corner === 'br' ? H - pad - h - H * 0.01 : pad;
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.drawImage(logo.image, x, y, w, h);
  ctx.restore();
}

/**
 * Draw the overlays for source time t. `progress` is how far through the (cut) clip
 * we are, 0..1. Returns where the captions were drawn (the preview makes them draggable).
 */
export function drawOverlays(ctx: Ctx, W: number, H: number, scene: Scene, t: number, progress: number): Bounds | null {
  const captions = scene.captions ? drawCaptions(ctx, W, H, scene.lines, t, scene.captions) : null;
  if (scene.title?.text.trim()) drawTitle(ctx, W, H, scene.title);
  if (scene.logo) drawLogo(ctx, W, H, scene.logo);
  if (scene.progress) drawProgress(ctx, W, H, scene.progress, progress);
  return captions;
}
