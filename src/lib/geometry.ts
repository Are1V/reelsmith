import type { Aspect } from './types';

export const ASPECT_RATIO: Record<Aspect, number> = { '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9 };

/** Crop window (in source pixels) for a target aspect ratio. cropX/cropY pick the position, 0..1. */
export function cropRect(srcW: number, srcH: number, aspect: Aspect, cropX: number, cropY = 0.5) {
  const r = ASPECT_RATIO[aspect];
  let width = srcW;
  let height = srcH;
  if (srcW / srcH > r) width = srcH * r;
  else height = srcW / r;
  width = Math.floor(width / 2) * 2;
  height = Math.floor(height / 2) * 2;
  return {
    left: Math.round((srcW - width) * cropX),
    top: Math.round((srcH - height) * cropY),
    width,
    height,
  };
}

/** Output size: the long side is 1280 (free) or 1920 (Pro). */
export function outputSize(aspect: Aspect, hd: boolean) {
  const long = hd ? 1920 : 1280;
  const r = ASPECT_RATIO[aspect];
  const even = (n: number) => Math.round(n / 2) * 2;
  return r < 1 ? { width: even(long * r), height: long } : { width: long, height: even(long / r) };
}
