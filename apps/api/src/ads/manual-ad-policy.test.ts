import { describe, expect, it } from 'vitest';
import { rejectAutomaticAdPurchase } from './manual-ad-policy.js';

describe('manual advertising policy', () => {
  it('rejects new ad purchases without affecting other purchases', () => {
    expect(() => rejectAutomaticAdPurchase('ad_purchase')).toThrow();
    expect(() => rejectAutomaticAdPurchase('premium_purchase')).not.toThrow();
    expect(() => rejectAutomaticAdPurchase('participation_purchase')).not.toThrow();
  });
});
