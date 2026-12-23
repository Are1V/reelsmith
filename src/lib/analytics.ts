/**
 * Optional usage counts, so you can see where people drop off between opening a file,
 * exporting and buying Pro. Uses Plausible or Umami: both cookieless, no personal data.
 *
 * Off unless the site owner sets VITE_PLAUSIBLE_DOMAIN or VITE_UMAMI_WEBSITE_ID at build
 * time. Events never contain file names, transcripts or anything the user typed.
 */
type Props = Record<string, string | number | boolean>;
type PlausibleFn = ((event: string, options?: { props?: Props }) => void) & { q?: unknown[] };

declare global {
  interface Window {
    plausible?: PlausibleFn;
    umami?: { track(event: string, data?: Props): void };
  }
}

const PLAUSIBLE = (import.meta.env.VITE_PLAUSIBLE_DOMAIN ?? '').trim();
const UMAMI = (import.meta.env.VITE_UMAMI_WEBSITE_ID ?? '').trim();

/** Which provider is on, for the privacy page. */
export const ANALYTICS: 'Plausible' | 'Umami' | null = PLAUSIBLE ? 'Plausible' : UMAMI ? 'Umami' : null;

let started = false;
// Umami has no queue of its own: events sent before its script loads wait here.
const pending: [string, Props | undefined][] = [];

function inject(src: string, attrs: Record<string, string>, onload?: () => void) {
  const s = document.createElement('script');
  s.defer = true;
  // CORS mode: the page is cross-origin isolated (see public/sw.js), which blocks no-cors scripts from other sites.
  s.crossOrigin = 'anonymous';
  s.src = src;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  if (onload) s.onload = onload;
  document.head.appendChild(s);
}

export function initAnalytics() {
  // Never counts local development.
  if (started || !ANALYTICS || import.meta.env.DEV) return;
  started = true;
  if (PLAUSIBLE) {
    const stub: PlausibleFn = (...args) => (stub.q = stub.q ?? []).push(args);
    window.plausible = window.plausible ?? stub;
    inject(import.meta.env.VITE_PLAUSIBLE_SRC || 'https://plausible.io/js/script.js', { 'data-domain': PLAUSIBLE });
  } else {
    inject(import.meta.env.VITE_UMAMI_SRC || 'https://cloud.umami.is/script.js', { 'data-website-id': UMAMI }, () => {
      for (const [event, props] of pending.splice(0)) window.umami?.track(event, props);
    });
  }
}

/** Count an event. A no-op when analytics is off; never throws. */
export function track(event: string, props?: Props) {
  if (!started) return;
  try {
    if (PLAUSIBLE) window.plausible?.(event, props ? { props } : undefined);
    else if (window.umami) window.umami.track(event, props);
    else if (pending.length < 50) pending.push([event, props]);
  } catch {
    // Analytics must never break the app.
  }
}
