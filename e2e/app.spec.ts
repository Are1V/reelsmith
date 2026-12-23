import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { TEST_DEMO_KEY } from './demo-key';
import { files, makeVideo, probe } from './media';

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Anything the Content-Security-Policy blocks counts as an error too.
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP blocked ${e.blockedURI} (${e.violatedDirective})`)),
  );
});

test.afterEach(() => {
  expect(errors, 'no errors in the console').toEqual([]);
});

/** Open a file in the editor and import the matching subtitles. */
async function open(page: Page, file: string) {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await expect(page.getByRole('button', { name: /Transcribe/ })).toBeEnabled();
  await page.locator('input[accept=".srt,.vtt,text/vtt"]').setInputFiles(files().srt);
  await expect(page.getByText(/Imported 9 words/)).toBeVisible();
}

async function exportAndProbe(page: Page) {
  const download = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByRole('button', { name: /^Export (clip|video|audiogram)/ }).click();
  const d = await download;
  const path = test.info().outputPath(d.suggestedFilename());
  await d.saveAs(path);
  await expect(page.getByText(/^Exported/)).toBeVisible();
  return { name: d.suggestedFilename(), ...(await probe(page, path)) };
}

test('landing page, pricing and legal pages', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // The production build ships its Content-Security-Policy and referrer policy.
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toMatch(/(^|\s)'unsafe-eval'/); // JavaScript eval stays blocked ('wasm-unsafe-eval' is only for WebAssembly)
  expect(csp).not.toContain('cdn.jsdelivr.net');
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'strict-origin-when-cross-origin');
  await expect(page.getByText('Jump cuts in one click')).toBeVisible();
  await page.getByRole('link', { name: 'Refunds' }).click();
  await expect(page.getByRole('heading', { name: 'REFUNDS' })).toBeVisible();
  await expect(page.getByText('14 days')).toBeVisible();
  await page.getByRole('button', { name: /Back to Reelsmith/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('Pro dialog: plans, coming-soon state, Escape and the #pro link', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: 'Get Pro' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reelsmith Pro' });
  await expect(dialog).toBeVisible();
  for (const plan of ['Monthly', 'Yearly', 'Lifetime']) await expect(dialog.getByRole('radio', { name: new RegExp(plan) })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: /Yearly/ })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('radio', { name: /Yearly/ })).toContainText('Save 55%');
  // No checkout link in this build: say so plainly, and keep the key field out of the way.
  await expect(dialog.getByText('Pro goes on sale soon.')).toBeVisible();
  await expect(dialog.getByText('Have a license or demo key?')).toBeVisible();
  await expect(dialog.getByLabel('License or demo key')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // The pricing card's plan switch, then "Get Pro" opens the dialog on that plan.
  const billing = page.getByRole('radiogroup', { name: 'Billing' });
  await billing.getByRole('radio', { name: 'Lifetime' }).click();
  await expect(page.locator('#pricing')).toContainText('$79');
  await page.locator('#pricing').getByRole('button', { name: 'Get Pro' }).click();
  await expect(dialog.getByRole('radio', { name: /Lifetime/ })).toHaveAttribute('aria-checked', 'true');
  await dialog.getByRole('button', { name: 'Close' }).click();

  // Links like https://…/#pro open the dialog directly.
  await page.goto('/#pro');
  await expect(page.getByRole('dialog', { name: 'Reelsmith Pro' })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
});

test('a demo key unlocks Pro: a Pro style and a 1080p export, until it is removed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: 'Get Pro' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reelsmith Pro' });
  await dialog.getByText('Have a license or demo key?').click();
  // Typed in lower case, as a phone keyboard would: still accepted.
  await dialog.getByLabel('License or demo key').fill(TEST_DEMO_KEY.toLowerCase());
  await dialog.getByRole('button', { name: 'Activate' }).click();
  await expect(dialog).toBeHidden();
  const proButton = page.getByRole('banner').getByRole('button', { name: /^Pro$/ });
  await expect(proButton).toBeVisible();

  // Survives reloads (makeVideo and open() both load the page again).
  const video = await makeVideo(page);
  await open(page, video);
  await expect(proButton).toBeVisible();
  await page.getByRole('button', { name: /^neon$/i }).click();
  await expect(page.getByRole('button', { name: /^neon$/i })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog).toBeHidden(); // no upgrade prompt
  await page.getByRole('checkbox', { name: /1080p/ }).check();
  const out = await exportAndProbe(page);
  expect(out.width).toBe(1080);
  expect(out.height).toBe(1920);

  await proButton.click();
  await expect(dialog).toContainText('demo key');
  await dialog.getByRole('button', { name: 'Remove the demo key from this device' }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Get Pro' })).toBeVisible();
});

test('a license link activates Pro, and a wrong key explains itself', async ({ page }) => {
  // Keys that aren't the demo key are checked with Lemon Squeezy: answer for it, so no network is needed.
  await page.route('https://api.lemonsqueezy.com/**', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ activated: false, error: 'This license key was not found.' }) }),
  );
  await page.goto(`/#license=${encodeURIComponent('NOT-A-REAL-KEY-1234')}`);
  const dialog = page.getByRole('dialog', { name: 'Reelsmith Pro' });
  await expect(dialog.getByRole('status')).toHaveText('This license key was not found.');
  // The key never stays in the address bar.
  expect(new URL(page.url()).hash).toBe('');
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.goto(`/#license=${encodeURIComponent(TEST_DEMO_KEY)}`);
  await expect(dialog).toContainText('Pro is active on this device with a demo key');
  await expect(page.getByRole('banner').getByRole('button', { name: /^Pro$/ })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
});

