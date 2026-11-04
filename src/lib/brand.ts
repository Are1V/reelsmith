/**
 * Images used in renders (audiogram cover, logo). The logo is remembered in localStorage,
 * downscaled first so it stays small.
 */
import type { LogoOptions } from './scene';

const KEY = 'reelsmith-logo';

/** Decode an image file, downscaled so its long side is at most `max` px. */
export async function loadImage(file: Blob, max = 1024): Promise<ImageBitmap> {
  const full = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(full.width, full.height));
  if (s === 1) return full;
  const out = await createImageBitmap(full, { resizeWidth: Math.round(full.width * s), resizeHeight: Math.round(full.height * s), resizeQuality: 'high' });
  full.close();
  return out;
}

async function toDataUrl(img: ImageBitmap): Promise<string> {
  const c = new OffscreenCanvas(img.width, img.height);
  c.getContext('2d')!.drawImage(img, 0, 0);
  const blob = await c.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function saveLogo(logo: LogoOptions | null) {
  try {
    if (!logo) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ corner: logo.corner, src: await toDataUrl(logo.image) }));
  } catch {
    // Storage full or blocked: the logo still works for this session.
  }
}

export async function loadLogo(): Promise<LogoOptions | null> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { corner, src } = JSON.parse(raw) as { corner: LogoOptions['corner']; src: string };
    const blob = await (await fetch(src)).blob();
    return { corner, image: await createImageBitmap(blob) };
  } catch {
    return null;
  }
}
