import { Check, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CAN_BUY, PLANS, REPO_URL, planById, type PlanId } from '../config';
import { track } from '../lib/analytics';
import { DEMO_KEYS, activate, deactivate, isDemoLicense } from '../lib/pro';

export const PRO_FEATURES = [
  '5 more caption styles and custom colours',
  '1080p export',
  'Every Hook Radar clip, exported in one click',
  'A post kit for every clip in a batch',
  'Your logo on every clip',
  'Auto-emoji captions',
];

type Props = {
  isPro: boolean;
  plan?: PlanId;
  /** A note to show first, e.g. the result of a license link. */
  message?: string;
  onChange(v: boolean): void;
  onClose(): void;
};

export default function ProModal({ isPro, plan: initial, message, onChange, onClose }: Props) {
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
      track('License activated', { kind: isDemoLicense() ? 'demo' : 'purchase' });
      onChange(true);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the license server.');
    } finally {
      setBusy(false);
    }
  };

  const keyForm = (
    <>
      <div className="flex gap-2">
        <input
          id="license-key"
          className="select min-w-0 flex-1 font-mono"
          placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && key && !busy && submit()}
        />
        <button className="btn-ghost" disabled={!key || busy} onClick={submit}>
          {busy ? 'Checking…' : 'Activate'}
        </button>
      </div>
      {error && (
        <p className="mt-2 text-xs text-hot" role="alert">
          {error}
        </p>
      )}
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/70 p-4 pb-safe sm:items-center" onClick={onClose}>
      <div className="card rise w-full max-w-md p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="pro-title" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pro-title" className="text-xl font-semibold tracking-tight">
              Reelsmith Pro
            </h2>
            <p className="hint mt-1">The free plan stays free: unlimited, with no watermark. Pro adds more and funds development.</p>
          </div>
          <button className="btn-quiet h-8 w-8 !p-0" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {message && (
          <p className="mt-4 rounded-lg border border-line bg-panel-2 p-3 text-sm text-zinc-200" role="status">
            {message}
          </p>
        )}

        {isPro ? (
          <>
            <p className="mt-5 rounded-lg border border-line bg-panel-2 p-3 text-sm text-zinc-300">
              {isDemoLicense()
                ? 'Pro is active on this device with a demo key. Every Pro feature is unlocked for testing.'
                : 'Pro is active on this device. Thank you for supporting Reelsmith.'}
            </p>
            <button
              className="btn-ghost mt-4 w-full"
              onClick={() => {
                deactivate();
                onChange(false);
                onClose();
              }}
            >
              {isDemoLicense() ? 'Remove the demo key from this device' : 'Remove the license from this device'}
            </button>
          </>
        ) : (
          <>
            <ul className="mt-5 grid gap-2 text-sm">
              {PRO_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-zinc-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-hot" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>

            <div className="mt-5 grid gap-2" role="radiogroup" aria-label="Plan">
              {PLANS.map((p) => (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={p.id === planId}
                  onClick={() => setPlanId(p.id)}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                    p.id === planId ? 'border-hot bg-hot/[0.06]' : 'border-line bg-panel-2 hover:border-line-strong'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${p.id === planId ? 'border-hot' : 'border-line-strong'}`}>
                      {p.id === planId && <span className="h-2 w-2 rounded-full bg-hot" />}
                    </span>
                    <span className="text-sm font-medium">{p.label}</span>
                    {p.badge && <span className="rounded-full bg-hot/10 px-2 py-0.5 text-[11px] font-medium text-hot">{p.badge}</span>}
                  </span>
                  <span className="text-sm tabular-nums">
                    <span className="font-semibold">{p.price}</span> <span className="text-muted">{p.period}</span>
                  </span>
                </button>
              ))}
            </div>

            {CAN_BUY ? (
              <>
                <a
                  className="btn-primary btn-lg mt-4 w-full"
                  href={plan.checkout}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track('Checkout clicked', { plan: plan.id })}
                >
                  Continue to checkout
                </a>
                <p className="mt-2 text-center text-[11px] text-subtle">
                  Secure checkout by Lemon Squeezy · {plan.id === 'lifetime' ? 'one payment, no subscription' : 'cancel anytime'} · 14-day refunds ·{' '}
                  <a className="underline hover:text-white" href="#terms" onClick={onClose}>
                    Terms
                  </a>
                </p>
              </>
            ) : (
              <div className="mt-4 rounded-xl border border-line bg-panel-2 p-4 text-sm">
                <p className="text-zinc-200">
                  <b>Pro goes on sale soon.</b> Everything in the free plan works today, with no limits.
                </p>
                <a className="mt-2 inline-flex items-center gap-1.5 text-xs text-hot hover:underline" href={REPO_URL} target="_blank" rel="noreferrer">
                  <Star className="h-3.5 w-3.5" aria-hidden />
                  Star Reelsmith on GitHub to hear when it launches
                </a>
                {import.meta.env.DEV && (
                  <p className="mt-2 text-[11px] text-subtle">
                    Developer note: set <code>VITE_CHECKOUT_MONTHLY</code>, <code>VITE_CHECKOUT_YEARLY</code> or <code>VITE_CHECKOUT_LIFETIME</code> (see README).
                  </p>
                )}
              </div>
            )}

            {(CAN_BUY || import.meta.env.DEV) && (
              <div className="mt-5 border-t border-line pt-4">
                <label className="label mb-2 block" htmlFor="license-key">
                  Already bought? Enter your license key
                </label>
                {keyForm}
              </div>
            )}
            {!CAN_BUY && !import.meta.env.DEV && DEMO_KEYS && (
              <details className="mt-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="cursor-pointer list-none text-center text-xs text-muted hover:text-white">Have a license or demo key?</summary>
                <div className="mt-3">
                  <label className="sr-only" htmlFor="license-key">
                    License or demo key
                  </label>
                  {keyForm}
                </div>
              </details>
            )}

            {import.meta.env.DEV && (
              <button
                className="mt-4 w-full text-xs text-subtle underline"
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