test('post kit: a title, caption and hashtags for each platform, ready to copy', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, files().audio);
  const kit = page.getByTestId('post-kit');
  await expect(kit).toBeVisible();

  const caption = kit.getByRole('textbox', { name: 'TikTok caption' });
  await expect(caption).toHaveValue('Hello there.\n\n#Test');
  await kit.getByRole('button', { name: 'Copy TikTok caption' }).click();
  await expect(kit.getByRole('button', { name: 'Copy TikTok caption' })).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Hello there.\n\n#Test');

  await kit.getByRole('tab', { name: 'Shorts' }).click();
  await expect(kit.getByRole('textbox', { name: 'Shorts title' })).toHaveValue('Hello there.');
  await expect(kit.getByRole('textbox', { name: 'Shorts description' })).toHaveValue(/#Shorts$/);

  // The on-screen headline becomes the title everywhere.
  await page.getByRole('switch', { name: /Headline/ }).click();
  await page.getByLabel('Headline text').fill('The two words that matter');
  await expect(kit.getByRole('textbox', { name: 'Shorts title' })).toHaveValue('The two words that matter');
});

test('safe-zone guides warn when captions sit under the platform UI', async ({ page }) => {
  await open(page, files().audio);
  const guides = page.getByRole('radiogroup', { name: 'Safe-zone guides' });
  await guides.getByRole('radio', { name: 'TikTok' }).click();
  await expect(guides.getByRole('radio', { name: 'TikTok' })).toHaveAttribute('aria-checked', 'true');
  const warning = page.getByText(/Captions sit under TikTok/);
  await expect(warning).toBeHidden();

  // Push the captions to the very bottom of the frame.
  await page.getByLabel('Position', { exact: true }).press('End');
  await expect(warning).toBeVisible();
  await page.getByRole('button', { name: 'Move them up' }).click();
  await expect(warning).toBeHidden();
  await expect(page.getByLabel('Position', { exact: true })).toHaveValue('0.7');

  // The guides only apply to vertical video.
  await page.getByRole('radio', { name: '16:9' }).click();
  await expect(guides).toBeHidden();
});

test('playing never scrolls the page away from the video; only the transcript follows along', async ({ page }) => {
  // A long transcript, so the transcript box itself has to scroll as the words go by.
  const words = Array.from({ length: 400 }, (_, i) => `word${i}`);
  const stamp = (t: number) => `00:00:${t.toFixed(3).padStart(6, '0').replace('.', ',')}`;
  const step = 8.4 / words.length;
  const srt = test.info().outputPath('long.srt');
  fs.writeFileSync(srt, words.map((w, i) => `${i + 1}\n${stamp(0.3 + i * step)} --> ${stamp(0.3 + (i + 0.9) * step)}\n${w}\n`).join('\n'));
  const video = await makeVideo(page);
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles(video);
  await expect(page.getByRole('button', { name: /Transcribe/ })).toBeEnabled();
  await page.locator('input[accept=".srt,.vtt,text/vtt"]').setInputFiles(srt);
  await expect(page.getByText(/Imported 400 words/)).toBeVisible();

  // Watching from the top of the page, near the end of the video, where the words are far down the transcript.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector('video')!.currentTime = 7;
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => ({
    page: window.scrollY,
    transcript: document.querySelector('[data-i]')!.closest('.overflow-y-auto')!.scrollTop,
  }));
  expect(after.page, 'the page stays where the user is watching').toBe(0);
  expect(after.transcript, 'the transcript scrolls itself to the spoken word').toBeGreaterThan(0);
});

