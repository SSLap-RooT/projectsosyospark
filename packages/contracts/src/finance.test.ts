import { describe, expect, it } from 'vitest';
import {
  createPaymentIntentSchema,
  iyzicoBuyerSupplementSchema,
  normalizeIyzicoGsmNumber,
} from './finance.js';

const iyzicoBuyer = {
  identityNumber: '11111111110',
  gsmNumber: '+905551112233',
  registrationAddress: 'Muratpaşa Antalya',
};

describe('finance payment contracts', () => {
  it('accepts a positive minor-unit iyzico wallet top-up with required buyer data', () => {
    expect(
      createPaymentIntentSchema.parse({
        provider: 'iyzico',
        purpose: 'wallet_topup',
        amountKurus: '75000',
        idempotencyKey: 'iyzico-intent-1',
        iyzicoBuyer,
      }),
    ).toEqual(expect.objectContaining({ provider: 'iyzico', amountKurus: '75000' }));
  });

  it.each(['0', '-1', '1.25', 'NaN'])('rejects invalid minor-unit amount %s', (amountKurus) => {
    expect(
      createPaymentIntentSchema.safeParse({
        provider: 'iyzico',
        purpose: 'wallet_topup',
        amountKurus,
        idempotencyKey: 'iyzico-intent-2',
        iyzicoBuyer,
      }).success,
    ).toBe(false);
  });

  it('requires real iyzico buyer supplements and keeps iyzico wallet-only', () => {
    expect(
      createPaymentIntentSchema.safeParse({
        provider: 'iyzico',
        purpose: 'wallet_topup',
        amountKurus: '100',
        idempotencyKey: 'iyzico-intent-3',
      }).success,
    ).toBe(false);
    expect(
      createPaymentIntentSchema.safeParse({
        provider: 'iyzico',
        purpose: 'auction_obligation',
        amountKurus: '100',
        idempotencyKey: 'iyzico-intent-4',
        iyzicoBuyer,
      }).success,
    ).toBe(false);
  });

  it.each([
    ['0555 111 22 33', '+905551112233'],
    ['555-111-22-33', '+905551112233'],
    ['905551112233', '+905551112233'],
    ['+90 (555) 111 22 33', '+905551112233'],
  ])('normalizes Turkish mobile number %s', (input, expected) => {
    expect(normalizeIyzicoGsmNumber(input)).toBe(expected);
    expect(iyzicoBuyerSupplementSchema.parse({ ...iyzicoBuyer, gsmNumber: input }).gsmNumber).toBe(
      expected,
    );
  });

  it.each(['+445551112233', '0555111223', 'not-a-phone'])(
    'rejects invalid Turkish mobile number %s',
    (gsmNumber) => {
      expect(iyzicoBuyerSupplementSchema.safeParse({ ...iyzicoBuyer, gsmNumber }).success).toBe(
        false,
      );
    },
  );
});
