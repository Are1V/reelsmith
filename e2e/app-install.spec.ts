import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { files } from './media';

// Reelsmith as an installed app: manifest, install button, "Share → Reelsmith" and "Open with".

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP blocked ${e.blockedURI} (${e.violatedDirective})`)),
  );
});

test.afterEach(() => {
  expect(errors, 'no errors in the console').toEqual([]);
});

/** Wait until the service worker controls the page (it handles the share target). */
async function controlled(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    }
  });
}

const audioBase64 = () => fs.readFileSync(files().audio).toString('base64');

/** PNG width and height, from the IHDR chunk. */
const pngSize = (b: Buffer) => `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;

test('installable: a valid manifest, and every icon and screenshot loads at its stated size', async ({ page }) => {
  await page.goto('/');
  await controlled(page);
  const cdp = await page.context().newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // Playwright's browser contexts count as incognito windows; anything else would block installing.
  expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);

  const json = JSON.parse(manifest.data!);
  expect(json.share_target.action).toBe('./share-target');
  for (const item of [...json.icons, ...json.screenshots] as { src: string; sizes: string; type: string }[]) {
    const res = await page.request.get(item.src);
    expect(res.status(), item.src).toBe(200);
    if (item.type === 'image/png') expect(pngSize(await res.body()), item.src).toBe(item.sizes);
  }
  for (const href of ['favicon.svg', 'favicon.ico', 'icons/apple-touch-icon.png', 'og.png']) {
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og\.png$/);
});

test('the service worker makes the app cross-origin isolated (multi-core AI), and everything still works', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => self.crossOriginIsolated)).toBe(false);
  await controlled(page);
  await page.reload();
  expect(await page.evaluate(() => ({ isolated: self.crossOriginIsolated, sab: typeof SharedArrayBuffer }))).toEqual({ isolated: true, sab: 'function' });

  // Open a file, import subtitles and export a real MP4 under the stricter policies.
  await page.locator('input[type=file]').first().setInputFiles(files().audio);
  await expect(page.getByRole('button', { name: /Transcribe/ })).toBeEnabled();
  await page.locator('input[accept=".srt,.vtt,text/vtt"]').setInputFiles(files().srt);
  await expect(page.getByText(/Imported 9 words/)).toBeVisible();
  const download = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByRole('button', { name: /^Export (clip|video|audiogram)/ }).click();
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/\.mp4$/);
  expect(fs.statSync((await d.path())!).size).toBeGreaterThan(10_000);
});

test('a video shared from another app opens in the editor', async ({ page }) => {
  await page.goto('/');
  await controlled(page);
  // What Android's share sheet does: a multipart POST navigation to the manifest's share target.
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const file = new File([bytes], 'shared talk.wav', { type: 'audio/wav', lastModified: 1_700_000_000_000 });
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = './share-target';
    form.enctype = 'multipart/form-data';
    const input = document.createElement('input');
    input.type = 'file';
    input.name = 'media';
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    form.append(input);
    document.body.append(form);
    form.submit();
  }, audioBase64());

  await expect(page.getByText('shared talk.wav')).toBeVisible();
  await expect(page.getByRole('button', { name: /Transcribe/ })).toBeEnabled();
  expect(new URL(page.url()).search).toBe('');
  // The shared copy is deleted once the editor has it.
  expect(await page.evaluate(async () => (await (await caches.open('reelsmith-inbox')).keys()).length)).toBe(0);
});

test('a broken share explains itself instead of failing silently', async ({ page }) => {
  await page.goto('/?shared=1');
  await expect(page.getByRole('status')).toContainText("The shared video didn't come through");
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('"Open with Reelsmith" on the desktop opens the file in the editor', async ({ page }) => {
  // Stand in for the browser's launchQueue, which only an installed app receives.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'launchQueue', {
      configurable: true,
      value: { setConsumer: (fn: unknown) => ((window as unknown as { __launch: unknown }).__launch = fn) },
    });
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as unknown as { __launch?: unknown }).__launch === 'function');
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const file = new File([bytes], 'opened.wav', { type: 'audio/wav' });
    const launch = (window as unknown as { __launch: (p: unknown) => void }).__launch;
    launch({ files: [{ getFile: async () => file }] });
  }, audioBase64());
  await expect(page.getByText('opened.wav')).toBeVisible();
  await expect(page.getByRole('button', { name: /Transcribe/ })).toBeEnabled();
});

test('Install button appears when the browser offers installation, and opens its dialog', async ({ page }) => {
  await page.goto('/');
  const install = page.getByRole('banner').getByRole('button', { name: 'Install app' });
  await expect(install).toHaveCount(0);
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt'), {
      prompt: async () => void ((window as unknown as { __prompted: boolean }).__prompted = true),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(e);
  });
  await expect(install).toBeVisible();
  await expect(page.locator('#apps').getByRole('button', { name: 'Install app' })).toBeVisible();
  await install.click();
  expect(await page.evaluate(() => (window as unknown as { __prompted?: boolean }).__prompted)).toBe(true);
  await expect(install).toHaveCount(0);
});

test.describe('on an iPhone', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test('the editor works by touch, one tab at a time', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type=file]').first().setInputFiles(files().audio);
    await expect(page.getByRole('button', { name: /Transcribe/ })).toBeEnabled();
    await page.locator('input[accept=".srt,.vtt,text/vtt"]').setInputFiles(files().srt);
    await expect(page.getByText(/Imported 9 words/)).toBeVisible();

    const tabs = page.getByRole('navigation', { name: 'Editor' });
    await expect(tabs.getByRole('tab', { name: 'Edit' })).toHaveAttribute('aria-selected', 'true');
    // Phones start on the lighter speech model.
    await expect(page.getByLabel('Model')).toHaveValue('tiny');

    // Tap the first word of the clip, then the last.
    await page.locator('[data-i]', { hasText: 'this' }).tap();
    await expect(page.getByText('Now tap the last word of your clip.')).toBeVisible();
    await page.locator('[data-i]', { hasText: 'test.' }).tap();

    await tabs.getByRole('tab', { name: 'Style' }).tap();
    await expect(page.getByText('Burn into video')).toBeVisible();
    await expect(page.locator('[data-i]').first()).toBeHidden();

    await tabs.getByRole('tab', { name: 'Export' }).tap();
    await expect(page.getByText(/^Clip · /)).toBeVisible();
    // An audio file exports as an audiogram.
    await expect(page.getByRole('button', { name: /^Export audiogram/ })).toBeVisible();
    await expect(page.getByTestId('post-kit')).toBeVisible();
    // Nothing on the page is wider than the phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('explains Add to Home Screen, and the header fits', async ({ page }) => {
    await page.goto('/');
    const install = page.getByRole('banner').getByRole('button', { name: 'Install app' });
    await expect(install).toBeVisible();
    // Nothing in the header spills off a phone screen.
    const overflow = await page.evaluate(() => document.querySelector('header')!.scrollWidth - document.querySelector('header')!.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await install.click();
    const dialog = page.getByRole('dialog', { name: 'Add Reelsmith to your Home Screen' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Add to Home Screen');
    await dialog.getByRole('button', { name: 'Got it' }).click();
    await expect(dialog).toBeHidden();
  });
});
