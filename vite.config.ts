/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages (/<repo>/), Cloudflare Pages, or any static host.
  base: './',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  // Unit tests live next to the code; browser tests (e2e/) run with Playwright.
  test: { include: ['src/**/*.test.ts'] },
});