test('captions can be dragged anywhere and resized from their corner', async ({ page }) => {
  await open(page, files().audio);
  const preview = page.getByTestId('preview');
  // "um this is a test." is on screen at 3.7 s.
  await page.evaluate(() => {
    const v = document.querySelector('video')!;
    v.pause();
    v.currentTime = 3.7;
  });
  await expect(preview).toHaveAttribute('data-captions', /^\d+ \d+ \d+ \d+$/);
  const box = async () => (await preview.getAttribute('data-captions'))!.split(' ').map(Number);
  const r = (await preview.boundingBox())!;

  // Grab the middle of the captions and drag them up and to the left.
  const before = await preview.getAttribute('data-captions');
  const [x, y, w, h] = await box();
  await page.mouse.move(r.x + x + w / 2, r.y + y + h / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + x + w / 2 - 30, r.y + y + h / 2 - 150, { steps: 10 });
  await page.mouse.up();
  const position = page.getByLabel('Position', { exact: true });
  expect(Number(await position.inputValue())).toBeLessThan(0.6);
  await expect(preview).not.toHaveAttribute('data-captions', before!);

  // Make them bigger from the corner handle.
  const [x2, y2, w2, h2] = await box();
  await page.mouse.move(r.x + x2 + w2, r.y + y2 + h2);
  await page.mouse.down();
  await page.mouse.move(r.x + x2 + w2 + 60, r.y + y2 + h2 + 40, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByText(/^Size · (1[1-9]\d|2\d\d)%$/)).toBeVisible();

  await page.getByRole('button', { name: 'Reset position' }).click();
  await expect(position).toHaveValue('0.72');
});

test('captions translate into another language, can be edited, and export as subtitles', async ({ page }) => {
  // Stand in for the browser's built-in translator, so no model needs downloading.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Translator', {
      configurable: true,
      value: {
        availability: async () => 'available',
        create: async ({ targetLanguage }: { targetLanguage: string }) => ({ translate: async (t: string) => `[${targetLanguage}] ${t}`, destroy() {} }),
      },
    });
  });
  await open(page, files().audio);
  const srt = async () => {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '.SRT' }).click();
    const d = await download;
    return { name: d.suggestedFilename(), text: fs.readFileSync((await d.path())!, 'utf8') };
  };

  const panel = page.getByTestId('translate');
  await expect(panel.getByLabel('Translate from')).toHaveValue('en'); // guessed from the transcript
  await panel.getByLabel('Translate to').selectOption('es');
  await expect(panel).toContainText('Built-in translator');
  await panel.getByRole('button', { name: 'Translate captions' }).click();
  await expect(panel.getByRole('switch')).toHaveAttribute('aria-checked', 'true');

  let file = await srt();
  expect(file.name).toMatch(/\.es\.srt$/);
  expect(file.text).toContain('[es] Hello there.');
  expect(file.text).not.toContain('um');

  await panel.getByText(/Edit the Spanish captions/).click();
  await panel.getByLabel('Translation of sentence 1').fill('Hola a todos.');
  file = await srt();
  expect(file.text).toContain('Hola a todos.');

  // Back to the original words.
  await panel.getByRole('switch').click();
  file = await srt();
  expect(file.name).not.toContain('.es.');
  expect(file.text).toContain('Hello there.');
  expect(file.text).not.toContain('[es]');
});

test('pasting a YouTube link explains how to start from your own video', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'https://www.youtube.com/watch?v=abc123');
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }));
  });
  await expect(page.getByRole('status')).toContainText('YouTube Studio');
});

// Real translation with the downloadable NLLB-200 model (~900 MB), only on request: E2E_TRANSLATE=1 npm run test:e2e
test('translates with the on-device NLLB model', async ({ page }) => {
  test.skip(!process.env.E2E_TRANSLATE, 'set E2E_TRANSLATE=1 to run (downloads about 900 MB)');
  test.setTimeout(900_000);
  // No built-in translator: the downloadable model does the work.
  await page.addInitScript(() => Object.defineProperty(window, 'Translator', { configurable: true, value: undefined }));
  await open(page, files().audio);
  const panel = page.getByTestId('translate');
  await panel.getByLabel('Translate to').selectOption('fa');
  await panel.getByRole('button', { name: 'Download model and translate' }).click();
  await expect(panel.getByRole('switch')).toBeVisible({ timeout: 840_000 });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '.SRT' }).click();
  const text = fs.readFileSync((await (await download).path())!, 'utf8');
  expect(text).toMatch(/[\u0600-\u06FF]{3,}/); // Persian script
});

