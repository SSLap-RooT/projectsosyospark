import { describe, expect, it } from 'vitest';
import { FinanceApiError, isPaymentUnavailableError, tlToKurus } from './finance-api';

describe('wallet payment input helpers', () => {
  it.each([
    ['750', '75000'],
    ['750,00', '75000'],
    ['0,01', '1'],
    ['12.3', '1230'],
  ])('converts manual TL amount %s to integer kurus', (input, expected) => {
    expect(tlToKurus(input)).toBe(expected);
  });

  it.each(['', '0', '-1', '1,234', 'NaN', '1e3'])(
    'rejects invalid manual TL amount %s',
    (input) => {
      const result = tlToKurus(input);
      expect(!result || result === '0').toBe(true);
    },
  );

  it.each(['IYZICO_CONFIG_MISSING', 'IYZICO_UNAVAILABLE', 'PAYMENT_PROVIDER_DISABLED'])(
    'recognizes controlled payment-unavailable code %s',
    (code) => {
      expect(
        isPaymentUnavailableError(new FinanceApiError(code, 'hidden backend detail', 503)),
      ).toBe(true);
    },
  );
});
