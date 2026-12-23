/**
 * "Install app": Chromium browsers (desktop and Android) fire beforeinstallprompt, which we
 * keep to show our own Install button. iPhone and iPad have no prompt, so we explain the
 * Share → Add to Home Screen steps instead.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { track } from './analytics';

type PromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: PromptEvent | null = null;
let installed = false;
const subscribers = new Set<() => void>();
const emit = () => subscribers.forEach((f) => f());

/** Call before the first render: Chrome can fire beforeinstallprompt very early. */
export function listenForInstall() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    emit();
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
    track('App installed');
  });
}

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

// iPadOS reports itself as a Mac: tell them apart by touch support.
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** prompt: we can show the browser's install dialog. ios: show the manual steps. */
export type InstallState = 'prompt' | 'ios' | 'installed' | 'unavailable';

function snapshot(): InstallState {
  if (installed || isStandalone()) return 'installed';
  if (deferred) return 'prompt';
  return isIOS() ? 'ios' : 'unavailable';
}

const subscribe = (f: () => void) => {
  subscribers.add(f);
  return () => void subscribers.delete(f);
};

export function useInstall() {
  const state = useSyncExternalStore(subscribe, snapshot, () => 'unavailable' as InstallState);
  /** Shows the browser's install dialog. Resolves true if the user accepted. */
  const install = useCallback(async () => {
    const e = deferred;
    if (!e) return false;
    deferred = null; // a prompt event can only be used once
    await e.prompt();
    const { outcome } = await e.userChoice;
    emit();
    return outcome === 'accepted';
  }, []);
  return { state, install };
}
