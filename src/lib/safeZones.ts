/**
 * Safe-zone guides: where TikTok, Instagram Reels and YouTube Shorts draw their own buttons
 * and text over a 9:16 video. Shown in the preview only, never exported.
 *
 * Values are fractions of the frame, from the platforms' published guidance and common
 * creator templates. They are approximate: every app update shifts them a little.
 */
export type ZonePlatform = 'tiktok' | 'reels' | 'shorts';

export type Zones = {
  name: string;
  /** Top bar (tabs, search). */
  top: number;
  /** Bottom area (username, caption, sound). */
  bottom: number;
  /** Width of the right-hand button column, and where it starts and ends vertically. */
  right: number;
  railFrom: number;
  railTo: number;
};

export const SAFE_ZONES: Record<ZonePlatform, Zones> = {
  tiktok: { name: 'TikTok', top: 0.08, bottom: 0.2, right: 0.13, railFrom: 0.4, railTo: 0.8 },
  reels: { name: 'Reels', top: 0.1, bottom: 0.2, right: 0.12, railFrom: 0.5, railTo: 0.8 },
  shorts: { name: 'Shorts', top: 0.08, bottom: 0.18, right: 0.14, railFrom: 0.45, railTo: 0.82 },
};

/** True when captions centred at y (0..1 of the height) sit under the platform's bottom text. */
export const captionsCovered = (p: ZonePlatform, y: number) => y > 1 - SAFE_ZONES[p].bottom - 0.02;

/** A caption position just above the bottom area. */
export const safeCaptionY = (p: ZonePlatform) => Math.round((1 - SAFE_ZONES[p].bottom - 0.1) * 100) / 100;

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawSafeZones(ctx: Ctx, W: number, H: number, p: ZonePlatform) {
  const z = SAFE_ZONES[p];
  const bottomY = H * (1 - z.bottom);
  const rail = { x: W * (1 - z.right), y: H * z.railFrom, h: Math.min(H * z.railTo, bottomY) - H * z.railFrom };
  ctx.save();
  ctx.fillStyle = 'rgba(255, 92, 122, 0.22)';
  ctx.strokeStyle = 'rgba(255, 92, 122, 0.95)';
  ctx.lineWidth = Math.max(2, W * 0.003);
  ctx.setLineDash([W * 0.015, W * 0.01]);
  for (const [x, y, w, h] of [
    [0, 0, W, H * z.top],
    [0, bottomY, W, H - bottomY],
    [rail.x, rail.y, W - rail.x, rail.h],
  ]) {
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
  }
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(W * 0.03)}px "Inter Variable", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = W * 0.01;
  // In the top band, where captions never go, so the label can't hide them.
  ctx.fillText(`${z.name} buttons & text zones`, W / 2, (H * z.top) / 2);
  ctx.restore();
}
