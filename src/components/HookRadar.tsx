import { useEffect, useRef } from 'react';
import type { ClipSuggestion } from '../lib/hookRadar';
import { formatTime } from '../lib/subtitles';
import type { Clip } from '../lib/types';

type Props = {
  heat: number[];
  suggestions: ClipSuggestion[];
  duration: number;
  time: number;
  clip: Clip | null;
  isPro: boolean;
  onSeek(t: number): void;
  onPick(c: Clip): void;
  /** Opens the Pro dialog; `feature` names what was locked. */
  onUpgrade(feature: string): void;
};

/** cold → hot colour ramp */
function heatColor(v: number) {
  const hue = 250 - v * 225; // blue/violet → orange/red
  return `hsl(${hue} ${60 + v * 40}% ${18 + v * 42}%)`;
}

export default function HookRadar({ heat, suggestions, duration, time, clip, isPro, onSeek, onPick, onUpgrade }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    const W = (c.width = c.clientWidth * devicePixelRatio);
    const H = (c.height = c.clientHeight * devicePixelRatio);
    ctx.clearRect(0, 0, W, H);
    const n = heat.length || 1;
    for (let i = 0; i < n; i++) {
      const v = heat[i] ?? 0;
      ctx.fillStyle = heatColor(v);
      const x = (i / n) * W;
      const h = H * (0.25 + 0.75 * v);
      ctx.fillRect(x, H - h, Math.ceil(W / n) + 0.5, h);
    }
    if (clip && duration) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 * devicePixelRatio;
      ctx.strokeRect((clip.start / duration) * W, 1, ((clip.end - clip.start) / duration) * W, H - 2);
    }
    if (duration) {
      ctx.fillStyle = '#fff';
      ctx.fillRect((time / duration) * W - devicePixelRatio, 0, 2 * devicePixelRatio, H);
    }
  }, [heat, duration, time, clip]);

  return (
    <div className="card p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="label">🎯 Hook Radar</span>
        <span className="text-xs text-muted">Hotter = more clip-worthy (energy · pace · hook words)</span>
      </div>
      <canvas
        ref={canvas}
        className="h-12 w-full cursor-pointer rounded-lg bg-panel-2"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onSeek(((e.clientX - r.left) / r.width) * duration);
        }}
      />
      {suggestions.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {suggestions.map((s, i) => {
            const locked = !isPro && i > 0;
            return (
              <button
                key={s.start}
                onClick={() => (locked ? onUpgrade('hook-radar') : onPick({ start: s.start, end: s.end }))}
                className={`relative rounded-xl border border-line bg-panel-2 p-3 text-left transition hover:border-hot ${
                  clip && Math.abs(clip.start - s.start) < 0.01 ? 'border-hot' : ''
                }`}
              >
                <div className={locked ? 'blur-[5px]' : ''}>
                  <div className="flex items-center gap-2">
                    <span className="grad-bg rounded-md px-1.5 py-0.5 text-xs font-bold text-black">{s.score}</span>
                    <span className="font-mono text-xs text-muted">
                      {formatTime(s.start)} · {Math.round(s.end - s.start)}s
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm" dir="auto">
                    “{s.title}”
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {s.reasons.slice(0, 3).map((r) => (
                      <span key={r} className="rounded-full bg-line px-2 py-0.5 text-[10px] text-muted">
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
                {locked && (
                  <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold">✦ Unlock with Pro</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
