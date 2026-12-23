import { describe, expect, it } from 'vitest';
import { plansFrom, yearlySavings } from './config';

describe('pricing', () => {
  it('works out the yearly discount', () => {
    expect(yearlySavings('$9', '$49')).toBe(55);
    expect(yearlySavings('€10', '€100')).toBe(17);
    expect(yearlySavings('12,50 €', '99 €')).toBe(34);
    expect(yearlySavings('free', '$49')).toBe(0);
    expect(yearlySavings('$5', '$90')).toBe(0); // dearer than monthly: no badge
  });

  it('shows all plans as coming soon until checkout is set up', () => {
    const plans = plansFrom({});
    expect(plans.map((p) => p.id)).toEqual(['monthly', 'yearly', 'lifetime']);
    expect(plans.every((p) => p.checkout === '')).toBe(true);
    expect(plans.map((p) => p.price)).toEqual(['$9', '$49', '$79']);
    expect(plans[1].badge).toBe('Save 55%');
  });

  it('lists only plans that can be bought', () => {
    const plans = plansFrom({ VITE_CHECKOUT_YEARLY: ' https://store.example/yearly ', VITE_CHECKOUT_LIFETIME: 'https://store.example/life' });
    expect(plans.map((p) => p.id)).toEqual(['yearly', 'lifetime']);
    expect(plans[0].checkout).toBe('https://store.example/yearly');
  });

  it('accepts the old single checkout setting as the monthly plan', () => {
    const plans = plansFrom({ VITE_PRO_CHECKOUT_URL: 'https://store.example/pro' });
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ id: 'monthly', checkout: 'https://store.example/pro' });
  });

  it('uses custom prices and recomputes the discount', () => {
    const plans = plansFrom({ VITE_PRICE_MONTHLY: '$12', VITE_PRICE_YEARLY: '$96', VITE_DEV: true });
    expect(plans[0].price).toBe('$12');
    expect(plans[1].badge).toBe('Save 33%');
  });
});