test('jump cuts remove pauses and fillers from the exported video', async ({ page }) => {
  const video = await makeVideo(page);
  await open(page, video);

  // Every word is in the transcript.
  for (const w of ['Hello', 'um', 'Goodbye']) await expect(page.locator('[data-i]', { hasText: w }).first()).toBeVisible();

  await page.getByRole('switch', { name: 'Remove pauses' }).click();
  await page.getByRole('switch', { name: 'Remove filler words' }).click();
  await expect(page.getByText('(1 found)')).toBeVisible();
  await expect(page.locator('[data-i]', { hasText: 'um' })).toHaveClass(/line-through/);
  await expect(page.getByTestId('saved')).toContainText('s ·');

  // Export the whole (cut) video and check the file itself.
  const out = await exportAndProbe(page);
  expect(out.name).toMatch(/\.mp4$/);
  expect(out.width).toBe(720);
  expect(out.height).toBe(1280);
  // 9 s source → about 4.6 s after cuts (see e2e/media.ts for the timeline).
  expect(out.duration).toBeGreaterThan(4.2);
  expect(out.duration).toBeLessThan(5.1);
  expect(Math.abs(out.audioDuration - out.duration)).toBeLessThan(0.15);
  // The source has 1.6 s and 2.1 s pauses; none survive.
  expect(out.longestSilence).toBeLessThan(0.6);
});

test('cut words by hand, undo and redo', async ({ page }) => {
  await open(page, files().audio);
  const word = page.locator('[data-i]', { hasText: 'Goodbye' });

  await page.getByRole('radio', { name: /Cut words/ }).click();
  await word.click();
  await expect(word).toHaveClass(/line-through/);
  await expect(page.getByText('restore 1 cut word')).toBeVisible();

  await page.keyboard.press('Control+z');
  await expect(word).not.toHaveClass(/line-through/);
  await page.keyboard.press('Control+Shift+z');
  await expect(word).toHaveClass(/line-through/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(word).not.toHaveClass(/line-through/);
});

test('audio files export as an audiogram with headline and progress bar', async ({ page }) => {
  await open(page, files().audio);
  await expect(page.getByText('Audiogram look')).toBeVisible();
  await page.getByRole('button', { name: 'Ocean background' }).click();
  await page.getByRole('switch', { name: /Headline/ }).click();
  await page.getByLabel('Headline text').fill('Testing the audiogram');
  await page.getByRole('switch', { name: /Progress bar/ }).click();

  // Make a 4 s clip with the I / O keys (shortcuts are ignored while typing, so leave the text box).
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.querySelector('video')!.currentTime = 3;
  });
  await page.keyboard.press('i');
  await page.evaluate(() => (document.querySelector('video')!.currentTime = 7));
  await page.keyboard.press('o');
  await expect(page.getByText('Clip · 4.0s')).toBeVisible();

  const out = await exportAndProbe(page);
  expect(out.width).toBe(720);
  expect(out.height).toBe(1280);
  expect(out.duration).toBeGreaterThan(3.8);
  expect(out.duration).toBeLessThan(4.3);
  expect(out.audioDuration).toBeGreaterThan(3.8);
});

test('restores the transcript when the same file is opened again', async ({ page }) => {
  await open(page, files().audio);
  await page.getByRole('switch', { name: 'Remove pauses' }).click();
  await page.waitForTimeout(1000); // autosave is debounced
  await page.reload();
  await page.locator('input[type=file]').first().setInputFiles(files().audio);
  await expect(page.getByText(/Welcome back/)).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Remove pauses' })).toHaveAttribute('aria-checked', 'true');
});

// Real speech recognition. Downloads a public speech sample and the 40 MB Whisper model,
// so it only runs on request: E2E_WHISPER=1 npm run test:e2e
test('transcribes real speech with Whisper', async ({ page }) => {
  test.skip(!process.env.E2E_WHISPER, 'set E2E_WHISPER=1 to run');
  test.setTimeout(600_000);
  const res = await fetch('https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/jfk.wav');
  const path = test.info().outputPath('jfk.wav');
  (await import('node:fs')).writeFileSync(path, Buffer.from(await res.arrayBuffer()));

  await page.goto('/');
  // As visitors get it: once the service worker serves the page, it is cross-origin isolated (multi-core).
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
  await page.reload();
  expect(await page.evaluate(() => self.crossOriginIsolated)).toBe(true);
  await page.locator('input[type=file]').first().setInputFiles(path);
  await page.getByLabel('Model').selectOption('tiny');
  await page.getByLabel('Language').selectOption('en');
  await page.getByRole('button', { name: /^Transcribe/ }).click();
  await expect(page.getByRole('button', { name: /Re-transcribe/ })).toBeVisible({ timeout: 540_000 });
  const text = (await page.locator('[data-i]').allTextContents()).join(' ').toLowerCase();
  expect(text).toContain('ask not what your country can do for you');
});
