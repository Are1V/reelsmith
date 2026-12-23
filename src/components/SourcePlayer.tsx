import { AudioLines, MoveHorizontal, Pause, Play } from 'lucide-react';
import { useEffect, useRef, type RefObject } from 'react';
import { ENERGY_HOP } from '../lib/audio';
import { cropRect } from '../lib/geometry';
import { formatTime } from '../lib/subtitles';
import type { Aspect } from '../lib/types';

type Props = {
  url: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  dims: { w: number; h: number } | null;
  duration: number;
  time: number;
  playing: boolean;
  aspect: Aspect;
  cropX: number;
  /** Loudness envelope, drawn as a waveform for audio-only files. */
  env: Float32Array | null;
  onCropX(v: number): void;
  onMeta(w: number, h: number, duration: number): void;
  onTogglePlay(): void;
  onSeek(t: number): void;
};

/** Whole-file waveform with a playhead; click or drag to seek. */
function Waveform({ env, time, duration, onSeek }: { env: Float32Array; time: number; duration: number; onSeek(t: number): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    const ctx = c.getContext('2d')!;
    const bars = Math.floor(c.clientWidth / 4);
    const per = env.length / bars;
    const played = duration ? time / duration : 0;
    const bw = (c.width / bars) * 0.6;
    ctx.clearRect(0, 0, c.width, c.height);
    for (let i = 0; i < bars; i++) {
      let peak = 0;
      for (let j = Math.floor(i * per); j < Math.floor((i + 1) * per); j++) peak = Math.max(peak, env[j] ?? 0);
      const h = Math.max(2 * dpr, peak * c.height * 0.85);
      ctx.fillStyle = i / bars < played ? '#3b82f6' : '#475569';
      ctx.fillRect((i * c.width) / bars, (c.height - h) / 2, bw, h);
    }
    ctx.fillStyle = '#fff';
    ctx.fillRect(played * c.width - dpr, 0, 2 * dpr, c.height);
  }, [env, time, duration]);

  const seek = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.type === 'pointermove' && !e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    onSeek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (duration || env.length * ENERGY_HOP));
  };

  return (
    <div className="w-full px-4 py-6">
      <p className="mb-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
        <AudioLines className="h-4 w-4" aria-hidden />
        Audio file: it exports as an animated audiogram
      </p>
      <canvas ref={canvas} className="h-28 w-full cursor-pointer touch-none" onPointerDown={seek} onPointerMove={seek} aria-label="Waveform: click to seek" />
    </div>
  );
}

/** The source video with a draggable crop window showing what ends up in the clip. */
export default function SourcePlayer(p: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const hasVideo = !!p.dims && p.dims.w > 0;
  const audioOnly = !!p.dims && !hasVideo;
  const ratio = hasVideo ? p.dims!.w / p.dims!.h : 16 / 9;
  const crop = hasVideo ? cropRect(p.dims!.w, p.dims!.h, p.aspect, p.cropX) : null;
  const canPan = !!crop && crop.width < p.dims!.w;

  const drag = (e: React.PointerEvent) => {
    if (!canPan || !frame.current || !crop) return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const free = frame.current.getBoundingClientRect().width * (1 - crop.width / p.dims!.w);
    const startX = e.clientX;
    const start = p.cropX;
    const move = (ev: PointerEvent) => p.onCropX(Math.min(1, Math.max(0, start + (ev.clientX - startX) / free)));
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex justify-center bg-black">
        {audioOnly && p.env && <Waveform env={p.env} time={p.time} duration={p.duration} onSeek={p.onSeek} />}
        <div
          ref={frame}
          className={audioOnly ? 'hidden' : 'relative overflow-hidden'}
          style={{ width: `min(100%, calc(44vh * ${ratio}))`, aspectRatio: ratio }}
        >
          <video
            ref={p.videoRef}
            src={p.url || undefined}
            className="absolute inset-0 h-full w-full"
            playsInline
            onClick={p.onTogglePlay}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              p.onMeta(v.videoWidth, v.videoHeight, v.duration);
            }}
          />
          {crop && (
            <div
              onPointerDown={drag}
              title={canPan ? 'Drag to reframe' : undefined}
              className={`absolute border-2 border-blue-400 ${canPan ? 'cursor-grab touch-none active:cursor-grabbing' : 'pointer-events-none'}`}
              style={{
                left: `${(crop.left / p.dims!.w) * 100}%`,
                top: `${(crop.top / p.dims!.h) * 100}%`,
                width: `${(crop.width / p.dims!.w) * 100}%`,
                height: `${(crop.height / p.dims!.h) * 100}%`,
                boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
              }}
            >
              {canPan && (
                <span className="absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-white">
                  <MoveHorizontal className="h-3 w-3" aria-hidden />
                  Drag to reframe
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <button className="btn-ghost h-9 w-9 !p-0" onClick={p.onTogglePlay} aria-label={p.playing ? 'Pause' : 'Play'}>
          {p.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <input
          type="range"
          className="flex-1"
          aria-label="Playhead"
          min={0}
          max={p.duration || 0}
          step={0.05}
          value={p.time}
          onChange={(e) => p.onSeek(+e.target.value)}
        />
        <span className="w-24 text-right font-mono text-xs tabular-nums text-muted">
          {formatTime(p.time)} / {formatTime(p.duration)}
        </span>
      </div>
    </div>
  );
}
