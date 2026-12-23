/**
 * Files that arrive from the operating system instead of the file picker, once Reelsmith is
 * installed as an app:
 *  - "Share → Reelsmith" from a phone's gallery (Web Share Target). The service worker keeps
 *    the shared file in Cache Storage, on this device, and opens the app with ?shared=1.
 *  - "Open with → Reelsmith" on a computer (File Handling API, delivered via launchQueue).
 */

// Keep both in step with public/sw.js.
const INBOX_CACHE = 'reelsmith-inbox';
const INBOX_KEY = 'shared-media';

const MEDIA_EXT = /\.(mp4|m4v|mov|webm|mkv|m4a|mp3|wav|ogg|oga|opus|aac|flac)$/i;

export const isMedia = (f: File) => f.type.startsWith('video/') || f.type.startsWith('audio/') || MEDIA_EXT.test(f.name);

export type Shared = File | 'missing' | null;

async function take(): Promise<Shared> {
  const url = new URL(location.href);
  const flag = url.searchParams.get('shared');
  if (flag === null) return null;
  // Drop the flag at once, so a reload doesn't look for the file again.
  url.searchParams.delete('shared');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  if (flag !== '1' || !('caches' in window)) return 'missing';
  try {
    const cache = await caches.open(INBOX_CACHE);
    const res = await cache.match(INBOX_KEY);
    if (!res) return 'missing';
    const blob = await res.blob();
    await cache.delete(INBOX_KEY);
    const file = new File([blob], decodeURIComponent(res.headers.get('x-name') || 'shared-video'), {
      type: blob.type || res.headers.get('content-type') || '',
      // The original timestamp, so re-sharing the same video restores its saved transcript.
      lastModified: Number(res.headers.get('x-modified')) || Date.now(),
    });
    return file.size && isMedia(file) ? file : 'missing';
  } catch {
    return 'missing';
  }
}

let shared: Promise<Shared> | null = null;

/** The file shared into the app, if it was opened that way. Safe to call more than once. */
export const takeSharedFile = () => (shared ??= take());

type LaunchQueue = { setConsumer(consumer: (params: { files?: { getFile(): Promise<File> }[] }) => void): void };

/** Files opened with "Open with → Reelsmith" (Chromium desktop). */
export function onLaunchFiles(open: (f: File) => void) {
  const queue = (window as Window & { launchQueue?: LaunchQueue }).launchQueue;
  queue?.setConsumer(async ({ files }) => {
    for (const handle of files ?? []) {
      try {
        const f = await handle.getFile();
        if (isMedia(f)) return open(f);
      } catch {
        // The file went away or can't be read: try the next one.
      }
    }
  });
}
