import { useRef, type RefObject } from 'react';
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
  onCropX(v: number): void;
  onMeta(w: number, h: number, duration: number): void;
  onTogglePlay(): void;
  onSeek(t: number): void;
};

/** The source video with a draggable crop window showing what ends up in the clip. */
export default function SourcePlayer(p: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const hasVideo = !!p.dims && p.dims.w > 0;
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
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex justify-center bg-black">
        <div
          ref={frame}
          className="relative overflow-hidden"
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
          {!hasVideo && (
            <div className="absolute inset-0 flex items-center justify-center text-muted">🎧 Audio file: captions only</div>
          )}
          {crop && (
            <div
              onPointerDown={drag}
              title={canPan ? 'Drag to reframe' : undefined}
              className={`absolute border-2 border-warm ${canPan ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
              style={{
                left: `${(crop.left / p.dims!.w) * 100}%`,
                top: `${(crop.top / p.dims!.h) * 100}%`,
                width: `${(crop.width / p.dims!.w) * 100}%`,
                height: `${(crop.height / p.dims!.h) * 100}%`,
                boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
              }}
            >
              {canPan && (
                <span className="absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-warm">
                  ⇆ drag to reframe
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <button className="btn-ghost h-8 w-8 !p-0" onClick={p.onTogglePlay} aria-label={p.playing ? 'Pause' : 'Play'}>
          {p.playing ? '❚❚' : '▶'}
        </button>
        <input
          type="range"
          className="flex-1"
          min={0}
          max={p.duration || 0}
          step={0.05}
          value={p.time}
          onChange={(e) => p.onSeek(+e.target.value)}
        />
        <span className="w-24 text-right font-mono text-xs text-muted">
          {formatTime(p.time)} / {formatTime(p.duration)}
        </span>
      </div>
    </div>
  );
}
