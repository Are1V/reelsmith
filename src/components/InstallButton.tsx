import { useEffect, useState } from 'react';
import { track } from '../lib/analytics';
import { useInstall } from '../lib/install';

/**
 * "Install app", shown only where installing is possible: the browser's own dialog on
 * Chrome, Edge and Android, or the Add to Home Screen steps on iPhone and iPad.
 */
export default function InstallButton({ className = 'btn-ghost', compact = false }: { className?: string; compact?: boolean }) {
  const { state, install } = useInstall();
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (!help) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setHelp(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [help]);

  if (state !== 'prompt' && state !== 'ios') return null;

  const click = () => {
    track('Install clicked', { platform: state });
    if (state === 'ios') setHelp(true);
    else void install();
  };

  return (
    <>
      <button className={className} onClick={click} aria-label="Install app" title="Install Reelsmith as an app">
        <span aria-hidden>⬇</span>
        <span className={compact ? 'hidden sm:inline' : ''}>Install app</span>
      </button>
      {help && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setHelp(false)}>
          <div
            className="card rise w-full max-w-sm p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <img src="./icons/icon-192.png" alt="" className="h-12 w-12 rounded-xl" />
              <div>
                <h2 id="ios-install-title" className="font-semibold">
                  Add Reelsmith to your Home Screen
                </h2>
                <p className="text-xs text-muted">It opens full screen, like any other app.</p>
              </div>
            </div>
            <ol className="mt-4 space-y-2 text-sm">
              <li className="flex gap-3">
                <span className="grad-bg flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-black">1</span>
                <span>
                  In Safari, tap the <b>Share</b> button <span aria-hidden>(the square with an arrow)</span>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="grad-bg flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-black">2</span>
                <span>
                  Scroll down and tap <b>Add to Home Screen</b>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="grad-bg flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-black">3</span>
                <span>
                  Tap <b>Add</b>. Reelsmith is now on your Home Screen.
                </span>
              </li>
            </ol>
            <button className="btn-ghost mt-5 w-full" onClick={() => setHelp(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
