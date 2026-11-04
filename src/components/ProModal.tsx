import { useState } from 'react';
import { CHECKOUT_URL, activate, deactivate } from '../lib/pro';

export default function ProModal({ isPro, onChange, onClose }: { isPro: boolean; onChange(v: boolean): void; onClose(): void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await activate(key);
      onChange(true);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the license server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h2 className="font-display text-3xl tracking-wide">
            REELSMITH <span className="grad-text">PRO</span>
          </h2>
          <button className="text-muted hover:text-white" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {isPro ? (
          <>
            <p className="mt-3 text-sm text-muted">Pro is active on this browser. Thank you for supporting independent open source ❤️</p>
            <button
              className="btn-ghost mt-6 w-full"
              onClick={() => {
                deactivate();
                onChange(false);
                onClose();
              }}
            >
              Remove license from this browser
            </button>
          </>
        ) : (
          <>
            <ul className="mt-4 space-y-1.5 text-sm">
              <li>✦ All 8 animated caption styles + custom colours</li>
              <li>✦ 1080p export</li>
              <li>✦ Every Hook Radar clip suggestion, batch-exported in one click</li>
              <li>✦ Your logo on every clip</li>
              <li>✦ Auto-emoji captions 🔥</li>
            </ul>
            <p className="mt-3 text-xs text-muted">Free stays free: unlimited, no watermark. Pro is how the project pays its bills.</p>

            {CHECKOUT_URL ? (
              <>
                <a className="btn-primary mt-5 w-full" href={CHECKOUT_URL} target="_blank" rel="noreferrer">
                  Buy Pro: $5 / month
                </a>
                <p className="mt-2 text-center text-[11px] text-muted">
                  Secure checkout by Lemon Squeezy · 14-day refunds ·{' '}
                  <a className="underline" href="#terms" onClick={onClose}>
                    Terms
                  </a>
                </p>
              </>
            ) : (
              <p className="mt-5 rounded-lg border border-line bg-panel-2 p-3 text-xs text-muted">
                Checkout isn't configured yet. Set <code>VITE_PRO_CHECKOUT_URL</code> (see README).
              </p>
            )}

            <div className="mt-5">
              <p className="label mb-2">Already bought? Enter your license key</p>
              <div className="flex gap-2">
                <input
                  className="select flex-1"
                  placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && key && submit()}
                />
                <button className="btn-ghost" disabled={!key || busy} onClick={submit}>
                  {busy ? '…' : 'Activate'}
                </button>
              </div>
              {error && <p className="mt-2 text-xs text-hot">{error}</p>}
            </div>

            {import.meta.env.DEV && (
              <button
                className="mt-4 w-full text-xs text-muted underline"
                onClick={() => {
                  onChange(true);
                  onClose();
                }}
              >
                Dev mode: unlock Pro for this session
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
