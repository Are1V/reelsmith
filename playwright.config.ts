import { defineConfig } from '@playwright/test';
import { TEST_DEMO_KEY_SHA256 } from './e2e/demo-key';

// End-to-end tests run against the production build in real Google Chrome
// (WebCodecs H.264 encoding isn't available in Playwright's bundled Chromium).
export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    // The build under test accepts the public test demo key (e2e/demo-key.ts).
    env: { VITE_DEMO_KEY_SHA256: TEST_DEMO_KEY_SHA256 },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
