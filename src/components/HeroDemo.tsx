import { useEffect, useRef, useState } from 'react';
import { STYLES, drawCaptions, ensureFonts } from '../lib/captions';
import type { Line } from '../lib/types';

// A live demo driven by the real caption renderer, not a GIF.
const SCENES: { text: string; style: string; lang: string; hue: number }[] = [
  { text: 'Nobody tells you this secret about growing online', style: 'karaoke', lang: 'English', hue: 260 },
  { text: 'این راز را هیچ‌کس به شما نمی‌گوید', style: 'highlight', lang: 'فارسی', hue: 200 },
  { text: 'Stop scrolling. This changes everything', style: 'neon', lang: 'English', hue: 300 },
  { text: 'هذا هو السر الذي لا يخبرك به أحد', style: 'bubble', lang: 'العربية', hue: 20 },
  { text: 'Three mistakes killing your views', style: 'oneword', lang: 'English', hue: 160 },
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
      g.addColorStop(0, `hsl(${s.hue + drift} 55% 32%)`);
      g.addColorStop(1, `hsl(${s.hue + 60 - drift} 60% 12%)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.18;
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
    <div className="relative mx-auto w-[250px] sm:w-[280px]">
      <div className="absolute -inset-10 -z-10 rounded-full bg-hot/25 blur-3xl" />
      <div className="rounded-[38px] border-[7px] border-[#2b2b36] bg-black shadow-2xl shadow-black/60">
        <canvas ref={canvas} width={540} height={960} className="block h-auto w-full rounded-[31px]" aria-label="Animated caption demo" />
      </div>
      <div className="absolute -right-6 top-10 rotate-3 rounded-xl border border-line bg-panel/95 px-3 py-2 text-xs shadow-xl backdrop-blur sm:-right-16">
        <span className="text-muted">Style</span> <b>{STYLES.find((x) => x.id === s.style)!.name}</b>
      </div>
      <div className="absolute -left-6 bottom-24 -rotate-3 rounded-xl border border-line bg-panel/95 px-3 py-2 text-xs shadow-xl backdrop-blur sm:-left-16">
        <span className="text-muted">Language</span> <b>{s.lang}</b>
      </div>
    </div>
  );
}
