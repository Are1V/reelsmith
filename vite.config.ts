/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Link previews (Facebook, X, LinkedIn, WhatsApp…) need absolute image URLs. With the site's
 * address (VITE_SITE_URL, set automatically on GitHub Pages) they get one, plus a canonical link.
 */
function socialMeta(site: string): Plugin {
  return {
    name: 'reelsmith-social-meta',
    transformIndexHtml() {
      const image = site ? `${site}og.png` : './og.png';
      const tags: HtmlTagDescriptor[] = [
        { tag: 'meta', attrs: { property: 'og:image', content: image } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: image } },
      ];
      if (site) {
        tags.push({ tag: 'meta', attrs: { property: 'og:url', content: site } }, { tag: 'link', attrs: { rel: 'canonical', href: site } });
      }
      return tags.map((t) => ({ ...t, injectTo: 'head' as const }));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const site = env.VITE_SITE_URL ? env.VITE_SITE_URL.trim().replace(/\/*$/, '/') : '';
  return {
    // Relative base so the build works on GitHub Pages (/<repo>/), Cloudflare Pages, or any static host.
    base: './',
    plugins: [react(), tailwindcss(), socialMeta(site)],
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['@huggingface/transformers'] },
    // Unit tests live next to the code; browser tests (e2e/) run with Playwright.
    test: { include: ['src/**/*.test.ts'] },
  };
});
