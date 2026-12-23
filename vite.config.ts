/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import splashScreens from './scripts/ios-splash.json' with { type: 'json' };

const origin = (url: string | undefined) => {
  try {
    return url ? new URL(url).origin : '';
  } catch {
    return '';
  }
};

/**
 * Content-Security-Policy: the page may only run its own code and talk to the few services it
 * needs, so injected markup can't load scripts or send data anywhere else. GitHub Pages can't
 * set headers, so it ships as a <meta> tag (which can't carry frame-ancestors or reporting).
 */
export function contentSecurityPolicy(env: Record<string, string>): string {
  const analytics = [
    env.VITE_PLAUSIBLE_DOMAIN ? origin(env.VITE_PLAUSIBLE_SRC || 'https://plausible.io/js/script.js') : '',
    env.VITE_UMAMI_WEBSITE_ID ? origin(env.VITE_UMAMI_SRC || 'https://cloud.umami.is/script.js') : '',
  ].filter(Boolean);
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // WebAssembly (speech recognition, AAC encoding) needs 'wasm-unsafe-eval'; JavaScript eval stays blocked.
    'script-src': ["'self'", "'wasm-unsafe-eval'", ...analytics],
    'worker-src': ["'self'", 'blob:'],
    // Whisper models from Hugging Face (whose downloads redirect to *.hf.co), license checks.
    'connect-src': ["'self'", 'https://huggingface.co', 'https://*.huggingface.co', 'https://*.hf.co', 'https://api.lemonsqueezy.com', 'data:', 'blob:', ...analytics],
    'img-src': ["'self'", 'data:', 'blob:'],
    'media-src': ["'self'", 'blob:'],
    'font-src': ["'self'", 'data:'],
    'style-src': ["'self'", "'unsafe-inline'"],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'frame-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
  return [...Object.entries(directives).map(([k, v]) => `${k} ${v.join(' ')}`), 'upgrade-insecure-requests'].join('; ');
}

/** Security and link-preview tags, plus the iPhone/iPad launch screens made by scripts/brand.mjs. */
function pageMeta(env: Record<string, string>, site: string, build: boolean): Plugin {
  return {
    name: 'reelsmith-page-meta',
    transformIndexHtml(html) {
      const image = site ? `${site}og.png` : './og.png';
      const head: HtmlTagDescriptor[] = [
        { tag: 'meta', attrs: { property: 'og:image', content: image } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: image } },
        ...splashScreens.map(({ w, h, r }) => ({
          tag: 'link',
          attrs: {
            rel: 'apple-touch-startup-image',
            media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
            href: `./splash/${w * r}x${h * r}.png`,
          },
        })),
      ];
      if (site) head.push({ tag: 'meta', attrs: { property: 'og:url', content: site } }, { tag: 'link', attrs: { rel: 'canonical', href: site } });
      const tags = head.map((t) => ({ ...t, injectTo: 'head' as const }));
      // Development is left out: Vite's dev server relies on inline scripts.
      if (!build) return tags;
      // Right after the charset, before any script. A build without it must fail, not ship unprotected.
      const charset = '<meta charset="UTF-8" />';
      if (!html.includes(charset)) throw new Error(`index.html needs ${charset} for the Content-Security-Policy to follow`);
      const csp = `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(env)}" />`;
      return { html: html.replace(charset, `${charset}\n    ${csp}`), tags };
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const site = env.VITE_SITE_URL ? env.VITE_SITE_URL.trim().replace(/\/*$/, '/') : '';
  return {
    // Relative base so the build works on GitHub Pages (/<repo>/), Cloudflare Pages, or any static host.
    base: './',
    plugins: [react(), tailwindcss(), pageMeta(env, site, command === 'build')],
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['@huggingface/transformers'] },
    // Unit tests live next to the code; browser tests (e2e/) run with Playwright.
    test: { include: ['src/**/*.test.ts'] },
  };
});
