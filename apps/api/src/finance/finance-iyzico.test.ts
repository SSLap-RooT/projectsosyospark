import { describe, expect, it, vi } from 'vitest';
import { FinanceService } from './finance.service.js';
import { type IyzicoVerifiedPayment } from './iyzico-provider.js';

const INTENT_ID = 'f00ce8b0-b9f7-4e4f-96f6-a18b2da57ddb';
const OWNER_ID = '76a6d95d-b54c-47bf-9f4c-e5425bfce3da';
const TOKEN = 'iyzico-checkout-token';

function verified(overrides: Partial<IyzicoVerifiedPayment> = {}): IyzicoVerifiedPayment {
  return {
    providerEventId: 'iyzico-payment:payment-1',
    providerReference: TOKEN,
    paymentId: 'payment-1',
    status: 'succeeded',
    amountKurus: '1500',
    currency: 'TRY',
    conversationId: INTENT_ID,
    basketId: `wallet-topup:${INTENT_ID}`,
    ...overrides,
  };
}

function fixture(result: IyzicoVerifiedPayment = verified()) {
  let intentStatus = 'pending';
  let ledgerCredits = 0;
  const webhookEvents = new Set<string>();
  const sql = Object.assign(
    async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const statement = strings.join(' ').replace(/\s+/g, ' ').trim();
      if (statement.startsWith('insert into payment_provider_configs')) return [];
      if (statement.includes('select enabled, environment, encrypted_credentials')) {
        return [{ enabled: true, environment: 'test', encrypted_credentials: '' }];
      }
      if (statement.includes('select public_id') && statement.includes('from payment_intents')) {
        return [{ public_id: INTENT_ID }];
      }
      if (statement.includes('select id, public_id, user_id')) {
        return [
          {
            id: 'intent-db-id',
            public_id: INTENT_ID,
            user_id: OWNER_ID,
            amount_kurus: '1500',
            currency: 'TRY',
            status: intentStatus,
            purpose: 'wallet_topup',
          },
        ];
      }
      if (
        statement.startsWith('update payment_intents') &&
        statement.includes("status = 'succeeded'")
      ) {
        intentStatus = 'succeeded';
        return [];
      }
      if (
        statement.startsWith('update payment_intents') &&
        statement.includes("status = 'failed'")
      ) {
        intentStatus = 'failed';
        return [];
      }
      if (statement.startsWith('insert into payment_webhook_events')) {
        const eventId = String(values[0]);
        if (webhookEvents.has(eventId)) return [];
        webhookEvents.add(eventId);
        return [{ id: `event-${webhookEvents.size}` }];
      }
      if (statement.startsWith('update payment_webhook_events')) return [];
      throw new Error(`Unexpected SQL in test: ${statement}`);
    },
    {
      begin: async <T>(callback: (query: typeof sql) => Promise<T>) => callback(sql),
    },
  );
  const database = { sql };
  const ledger = {
    ensurePlatformAccount: vi.fn(async () => 'cash-account'),
    ensureUserWalletAccount: vi.fn(async (_sql: unknown, userId: string) => {
      expect(userId).toBe(OWNER_ID);
      return 'wallet-account';
    }),
    postInTransaction: vi.fn(async () => {
      ledgerCredits += 1;
      return { id: 'ledger-id', publicId: 'ledger-public-id' };
    }),
  };
  const iyzico = {
    retrieve: vi.fn(async () => result),
    verifyWebhookSignatureV3: vi.fn((_body: Record<string, unknown>, signature?: string) => {
      if (signature !== 'valid-signature') throw new Error('INVALID_WEBHOOK_SIGNATURE');
    }),
    webhookReference: vi.fn(() => ({
      eventId: 'iyzico-event-1',
      token: TOKEN,
      conversationId: INTENT_ID,
    })),
  };
  const service = new FinanceService(
    database as never,
    {
      APP_ORIGIN: 'https://sosyospark.example',
      FINANCE_ENCRYPTION_KEY: 'test-finance-encryption-key-32-chars',
    } as never,
    ledger as never,
    iyzico as never,
  );
  return {
    service,
    ledger,
    iyzico,
    getIntentStatus: () => intentStatus,
    getLedgerCredits: () => ledgerCredits,
  };
}

describe('Retired wallet payment entry points', () => {
  it('rejects wallet top-ups before provider calls or persistence', async () => {
    const sql = vi.fn();
    const initialize = vi.fn();
    const service = new FinanceService(
      { sql } as never,
      {} as never,
      {} as never,
      { initialize } as never,
    );
    await expect(
      service.createPaymentIntent(OWNER_ID, {
        provider: 'iyzico',
        purpose: 'wallet_topup',
        amountKurus: '10000',
        idempotencyKey: 'retired-request',
      }),
    ).rejects.toMatchObject({ status: 410 });
    expect(sql).not.toHaveBeenCalled();
    expect(initialize).not.toHaveBeenCalled();
  });
  it('rejects new wallet bank-transfer requests without touching persistence', async () => {
    const sql = vi.fn();
    const service = new FinanceService({ sql } as never, {} as never, {} as never, {} as never);
    await expect(
      service.createBankTransferRequest(OWNER_ID, { amountKurus: '1500' }),
    ).rejects.toMatchObject({
      status: 400,
      response: { code: 'WALLET_BANK_TRANSFER_DISABLED' },
    });
    expect(sql).not.toHaveBeenCalled();
  });

  it('builds a same-origin callback return URL with only the owned intent identifier', () => {
    const test = fixture();
    expect(test.service.iyzicoReturnUrl(INTENT_ID)).toBe(
      `https://sosyospark.example/satin-al/sonuc?paymentIntent=${INTENT_ID}`,
    );
  });

  it('exposes callback status only through an owner-scoped wallet result query', async () => {
    const sql = async (_strings: TemplateStringsArray, ...values: unknown[]) =>
      values[1] === OWNER_ID
        ? [
            {
              public_id: INTENT_ID,
              amount_kurus: '1500',
              currency: 'TRY',
              status: 'succeeded',
            },
          ]
        : [];
    const service = new FinanceService({ sql } as never, {} as never, {} as never, {} as never);

    await expect(service.walletPaymentResult(OWNER_ID, INTENT_ID)).resolves.toEqual({
      publicId: INTENT_ID,
      amountKurus: '1500',
      currency: 'TRY',
      status: 'succeeded',
    });
    await expect(service.walletPaymentResult('another-user', INTENT_ID)).rejects.toMatchObject({
      status: 404,
      response: { code: 'PAYMENT_INTENT_NOT_FOUND' },
    });
  });
});
