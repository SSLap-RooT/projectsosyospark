import { describe, expect, it } from 'vitest';
import {
  AD_PACKAGE_DAYS,
  participationAccountSchema,
  participationPackagePrice,
  participationPackageSchema,
  requiredParticipationCreditsSchema,
} from './participation.js';
import { directPurchaseSchema } from './finance.js';

describe('Participation rights and direct purchase contracts', () => {
  it.each([
    [1, '10000'],
    [3, '30000'],
    [5, '50000'],
    [10, '100000'],
  ])('prices package %s on the server', (quantity, price) => {
    expect(participationPackagePrice(quantity)).toBe(price);
  });
  it.each([0, 2, 4, 6, 11, -1, 1.5, '1', null])('rejects invalid package %s', (value) => {
    expect(participationPackageSchema.safeParse(value).success).toBe(false);
  });
  it('rejects personal ownership and client-controlled prices', () => {
    const base = {
      purpose: 'participation_purchase',
      quantity: 3,
      organizationProfilePublicId: '12345678-1234-4234-8234-123456789012',
      idempotencyKey: 'purchase-test',
      iyzicoBuyer: {
        identityNumber: '11111111111',
        gsmNumber: '+905551112233',
        registrationAddress: 'Test billing address',
      },
    };
    expect(directPurchaseSchema.safeParse(base).success).toBe(true);
    expect(directPurchaseSchema.safeParse({ ...base, amountKurus: '1' }).success).toBe(false);
    expect(
      directPurchaseSchema.safeParse({ ...base, userId: base.organizationProfilePublicId }).success,
    ).toBe(false);
    expect(
      directPurchaseSchema.safeParse({ ...base, organizationProfilePublicId: undefined }).success,
    ).toBe(false);
  });
  it('requires positive integer auction rights and nonnegative account totals', () => {
    for (const value of [0, -1, 1.5])
      expect(requiredParticipationCreditsSchema.safeParse(value).success).toBe(false);
    expect(
      participationAccountSchema.safeParse({
        organizationProfilePublicId: '12345678-1234-4234-8234-123456789012',
        availableCredits: -1,
        reservedCredits: 0,
      }).success,
    ).toBe(false);
    expect(AD_PACKAGE_DAYS).toEqual({ weekly: 7, monthly: 30 });
  });
});
