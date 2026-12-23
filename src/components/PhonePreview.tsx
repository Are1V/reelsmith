import { useEffect, useRef, type RefObject } from 'react';
import type { Bounds } from '../lib/captions';
import { outputDuration, sourceToOutput, type Segment } from '../lib/cuts';
import { cropRect, outputSize } from '../lib/geometry';
import { drawSafeZones, type ZonePlatform } from '../lib/safeZones';
import { drawAudiogram, drawOverlays, type Scene } from '../lib/scene';
import type { Aspect } from '../lib/types';

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  dims: { w: number; h: number } | null;
  aspect: Aspect;
  cropX: number;
  scene: Scene;
  segments: Segment[];
  /** Platform safe-zone guides (9:16 only). Drawn in the preview, never exported. */
  guides: ZonePlatform | null;
  /** Caption size (the Size slider's value). */
  captionScale: number;
  onCaptionMove(x: number, y: number): void;
  onCaptionScale(scale: number): void;
};

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Drag =
  | { mode: 'move'; dx: number; dy: number }
  | { mode: 'resize'; cx: number; cy: number; dist: number; scale: number }
  | { mode: 'pinch'; dist: number; scale: number };

/**
 * Live preview of the exported clip, rendered with the exact same code as the export.
 * The captions can be grabbed like in a video editor: drag to move (snapping to the centre),
 * drag the corner handle or pinch to resize.
 */
export default function PhonePreview(p: Props) {
  const { videoRef, aspect } = p;
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width: W, height: H } = outputSize(aspect, false);

  // Keep the latest props in a ref so the render loop never restarts.
  const latest = useRef(p);
  latest.current = p;
  const box = useRef<Bounds | null>(null);
  const selected = useRef(false);
  const snapped = useRef(false);
  const drag = useRef<Drag | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    let shown = '';
    const render = () => {
      const { dims, aspect, cropX, scene, segments, guides } = latest.current;
      const v = videoRef.current;
      const t = v?.currentTime ?? 0;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (v && dims && dims.w > 0 && v.readyState >= 2) {
        const r = cropRect(dims.w, dims.h, aspect, cropX);
        ctx.drawImage(v, r.left, r.top, r.width, r.height, 0, 0, W, H);
      } else if (scene.audiogram) drawAudiogram(ctx, W, H, scene.audiogram, t);
      const total = outputDuration(segments);
      const drawn = drawOverlays(ctx, W, H, scene, t, total ? sourceToOutput(segments, t) / total : 0);
      // Between caption lines nothing is drawn: keep the last box, so the captions can still be grabbed.
      if (drawn) box.current = drawn;
      if (!scene.captions) box.current = null;
      if (guides && aspect === '9:16') drawSafeZones(ctx, W, H, guides);

      const b = box.current;
      if (b && (selected.current || drag.current)) {
        const u = W / Math.max(1, c.clientWidth); // one CSS pixel, in canvas pixels
        ctx.save();
        if (snapped.current) {
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.95)';
          ctx.lineWidth = 2 * u;
          ctx.beginPath();
          ctx.moveTo(W / 2, 0);
          ctx.lineTo(W / 2, H);
          ctx.stroke();
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * u;
        ctx.setLineDash([8 * u, 6 * u]);
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 3 * u;
        ctx.beginPath();
        ctx.arc(b.x + b.w, b.y + b.h, 11 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // For tests and accessibility tools: where the captions are, in CSS pixels of the canvas.
      const next = b ? [b.x, b.y, b.w, b.h].map((n) => Math.round((n * c.clientWidth) / W)).join(' ') : '';
      if (next !== shown) c.dataset.captions = shown = next;
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, W, H]);

  /** Pointer position in canvas pixels, and how many canvas pixels one CSS pixel is. */
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = W / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, k };
  };
  const onHandle = (b: Bounds, x: number, y: number, k: number) => Math.hypot(x - (b.x + b.w), y - (b.y + b.h)) <= 24 * k;
  const inside = (b: Bounds, x: number, y: number, k: number) => x >= b.x - 10 * k && x <= b.x + b.w + 10 * k && y >= b.y - 10 * k && y <= b.y + b.h + 10 * k;

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, k } = at(e);
    pointers.current.set(e.pointerId, { x, y });
    const scale = latest.current.captionScale;
    if (pointers.current.size === 2 && drag.current) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { mode: 'pinch', dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), scale };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const b = box.current;
    if (!b || !latest.current.scene.captions) return;
    if (selected.current && onHandle(b, x, y, k)) {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      drag.current = { mode: 'resize', cx, cy, dist: Math.max(1, Math.hypot(x - cx, y - cy)), scale };
    } else if (inside(b, x, y, k)) {
      // Relative to where the captions are drawn, so they never jump when grabbed.
      drag.current = { mode: 'move', dx: x - (b.x + b.w / 2), dy: y - (b.y + b.h / 2) };
      selected.current = true;
    } else {
      selected.current = false;
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, k } = at(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x, y });
    const d = drag.current;
    const { onCaptionMove, onCaptionScale } = latest.current;
    if (!d) {
      const b = box.current;
      e.currentTarget.style.cursor = b && selected.current && onHandle(b, x, y, k) ? 'nwse-resize' : b && inside(b, x, y, k) ? 'move' : 'default';
      return;
    }
    if (d.mode === 'move') {
      let nx = (x - d.dx) / W;
      snapped.current = Math.abs(nx - 0.5) < 0.025;
      if (snapped.current) nx = 0.5;
      onCaptionMove(clamp(nx, 0.08, 0.92), clamp((y - d.dy) / H, 0.05, 0.95));
    } else if (d.mode === 'resize') {
      onCaptionScale(clamp((d.scale * Math.hypot(x - d.cx, y - d.cy)) / d.dist, MIN_SCALE, MAX_SCALE));
    } else if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      onCaptionScale(clamp((d.scale * Math.hypot(a.x - b.x, a.y - b.y)) / d.dist, MIN_SCALE, MAX_SCALE));
    }
  };

  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId);
    if (!pointers.current.size || drag.current?.mode === 'pinch') {
      drag.current = null;
      snapped.current = false;
    }
  };

  const tall = W < H;
  return (
    <div className="flex justify-center">
      <div className={`rounded-[28px] border-[6px] border-[#2b2b36] bg-black p-0 shadow-2xl ${tall ? 'w-[260px] lg:w-[300px]' : 'w-full'}`}>
        <canvas
          ref={canvas}
          width={W}
          height={H}
          className="block h-auto w-full touch-none select-none rounded-[22px]"
          data-testid="preview"
          aria-label="Preview of the clip. Drag the captions to move them; drag their corner or pinch to resize."
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={(e) => !drag.current && (e.currentTarget.style.cursor = 'default')}
        />
      </div>
    </div>
  );
}
