// Generates every brand asset from one logo definition: the favicon (SVG + ICO), the app
// icons (PNG, maskable, Apple touch), iPhone/iPad launch screens and the social sharing card.
// Run with `npm run brand` after changing the logo; the outputs are committed, so builds
// don't need a browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = (...p) => path.join(root, 'public', ...p);
// Inlined: a page made with setContent may not load file:// URLs.
const font = (pkg, file) =>
  `data:font/woff2;base64,${fs.readFileSync(path.join(root, 'node_modules', pkg, 'files', file)).toString('base64')}`;
const splashScreens = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'ios-splash.json'), 'utf8'));

// Brand: a blue clip frame (gradient from BLUE to SKY) with white marks, on white.
const BLUE = '#1d4ed8';
const SKY = '#3b82f6';
const NAVY = '#0f172a';
const WHITE = '#ffffff';

// ── The mark ─────────────────────────────────────────────────────────────────
// A vertical clip frame with a play button and two caption lines. Drawn on a 64-unit grid,
// centred on (32, 32). The triangle sits a little right of centre so it looks centred.
const gradient = (id) =>
  `<linearGradient id="${id}" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${SKY}"/><stop offset="1" stop-color="${BLUE}"/></linearGradient>`;

const mark = (id) => `
  <rect x="15" y="4" width="34" height="56" rx="10" fill="url(#${id})"/>
  <path d="M28.2 16.6v14.8l12.6-7.4z" fill="${WHITE}" stroke="${WHITE}" stroke-width="3.4" stroke-linejoin="round"/>
  <rect x="21" y="40.5" width="22" height="4.6" rx="2.3" fill="${WHITE}"/>
  <rect x="25" y="48" width="14" height="4.6" rx="2.3" fill="${WHITE}" fill-opacity=".6"/>`;

