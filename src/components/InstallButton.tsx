import { Download, Plus, Share, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { track } from '../lib/analytics';
import { useInstall } from '../lib/install';

/** The Add to Home Screen steps for iPhone and iPad, where browsers can't install apps by themselves. */
export function IosInstallDialog({ onClose }: { onClose(): void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const steps: [React.ReactNode, React.ReactNode][] = [
    [<Share key="i" className="h-4 w-4" />, <>Open Reelsmith in <b>Safari</b> and tap <b>Share</b>.</>],
    [<Plus key="i" className="h-4 w-4" />, <>Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.</>],
    [<Download key="i" className="h-4 w-4" />, <>Open it from your Home Screen. It runs full screen, like any other app.</>],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 pb-safe sm:items-center" onClick={onClose}>
      <div className="card rise w-full max-w-sm p-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="ios-install-title" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <img src="./icons/icon-192.png" alt="" className="h-12 w-12 rounded-xl" />
          <div className="min-w-0 flex-1">
            <h2 id="ios-install-title" className="font-semibold">
              Add Reelsmith to your Home Screen
            </h2>
            <p className="hint mt-0.5">iPhone and iPad install apps from the web through Safari.</p>
          </div>
          <button className="btn-quiet h-8 w-8 !p-0" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <ol className="mt-5 space-y-3 text-sm">
          {steps.map(([icon, text], i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-panel-2 text-zinc-200">{icon}</span>
              <span className="pt-1 text-zinc-300">{text}</span>
            </li>
          ))}
        </ol>
        <button className="btn-ghost mt-5 w-full" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}

/**
 * "Install app", shown only where installing is possible: the browser's own dialog on
 * Chrome, Edge and Android, or the Add to Home Screen steps on iPhone and iPad.
 */
export default function InstallButton({ className = 'btn-ghost', compact = false }: { className?: string; compact?: boolean }) {
  const { state, install } = useInstall();
  const [help, setHelp] = useState(false);

  if (state !== 'prompt' && state !== 'ios') return null;

  const click = () => {
    track('Install clicked', { platform: state });
    if (state === 'ios') setHelp(true);
    else void install();
  };

  return (
    <>
      <button className={className} onClick={click} aria-label="Install app" title="Install Reelsmith as an app">
        <Download className="h-4 w-4" aria-hidden />
        <span className={compact ? 'hidden sm:inline' : ''}>Install app</span>
      </button>
      {help && <IosInstallDialog onClose={() => setHelp(false)} />}
    </>
  );
}
