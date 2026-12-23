// Generates every brand asset from one logo definition: the favicon (SVG + ICO), the app
// icons (PNG, maskable, Apple touch) and the social sharing card. Run with `npm run brand`
// after changing the logo; the outputs are committed, so builds don't need a browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = (...p) => path.join(root, 'public', ...p);
// Inlined: a page made with setContent may not load file:// URLs.
const font = (pkg, file) =>
  `data:font/woff2;base64,${fs.readFileSync(path.join(root, 'node_modules', pkg, 'files', file)).toString('base64')}`;

const HOT = '#ff5c7a';
const WARM = '#ffb347';
const INK = '#0b0b10';

// ── The mark ─────────────────────────────────────────────────────────────────
// A vertical reel (the 9:16 clip) with a play button and two caption lines, struck by the
// smith's spark. Drawn on a 64-unit grid; its optical centre is (34, 31).
const gradient = (id) =>
  `<linearGradient id="${id}" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="${HOT}"/><stop offset="1" stop-color="${WARM}"/></linearGradient>`;

const mark = (id) => `
  <rect x="14" y="6" width="36" height="54" rx="9" fill="url(#${id})"/>
  <path d="M28.2 19.2v14.6l12.6-7.3z" fill="${INK}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
  <rect x="21" y="41.5" width="22" height="4.6" rx="2.3" fill="${INK}"/>
  <rect x="25" y="49" width="14" height="4.6" rx="2.3" fill="${INK}" fill-opacity=".45"/>
  <path d="M50 .8c.8 4.9 2.6 6.7 7.5 7.5-4.9.8-6.7 2.6-7.5 7.5-.8-4.9-2.6-6.7-7.5-7.5 4.9-.8 6.7-2.6 7.5-7.5z" fill="#fff" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"/>`;

/** The mark alone on a transparent square: the favicon and the in-app logo. */
const favicon = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="3 0 62 62"><defs>${gradient('rs')}</defs>${mark('rs')}</svg>\n`;

/**
 * The mark on the dark app-icon tile.
 * @param size   output size in px
 * @param scale  mark height as a share of the tile
 * @param radius corner radius as a share of the tile (0 for full-bleed tiles the OS masks)
 */
const tile = (size, scale, radius) => {
  const s = (size * scale) / 59.2; // the mark is 59.2 units tall
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    ${gradient('rs')}
    <radialGradient id="glow-a" cx="0.18" cy="0.12" r="0.75"><stop offset="0" stop-color="${HOT}" stop-opacity=".30"/><stop offset="1" stop-color="${HOT}" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow-b" cx="0.9" cy="0.95" r="0.7"><stop offset="0" stop-color="${WARM}" stop-opacity=".18"/><stop offset="1" stop-color="${WARM}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="${INK}"/>
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="url(#glow-a)"/>
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="url(#glow-b)"/>
  <g transform="translate(${size / 2} ${size / 2}) scale(${s.toFixed(4)}) translate(-34 -31)">${mark('rs')}</g>
</svg>\n`;
};

// ── ICO (PNG-compressed entries, supported everywhere that matters) ───────────
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2); // icon
  head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e);
    head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); // no palette
    head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); // colour planes
    head.writeUInt16LE(32, e + 6); // bits per pixel
    head.writeUInt32LE(data.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.data)]);
}

