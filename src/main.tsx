import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { initAnalytics } from './lib/analytics';
import { listenForInstall } from './lib/install';

// Before the first render: the browser may offer installation straight away.
listenForInstall();
initAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support, multi-core AI and "Share → Reelsmith" (production only, so dev hot-reload isn't cached).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));

  // The service worker makes pages cross-origin isolated (multi-core AI), but only pages it
  // serves: on the very first visit, the page loaded before it. Reload once, while the visitor
  // hasn't started anything yet. Never in automated browsers, and never twice in a session.
  let touched = false;
  for (const type of ['pointerdown', 'keydown', 'touchstart']) addEventListener(type, () => (touched = true), { once: true, capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (self.crossOriginIsolated || touched || navigator.webdriver || document.documentElement.dataset.editing) return;
    try {
      if (sessionStorage.getItem('reelsmith-isolate')) return;
      sessionStorage.setItem('reelsmith-isolate', '1');
    } catch {
      return; // no storage: no way to guarantee a single reload
    }
    location.reload();
  });
}