/** The mark alone on a transparent square: the favicon and the in-app logo. */
const favicon = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${gradient('rs')}</defs>${mark('rs')}</svg>\n`;

/**
 * The mark on the dark app-icon tile.
 * @param size   output size in px
 * @param scale  mark height as a share of the tile
 * @param radius corner radius as a share of the tile (0 for full-bleed tiles the OS masks)
 */
const tile = (size, scale, radius) => {
  const s = (size * scale) / 56; // the mark is 56 units tall
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    ${gradient('rs')}
    <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${WHITE}"/><stop offset="1" stop-color="#eaf1fe"/></linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="url(#tile)"/>
  <g transform="translate(${size / 2} ${size / 2}) scale(${s.toFixed(4)}) translate(-32 -32)">${mark('rs')}</g>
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

const fonts = `
@font-face { font-family: Anton; src: url(${font('@fontsource/anton', 'anton-latin-400-normal.woff2')}); }
@font-face { font-family: Inter; font-weight: 100 900; src: url(${font('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2')}); }`;
const logo = (px) => `<img src="data:image/svg+xml;base64,${Buffer.from(tile(512, 0.62, 0.23)).toString('base64')}" width="${px}" height="${px}">`;

// ── Social card ──────────────────────────────────────────────────────────────
const card = () => `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; overflow: hidden; background: ${WHITE}; color: ${NAVY}; font-family: Inter, sans-serif; position: relative; }
.band { position: absolute; right: 0; top: 0; bottom: 0; width: 470px; background: linear-gradient(160deg, #eff6ff, #dbeafe); }
.copy { position: absolute; left: 80px; top: 76px; width: 640px; }
.brand { display: flex; align-items: center; gap: 16px; font-size: 34px; font-weight: 650; letter-spacing: -0.02em; }
.brand img { border-radius: 14px; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12); }
h1 { margin-top: 54px; font-size: 62px; line-height: 1.06; font-weight: 650; letter-spacing: -0.035em; }
p { margin-top: 24px; font-size: 26px; line-height: 1.4; color: #475569; }
.pills { margin-top: 34px; display: flex; gap: 10px; }
.pills span { border: 1.5px solid #bfdbfe; background: #eff6ff; border-radius: 999px; padding: 8px 16px; font-size: 19px; font-weight: 600; color: ${BLUE}; }
.phone { position: absolute; right: 96px; top: 56px; width: 290px; height: 518px; border-radius: 42px; border: 8px solid #1e293b; background: #000; overflow: hidden; box-shadow: 0 30px 70px rgba(15, 23, 42, .3); }
.screen { position: absolute; inset: 0; background: linear-gradient(165deg, #3b3355, #1a1424 70%); }
.blob { position: absolute; border-radius: 50%; background: #fff; opacity: .10; }
.cap { position: absolute; left: 0; right: 0; top: 318px; text-align: center; font: 42px/1.12 Anton; letter-spacing: 1px; color: #fff; -webkit-text-stroke: 7px #000; paint-order: stroke fill; }
.cap b { font-weight: 400; color: #ffe14d; }
.bar { position: absolute; left: 0; bottom: 0; height: 6px; width: 58%; background: ${SKY}; }
</style></head><body>
<div class="band"></div>
<div class="copy">
  <div class="brand">${logo(56)}Reelsmith</div>
  <h1>Turn long videos into short clips with captions.</h1>
  <p>Transcribed and rendered on your own device. No uploads, no watermark.</p>
  <div class="pills"><span>90+ languages</span><span>Works offline</span><span>Android, iPhone, desktop</span></div>
</div>
<div class="phone"><div class="screen">
  <div class="blob" style="width:240px;height:240px;left:-50px;top:46px"></div>
  <div class="blob" style="width:170px;height:170px;right:-36px;top:190px"></div>
  <div class="cap">NOBODY TELLS<br>YOU <b>THIS</b></div>
  <div class="bar"></div>
</div></div>
</body></html>`;

// ── iPhone / iPad launch screen ──────────────────────────────────────────────
const splash = (w, h) => {
  const m = Math.min(w, h);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
* { margin: 0; }
body { width: ${w}px; height: ${h}px; background: ${WHITE}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: ${Math.round(m * 0.05)}px; font-family: Inter, sans-serif; }
img { border-radius: ${Math.round(m * 0.05)}px; box-shadow: 0 ${Math.round(m * 0.006)}px ${Math.round(m * 0.03)}px rgba(15, 23, 42, 0.12); }
span { color: ${NAVY}; font-size: ${Math.round(m * 0.065)}px; font-weight: 650; letter-spacing: -0.02em; }
</style></head><body>${logo(Math.round(m * 0.22))}<span>Reelsmith</span></body></html>`;
};

// ── Render ───────────────────────────────────────────────────────────────────
fs.mkdirSync(pub('icons'), { recursive: true });
fs.mkdirSync(pub('splash'), { recursive: true });
fs.writeFileSync(pub('favicon.svg'), favicon());
fs.writeFileSync(pub('icons', 'icon.svg'), tile(512, 0.62, 0.23));

// Google Chrome, like the browser tests; Playwright's own Chromium if Chrome isn't installed.
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace(/<svg /, `<svg style="display:block;width:${size}px;height:${size}px" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

async function html(content, width, height) {
  await page.setViewportSize({ width, height });
  await page.setContent(content, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ type: 'png' });
}

const outputs = [
  ['icons/icon-192.png', tile(192, 0.62, 0.23), 192],
  ['icons/icon-512.png', tile(512, 0.62, 0.23), 512],
  // Maskable: full bleed, with the mark inside the central safe circle (80% of the tile).
  ['icons/maskable-512.png', tile(512, 0.5, 0), 512],
  // iOS rounds the corners itself and shows transparency as black.
  ['icons/apple-touch-icon.png', tile(180, 0.6, 0), 180],
];
for (const [file, svg, size] of outputs) fs.writeFileSync(pub(file), await png(svg, size));

// One page renders everything, so sizes are rendered one after another.
const small = [];
for (const size of [16, 32, 48]) small.push({ size, data: await png(favicon(), size) });
fs.writeFileSync(pub('favicon.ico'), ico(small));

fs.writeFileSync(pub('og.png'), await html(card(), 1200, 630));

for (const old of fs.readdirSync(pub('splash'))) fs.rmSync(pub('splash', old));
for (const { w, h, r } of splashScreens) fs.writeFileSync(pub('splash', `${w * r}x${h * r}.png`), await html(splash(w * r, h * r), w * r, h * r));

await browser.close();
console.log(`Brand assets written to public/: favicon.svg/.ico, icons/*, og.png, ${splashScreens.length} launch screens in splash/`);