// ── Social card ──────────────────────────────────────────────────────────────
const card = () => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Anton; src: url(${font('@fontsource/anton', 'anton-latin-400-normal.woff2')}); }
@font-face { font-family: Inter; font-weight: 100 900; src: url(${font('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2')}); }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; overflow: hidden; background: ${INK}; color: #f4f4f8; font-family: Inter, sans-serif; position: relative; }
.glow { position: absolute; border-radius: 50%; filter: blur(90px); }
.a { width: 620px; height: 620px; left: -220px; top: -260px; background: ${HOT}; opacity: .30; }
.b { width: 560px; height: 560px; right: -160px; bottom: -300px; background: ${WARM}; opacity: .22; }
.copy { position: absolute; left: 72px; top: 64px; width: 690px; }
.brand { display: flex; align-items: center; gap: 18px; }
.brand img { width: 76px; height: 76px; }
.brand span { font: 46px Anton; letter-spacing: 2px; }
h1 { margin-top: 44px; font: 92px/1.02 Anton; letter-spacing: 1.5px; }
h1 em { font-style: normal; background: linear-gradient(90deg, ${HOT}, ${WARM}); -webkit-background-clip: text; color: transparent; }
p { margin-top: 26px; font-size: 29px; line-height: 1.35; color: #c9c9d6; }
.pills { margin-top: 30px; display: flex; gap: 12px; }
.pills span { border: 2px solid #2a2a38; background: #14141c; border-radius: 999px; padding: 9px 18px; font-size: 21px; font-weight: 600; }
.phone { position: absolute; right: 92px; top: 52px; width: 292px; height: 526px; border-radius: 44px; border: 9px solid #2b2b36; background: #000; box-shadow: 0 40px 90px rgba(0,0,0,.6); transform: rotate(4deg); overflow: hidden; }
.screen { position: absolute; inset: 0; border-radius: 35px; background: linear-gradient(160deg, hsl(262 55% 34%), hsl(322 60% 14%)); }
.blob { position: absolute; border-radius: 50%; background: #fff; opacity: .16; }
.cap { position: absolute; left: 0; right: 0; top: 300px; text-align: center; font: 44px/1.12 Anton; letter-spacing: 1px; color: #fff; -webkit-text-stroke: 7px #000; paint-order: stroke fill; }
.cap b { font-weight: 400; color: #ffe14d; display: inline-block; transform: scale(1.08); }
.bar { position: absolute; left: 0; bottom: 0; height: 6px; width: 62%; background: ${HOT}; }
</style></head><body>
<div class="glow a"></div><div class="glow b"></div>
<div class="copy">
  <div class="brand"><img src="data:image/svg+xml;base64,${Buffer.from(favicon()).toString('base64')}"><span>REELSMITH</span></div>
  <h1>LONG VIDEO IN.<br><em>VIRAL CLIPS OUT.</em></h1>
  <p>AI subtitles and vertical clips, made on your own device. Nothing is uploaded.</p>
  <div class="pills"><span>No watermark</span><span>90+ languages</span><span>Works offline</span></div>
</div>
<div class="phone"><div class="screen">
  <div class="blob" style="width:220px;height:220px;left:-40px;top:40px"></div>
  <div class="blob" style="width:160px;height:160px;right:-30px;top:170px"></div>
  <div class="cap">NOBODY TELLS<br>YOU <b>THIS</b></div>
  <div class="bar"></div>
</div></div>
</body></html>`;

// ── Render ───────────────────────────────────────────────────────────────────
fs.mkdirSync(pub('icons'), { recursive: true });
fs.writeFileSync(pub('favicon.svg'), favicon());
fs.writeFileSync(pub('icons', 'icon.svg'), tile(512, 0.7, 0.22));

// Google Chrome, like the browser tests; Playwright's own Chromium if Chrome isn't installed.
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace(/<svg /, `<svg style="display:block;width:${size}px;height:${size}px" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

const outputs = [
  ['icons/icon-192.png', tile(192, 0.7, 0.22), 192],
  ['icons/icon-512.png', tile(512, 0.7, 0.22), 512],
  // Maskable: full bleed, with the mark inside the central safe circle (80% of the tile).
  ['icons/maskable-512.png', tile(512, 0.52, 0), 512],
  // iOS rounds the corners itself and shows transparency as black.
  ['icons/apple-touch-icon.png', tile(180, 0.64, 0), 180],
];
for (const [file, svg, size] of outputs) fs.writeFileSync(pub(file), await png(svg, size));

// One page renders everything, so sizes are rendered one after another.
const small = [];
for (const size of [16, 32, 48]) small.push({ size, data: await png(favicon(), size) });
fs.writeFileSync(pub('favicon.ico'), ico(small));

await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(card(), { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
fs.writeFileSync(pub('og.png'), await page.screenshot({ type: 'png' }));

await browser.close();
console.log('Brand assets written to public/: favicon.svg, favicon.ico, icons/*, og.png');
