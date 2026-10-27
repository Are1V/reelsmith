import { useEffect, useRef, type RefObject } from 'react';
import { drawCaptions, type DrawOptions } from '../lib/captions';
import { cropRect, outputSize } from '../lib/geometry';
import type { Aspect, Line } from '../lib/types';

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  dims: { w: number; h: number } | null;
  aspect: Aspect;
  cropX: number;
  lines: Line[];
  captions: DrawOptions | null;
};

/** Live preview of the exported clip, rendered with the exact same code as the export. */
export default function PhonePreview({ videoRef, dims, aspect, cropX, lines, captions }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width: W, height: H } = outputSize(aspect, false);

  // Keep the latest props in a ref so the render loop never restarts.
  const latest = useRef({ dims, aspect, cropX, lines, captions });
  latest.current = { dims, aspect, cropX, lines, captions };

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    let raf = 0;
    const render = () => {
      const { dims, aspect, cropX, lines, captions } = latest.current;
      const v = videoRef.current;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (v && dims && dims.w > 0 && v.readyState >= 2) {
        const c = cropRect(dims.w, dims.h, aspect, cropX);
        ctx.drawImage(v, c.left, c.top, c.width, c.height, 0, 0, W, H);
      }
      if (v && captions) drawCaptions(ctx, W, H, lines, v.currentTime, captions);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, W, H]);

  const tall = W < H;
  return (
    <div className="flex justify-center">
      <div className={`rounded-[28px] border-[6px] border-[#2b2b36] bg-black p-0 shadow-2xl ${tall ? 'w-[230px]' : 'w-full'}`}>
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full rounded-[22px]" />
      </div>
    </div>
  );
}
