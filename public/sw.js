// Offline support, multi-core AI, and "Share → Reelsmith" for the installed app.
// App files are cached as they load; AI models are cached separately by Transformers.js
// (Cache API), so after one successful run Reelsmith works without internet.
const CACHE = 'reelsmith-v4';

// Cross-origin isolation. GitHub Pages can't send these headers, so the worker adds them to
// everything it serves. They let the speech and translation engines use several processor
// cores (SharedArrayBuffer), which makes them several times faster on devices without a
// usable GPU, like most budget phones. The app loads nothing cross-origin except CORS
// requests (AI models, license checks), which these headers allow.
const ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
function isolate(res) {
  // Only our own readable responses; redirects, opaque and error responses pass through as they are.
  if (!res || res.type !== 'basic' || !res.ok) return res;
  const headers = new Headers(res.headers);
  for (const [name, value] of Object.entries(ISOLATION)) headers.set(name, value);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
// A video shared from another app waits here, on this device, until the page picks it up.
// Keep both names in step with src/lib/inbox.ts.
const INBOX = 'reelsmith-inbox';
const INBOX_KEY = 'shared-media';
// Only media is accepted from other apps.
const MEDIA = (f) => /^(video|audio)\//.test(f.type || '') || /\.(mp4|m4v|mov|webm|mkv|m4a|mp3|wav|ogg|oga|opus|aac|flac)$/i.test(f.name || '');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('reelsmith-') && k !== CACHE && k !== INBOX).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const put = (req, res) => {
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
};

// Web Share Target: the system share sheet POSTs the file here (see share_target in the manifest).
async function receiveShare(req) {
  const back = new URL('./', self.registration.scope);
  try {
    const form = await req.formData();
    const file = form.getAll('media').find((f) => typeof f !== 'string' && f.size > 0 && MEDIA(f));
    if (!file) throw new Error('nothing shared');
    const inbox = await caches.open(INBOX);
    await inbox.put(
      new URL(INBOX_KEY, self.registration.scope).href,
      new Response(file, {
        headers: {
          'content-type': file.type || 'application/octet-stream',
          'x-name': encodeURIComponent(file.name || 'shared-video'),
          'x-modified': String(file.lastModified || Date.now()),
        },
      }),
    );
    back.searchParams.set('shared', '1');
  } catch {
    back.searchParams.set('shared', 'failed');
  }
  return Response.redirect(back.href, 303);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== 'GET') return;

  // Pages: network first so updates ship immediately, cache as fallback.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => put(req, r))
        .catch(() => caches.match(req).then((r) => r || caches.match('./')))
        .then(isolate),
    );
    return;
  }
  // Hashed assets never change: cache first.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => put(req, r))).then(isolate));
});
