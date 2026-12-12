import { expect, it } from 'vitest';
import {
  prepareMobileStorePurchaseSchema,
  verifyMobileStorePurchaseSchema,
} from './mobile-store.js';
it('binds business rights to a profile while member Premium cannot be redirected to another account', () => {
  expect(prepareMobileStorePurchaseSchema.safeParse({ product: 'premium_monthly' }).success).toBe(
    true,
  );
  expect(
    prepareMobileStorePurchaseSchema.safeParse({
      product: 'premium_monthly',
      organizationProfilePublicId: '11111111-1111-4111-8111-111111111111',
    }).success,
  ).toBe(false);
  expect(prepareMobileStorePurchaseSchema.safeParse({ product: 'participation_3' }).success).toBe(
    false,
  );
  expect(
    verifyMobileStorePurchaseSchema.safeParse({
      productId: 'sosyospark_premium_monthly',
      purchaseToken: 'test-token-123456',
      priceKurus: '1',
      verified: true,
    }).success,
  ).toBe(false);
});
