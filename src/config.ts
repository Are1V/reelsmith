// Site settings. Set them as repository variables (see README) or in a local .env file.

/** Your GitHub repository, linked from the header and the legal pages. */
export const REPO_URL = import.meta.env.VITE_REPO_URL || 'https://github.com/Are1V/reelsmith';

/** Where people can reach you about privacy, licenses and refunds. Falls back to GitHub issues. */
export const CONTACT = import.meta.env.VITE_CONTACT_EMAIL ? `mailto:${import.meta.env.VITE_CONTACT_EMAIL}` : `${REPO_URL}/issues`;
export const CONTACT_LABEL = import.meta.env.VITE_CONTACT_EMAIL || 'GitHub issues';

/** The Android app: the latest signed APK from GitHub Releases, or a Google Play listing once there is one. */
export const PLAY_STORE_URL = import.meta.env.VITE_PLAY_STORE_URL || '';
export const ANDROID_APK_URL = import.meta.env.VITE_ANDROID_APK_URL || `${REPO_URL}/releases/latest/download/Reelsmith.apk`;

// ── Pro plans ────────────────────────────────────────────────────────────────

export type PlanId = 'monthly' | 'yearly' | 'lifetime';

export type Plan = {
  id: PlanId;
  label: string;
  /** Display price, e.g. "$9". Keep it in step with the price in Lemon Squeezy. */
  price: string;
  period: string;
  /** Lemon Squeezy checkout link, or '' when this plan isn't on sale. */
  checkout: string;
  badge?: string;
};

type Env = Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

const amount = (price: string) => {
  const m = /\d+(?:[.,]\d+)?/.exec(price);
  return m ? parseFloat(m[0].replace(',', '.')) : NaN;
};

/** Percentage saved by paying yearly instead of 12 monthly payments (0 if unknown). */
export function yearlySavings(monthly: string, yearly: string): number {
  const m = amount(monthly);
  const y = amount(yearly);
  if (!(m > 0 && y > 0)) return 0;
  return Math.max(0, Math.round((1 - y / (m * 12)) * 100));
}

/**
 * The Pro plans, from build-time settings. Once at least one checkout link is set, only plans
 * that can actually be bought are listed; before that, all three are shown as "coming soon".
 */
export function plansFrom(env: Env): Plan[] {
  const monthly: Plan = {
    id: 'monthly',
    label: 'Monthly',
    price: text(env.VITE_PRICE_MONTHLY) || '$9',
    period: '/ month',
    // VITE_PRO_CHECKOUT_URL is the setting's name from before there were several plans.
    checkout: text(env.VITE_CHECKOUT_MONTHLY) || text(env.VITE_PRO_CHECKOUT_URL),
  };
  const yearly: Plan = {
    id: 'yearly',
    label: 'Yearly',
    price: text(env.VITE_PRICE_YEARLY) || '$49',
    period: '/ year',
    checkout: text(env.VITE_CHECKOUT_YEARLY),
  };
  const lifetime: Plan = {
    id: 'lifetime',
    label: 'Lifetime',
    price: text(env.VITE_PRICE_LIFETIME) || '$79',
    period: 'once',
    checkout: text(env.VITE_CHECKOUT_LIFETIME),
    badge: 'Pay once',
  };
  const save = yearlySavings(monthly.price, yearly.price);
  if (save >= 5) yearly.badge = `Save ${save}%`;

  const all = [monthly, yearly, lifetime];
  const buyable = all.filter((p) => p.checkout);
  return buyable.length ? buyable : all;
}

export const PLANS = plansFrom(import.meta.env);

/** True once a checkout link is configured. Until then the site says Pro is coming soon. */
export const CAN_BUY = PLANS.some((p) => p.checkout);

export const DEFAULT_PLAN: PlanId = PLANS.some((p) => p.id === 'yearly') ? 'yearly' : PLANS[0].id;

export const planById = (id: PlanId | undefined) => PLANS.find((p) => p.id === id) ?? PLANS.find((p) => p.id === DEFAULT_PLAN)!;
