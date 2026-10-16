import { describe, expect, it } from 'vitest';
import { updatePremiumSettingsSchema } from './premium.js';

describe('admin interest post limits', () => {
  it('accepts independent standard/premium limits including disabling interest posts', () => {
    expect(
      updatePremiumSettingsSchema.parse({
        standardInterestPostDailyLimit: 3,
        premiumInterestPostDailyLimit: 6,
      }),
    ).toEqual({ standardInterestPostDailyLimit: 3, premiumInterestPostDailyLimit: 6 });
    expect(
      updatePremiumSettingsSchema.safeParse({ standardInterestPostDailyLimit: 0 }).success,
    ).toBe(true);
  });

  it.each([-1, 1.5, 1001, '6', null])('rejects invalid limits: %s', (value) => {
    expect(
      updatePremiumSettingsSchema.safeParse({ standardInterestPostDailyLimit: value }).success,
    ).toBe(false);
    expect(
      updatePremiumSettingsSchema.safeParse({ premiumInterestPostDailyLimit: value }).success,
    ).toBe(false);
  });
});
