import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PaytrAdapter, ShopierAdapter } from './payment-providers.js';

describe('payment provider adapters', () => {
  it('verifies PayTR callback hash and normalizes successful TRY payment', () => {
    const adapter = new PaytrAdapter();
    const merchantKey = 'secret-key';
    const merchantSalt = 'salt';
    const merchantOid = 'intent-public-id';
    const status = 'success';
    const totalAmount = '12345';
    const hash = createHmac('sha256', merchantKey)
      .update(`${merchantOid}${merchantSalt}${status}${totalAmount}`)
      .digest('base64');

    expect(
      adapter.parseAndVerifyWebhook({
        credentials: { merchantKey, merchantSalt },
        body: {
          merchant_oid: merchantOid,
          status,
          total_amount: totalAmount,
          currency: 'TL',
          hash,
        },
      }),
    ).toEqual({
      providerEventId: `${merchantOid}:${status}:${totalAmount}`,
      providerReference: merchantOid,
      status: 'succeeded',
      amountKurus: totalAmount,
      currency: 'TRY',
    });
  });

  it('rejects invalid PayTR signatures', () => {
    const adapter = new PaytrAdapter();
    expect(() =>
      adapter.parseAndVerifyWebhook({
        credentials: { merchantKey: 'secret-key', merchantSalt: 'salt' },
        body: {
          merchant_oid: 'intent',
          status: 'success',
          total_amount: '100',
          hash: 'bad',
        },
      }),
    ).toThrow('INVALID_WEBHOOK_SIGNATURE');
  });

  it('keeps Shopier webhook processing closed until official signature rules are configured', () => {
    const adapter = new ShopierAdapter();
    expect(() => adapter.parseAndVerifyWebhook()).toThrow('SHOPIER_WEBHOOK_NOT_CONFIGURED');
  });
});
