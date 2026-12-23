import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { files, makeVideo } from './media';

// Screenshots of the real app for the install dialog (manifest "screenshots") and the README.
// Only on request:  npm run store-assets   (then rebuild, so the new images ship)
test.skip(!process.env.STORE_ASSETS, 'set STORE_ASSETS=1 to regenerate the screenshots');
test.setTimeout(180_000);

const root = path.join(import.meta.dirname, '..');
const out = (...p: string[]) => path.join(root, ...p);

// A short script with a hook, timed over the 9 s test recording.
const SCRIPT = 'Nobody tells you this. The secret to growing online is simple: post one short clip every single day. Here is why it works.';

function scriptSrt(): string {
  const words = SCRIPT.split(' ');
  const step = 8.4 / words.length;
  const stamp = (t: number) => `00:00:${t.toFixed(3).padStart(6, '0').replace('.', ',')}`;
  const file = path.join(path.dirname(files().srt), 'script.srt');
  const cues = words.map((w, i) => `${i + 1}\n${stamp(0.3 + i * step)} --> ${stamp(0.3 + (i + 0.92) * step)}\n${w}\n`);
  fs.writeFileSync(file, cues.join('\n'));
  return file;
}

async function openProject(page: Page, media: string) {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles(media);
  await expect(page.getByRole('button', { name: /Transcribe/ })).toBeEnabled();
  await page.locator('input[accept=".srt,.vtt,text/vtt"]').setInputFiles(scriptSrt());
  await expect(page.getByText(/Imported \d+ words/)).toBeVisible();
  // Phones show one part of the editor at a time: the headline switch is under Style.
  const tabs = page.getByRole('navigation', { name: 'Editor' });
  if (await tabs.isVisible()) await tabs.getByRole('tab', { name: 'Style' }).click();
  await page.getByRole('switch', { name: /Headline/ }).click();
  await page.getByRole('switch', { name: /Progress bar/ }).click();
  // Pause mid-sentence, so the preview shows a caption with its highlighted word.
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    const v = document.querySelector('video')!;
    v.pause();
    v.currentTime = 3.35;
  });
  // Let toasts fade and the preview catch up.
  await page.waitForTimeout(5000);
  // Turning the headline on scrolls the side panel to it: show the preview instead.
  await page.evaluate(() => {
    document.querySelector('aside')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(300);
}

async function shot(browser: Browser, file: string, size: { width: number; height: number }, scale: number, mobile: boolean, setup: (p: Page) => Promise<void>) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  await setup(page);
  await page.evaluate(() => document.fonts.ready);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  await context.close();
}

test('store screenshots and README images', async ({ browser, page }) => {
  const video = await makeVideo(page);
  const wide = { width: 1280, height: 800 };
  const narrow = { width: 412, height: 915 };

  await shot(browser, out('public/screenshots/home-wide.png'), wide, 1, false, async (p) => {
    await p.goto('/');
    await p.waitForTimeout(2500);
  });
  await shot(browser, out('public/screenshots/editor-wide.png'), wide, 1, false, (p) => openProject(p, files().audio));
  await shot(browser, out('public/screenshots/home-narrow.png'), narrow, 2, true, async (p) => {
    await p.goto('/');
    await p.waitForTimeout(2500);
  });
  await shot(browser, out('public/screenshots/editor-narrow.png'), narrow, 2, true, async (p) => {
    await openProject(p, files().audio); // ends on the Style tab, with the preview at the top
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(500);
  });
  await shot(browser, out('docs/workspace.png'), { width: 1440, height: 1000 }, 1, false, (p) => openProject(p, video));
});
