import { useEffect, useRef, type RefObject } from 'react';
import { outputDuration, sourceToOutput, type Segment } from '../lib/cuts';
import { cropRect, outputSize } from '../lib/geometry';
import { drawAudiogram, drawOverlays, type Scene } from '../lib/scene';
import type { Aspect } from '../lib/types';

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  dims: { w: number; h: number } | null;
  aspect: Aspect;
  cropX: number;
  scene: Scene;
  segments: Segment[];
};

/** Live preview of the exported clip, rendered with the exact same code as the export. */
export default function PhonePreview({ videoRef, dims, aspect, cropX, scene, segments }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width: W, height: H } = outputSize(aspect, false);

  // Keep the latest props in a ref so the render loop never restarts.
  const latest = useRef({ dims, aspect, cropX, scene, segments });
  latest.current = { dims, aspect, cropX, scene, segments };

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    let raf = 0;
    const render = () => {
      const { dims, aspect, cropX, scene, segments } = latest.current;
      const v = videoRef.current;
      const t = v?.currentTime ?? 0;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (v && dims && dims.w > 0 && v.readyState >= 2) {
        const c = cropRect(dims.w, dims.h, aspect, cropX);
        ctx.drawImage(v, c.left, c.top, c.width, c.height, 0, 0, W, H);
      } else if (scene.audiogram) drawAudiogram(ctx, W, H, scene.audiogram, t);
      const total = outputDuration(segments);
      drawOverlays(ctx, W, H, scene, t, total ? sourceToOutput(segments, t) / total : 0);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, W, H]);

  const tall = W < H;
  return (
    <div className="flex justify-center">
      <div className={`rounded-[28px] border-[6px] border-[#2b2b36] bg-black p-0 shadow-2xl ${tall ? 'w-[230px]' : 'w-full'}`}>
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full rounded-[22px]" data-testid="preview" />
      </div>
    </div>
  );
}
