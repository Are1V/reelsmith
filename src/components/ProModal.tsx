import { useEffect, useState } from 'react';
import { CAN_BUY, PLANS, REPO_URL, planById, type PlanId } from '../config';
import { track } from '../lib/analytics';
import { activate, deactivate } from '../lib/pro';

const FEATURES = [
  'All 8 animated caption styles + custom colours',
  '1080p export',
  'Every Hook Radar clip, batch-exported in one click, each with its post kit',
  'Your logo on every clip',
  'Auto-emoji captions 🔥',
];

type Props = { isPro: boolean; plan?: PlanId; onChange(v: boolean): void; onClose(): void };

export default function ProModal({ isPro, plan: initial, onChange, onClose }: Props) {
  const [planId, setPlanId] = useState<PlanId>(planById(initial).id);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const plan = planById(planId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await activate(key);
      track('License activated');
      onChange(true);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the license server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4" onClick={onClose}>
      <div className="card w-full max-w-md p-6" role="dialog" aria-modal="true" aria-labelledby="pro-title" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h2 id="pro-title" className="font-display text-3xl tracking-wide">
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
              {FEATURES.map((f) => (
                <li key={f} className="flex gap-2">
                  <span className="text-warm">✦</span>
                  {f}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Free stays free: unlimited, no watermark. Pro is how the project pays its bills.</p>

            <div className="mt-5 grid gap-2" role="radiogroup" aria-label="Plan">
              {PLANS.map((p) => (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={p.id === planId}
                  onClick={() => setPlanId(p.id)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-left transition ${
                    p.id === planId ? 'border-hot bg-hot/10' : 'border-line bg-panel-2 hover:border-muted/50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`h-3.5 w-3.5 rounded-full border-2 ${p.id === planId ? 'border-hot bg-hot' : 'border-muted'}`} />
                    <span className="font-semibold">{p.label}</span>
                    {p.badge && <span className="rounded-full bg-warm/15 px-2 py-0.5 text-[10px] font-bold text-warm">{p.badge}</span>}
                  </span>
                  <span className="font-mono text-sm">
                    {p.price} <span className="text-muted">{p.period}</span>
                  </span>
                </button>
              ))}
            </div>

            {CAN_BUY ? (
              <>
                <a
                  className="btn-primary mt-4 w-full"
                  href={plan.checkout}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track('Checkout clicked', { plan: plan.id })}
                >
                  Get Pro · {plan.price} {plan.period}
                </a>
                <p className="mt-2 text-center text-[11px] text-muted">
                  Secure checkout by Lemon Squeezy · {plan.id === 'lifetime' ? 'one payment, no subscription' : 'cancel anytime'} · 14-day refunds ·{' '}
                  <a className="underline" href="#terms" onClick={onClose}>
                    Terms
                  </a>
                </p>
              </>
            ) : (
              <div className="mt-4 rounded-xl border border-line bg-panel-2 p-3 text-sm">
                <p>
                  <b>Pro goes on sale soon.</b> Everything in the free plan works today, with no limits.
                </p>
                <a className="mt-2 inline-block text-xs text-hot underline" href={REPO_URL} target="_blank" rel="noreferrer">
                  ★ Star Reelsmith on GitHub to hear when it launches
                </a>
                {import.meta.env.DEV && (
                  <p className="mt-2 text-[11px] text-muted">
                    Developer note: set <code>VITE_CHECKOUT_MONTHLY</code>, <code>VITE_CHECKOUT_YEARLY</code> or <code>VITE_CHECKOUT_LIFETIME</code> (see README).
                  </p>
                )}
              </div>
            )}

            {(CAN_BUY || import.meta.env.DEV) && (
              <div className="mt-5">
                <label className="label mb-2 block" htmlFor="license-key">
                  Already bought? Enter your license key
                </label>
                <div className="flex gap-2">
                  <input
                    id="license-key"
                    className="select min-w-0 flex-1"
                    placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
                    autoComplete="off"
                    spellCheck={false}
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && key && !busy && submit()}
                  />
                  <button className="btn-ghost" disabled={!key || busy} onClick={submit}>
                    {busy ? '…' : 'Activate'}
                  </button>
                </div>
                {error && <p className="mt-2 text-xs text-hot">{error}</p>}
              </div>
            )}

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
