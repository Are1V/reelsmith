import { useEffect, useRef, useState } from 'react';
import { STYLES, drawCaptions, ensureFonts } from '../lib/captions';
import type { Line } from '../lib/types';

// A live demo driven by the real caption renderer, not a GIF.
const SCENES: { text: string; style: string; lang: string; hue: number }[] = [
  { text: 'Nobody tells you this secret about growing online', style: 'karaoke', lang: 'English', hue: 215 },
  { text: 'این راز را هیچ‌کس به شما نمی‌گوید', style: 'highlight', lang: 'فارسی', hue: 195 },
  { text: 'Stop scrolling. This changes everything', style: 'neon', lang: 'English', hue: 245 },
  { text: 'هذا هو السر الذي لا يخبرك به أحد', style: 'bubble', lang: 'العربية', hue: 25 },
  { text: 'Three mistakes killing your views', style: 'oneword', lang: 'English', hue: 165 },
];
const WORD = 0.38;

function sceneLines(text: string): { lines: Line[]; length: number } {
  const words = text.split(' ').map((t, i) => ({ text: t, start: 0.3 + i * WORD, end: 0.3 + i * WORD + WORD * 0.92 }));
  // Split into caption lines of ~4 words so long sentences page like real captions.
  const lines: Line[] = [];
  for (let i = 0; i < words.length; i += 4) {
    const ws = words.slice(i, i + 4);
    lines.push({ words: ws, start: ws[0].start, end: ws[ws.length - 1].end, text: ws.map((w) => w.text).join(' ') });
  }
  return { lines, length: words[words.length - 1].end + 0.9 };
}

export default function HeroDemo() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    const W = 540;
    const H = 960;
    let raf = 0;
    let idx = 0;
    let t0 = performance.now();
    let current = sceneLines(SCENES[0].text);
    let alive = true;
    void ensureFonts();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const frame = (now: number) => {
      if (!alive) return;
      let t = (now - t0) / 1000;
      if (t > current.length) {
        idx = (idx + 1) % SCENES.length;
        current = sceneLines(SCENES[idx].text);
        t0 = now;
        t = 0;
        setScene(idx);
      }
      const s = SCENES[idx];
      // Moving gradient "footage".
      const g = ctx.createLinearGradient(0, 0, W, H);
      const drift = reduced ? 0 : Math.sin(now / 1800) * 25;
      g.addColorStop(0, `hsl(${s.hue + drift} 32% 30%)`);
      g.addColorStop(1, `hsl(${s.hue + 60 - drift} 36% 10%)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.1;
      for (let i = 0; i < 3; i++) {
        const x = W / 2 + Math.sin(now / (1400 + i * 500) + i) * 160;
        const y = H * 0.38 + Math.cos(now / (1700 + i * 300) + i) * 140;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 90 + i * 40, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const style = STYLES.find((x) => x.id === s.style)!;
      drawCaptions(ctx, W, H, current.lines, t, { style, y: 0.7, emoji: false });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  const s = SCENES[scene];
  return (
    <figure className="mx-auto w-[240px] sm:w-[272px]">
      <div className="rounded-[40px] border border-slate-800 bg-[#0e0e10] p-2 shadow-[0_30px_80px_-24px_rgba(15,23,42,0.45)]">
        <canvas ref={canvas} width={540} height={960} className="block h-auto w-full rounded-[32px]" aria-label="Captions rendered live by Reelsmith" />
      </div>
      <figcaption className="mt-4 flex items-center justify-center gap-2 text-xs text-muted">
        <span className="rounded-md border border-line bg-panel px-2 py-1">{STYLES.find((x) => x.id === s.style)!.name}</span>
        <span className="rounded-md border border-line bg-panel px-2 py-1" dir="auto">
          {s.lang}
        </span>
      </figcaption>
    </figure>
  );
}
