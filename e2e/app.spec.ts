import { expect, test, type Page } from '@playwright/test';
import { files, makeVideo, probe } from './media';

const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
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
  await page.getByRole('button', { name: /⬇ Export/ }).click();
  const d = await download;
  const path = test.info().outputPath(d.suggestedFilename());
  await d.saveAs(path);
  await expect(page.getByText(/Exported!/)).toBeVisible();
  return { name: d.suggestedFilename(), ...(await probe(page, path)) };
}

test('landing page, pricing and legal pages', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Jump cuts in one click')).toBeVisible();
  await page.getByRole('link', { name: 'Refunds' }).click();
  await expect(page.getByRole('heading', { name: 'REFUNDS' })).toBeVisible();
  await expect(page.getByText('14 days')).toBeVisible();
  await page.getByRole('button', { name: /Back to Reelsmith/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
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
  await page.locator('input[type=file]').first().setInputFiles(path);
  await page.getByLabel('Model').selectOption('tiny');
  await page.getByLabel('Language').selectOption('en');
  await page.getByRole('button', { name: /✨ Transcribe/ }).click();
  await expect(page.getByRole('button', { name: /Re-transcribe/ })).toBeVisible({ timeout: 540_000 });
  const text = (await page.locator('[data-i]').allTextContents()).join(' ').toLowerCase();
  expect(text).toContain('ask not what your country can do for you');
});
