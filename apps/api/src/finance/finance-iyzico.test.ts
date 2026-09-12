import { describe, expect, it, vi } from 'vitest';
import { FinanceService } from './finance.service.js';
import { IyzicoProviderError, type IyzicoVerifiedPayment } from './iyzico-provider.js';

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

function initializationFixture(
  initialize: () => Promise<{ token: string; paymentPageUrl: string }> = async () => ({
    token: TOKEN,
    paymentPageUrl: 'https://sandbox-cpp.iyzipay.com/pay/token',
  }),
) {
  const databaseValues: unknown[] = [];
  const query = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const statement = strings.join(' ').replace(/\s+/g, ' ').trim();
    databaseValues.push(...values);
    if (statement.startsWith('insert into payment_provider_configs')) return [];
    if (statement.includes('select enabled, environment, encrypted_credentials')) {
      return [{ enabled: true, environment: 'test', encrypted_credentials: '' }];
    }
    if (statement.includes('select u.email, up.first_name')) {
      return [
        {
          email: 'owner@example.com',
          first_name: 'Ada',
          last_name: 'Lovelace',
          created_at: '2026-01-01T00:00:00.000Z',
          last_login_at: null,
          city: 'Antalya',
        },
      ];
    }
    if (statement.startsWith('select public_id, provider_reference, redirect_url')) return [];
    if (statement.startsWith('insert into payment_intents')) {
      return [
        {
          public_id: INTENT_ID,
          provider_reference: null,
          redirect_url: null,
          amount_kurus: '1500',
          status: 'created',
          created_at: '2026-01-01T00:00:00.000Z',
          is_new: true,
        },
      ];
    }
    if (statement.startsWith('update payment_intents')) {
      return [
        {
          public_id: INTENT_ID,
          provider_reference: TOKEN,
          redirect_url: 'https://sandbox-cpp.iyzipay.com/pay/token',
          amount_kurus: '1500',
          status: 'pending',
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ];
    }
    throw new Error(`Unexpected SQL in initialization test: ${statement}`);
  };
  const sql = Object.assign(query, {
    begin: async <T>(callback: (transaction: typeof query) => Promise<T>) => callback(query),
  });
  const iyzico = { initialize: vi.fn(initialize) };
  const service = new FinanceService(
    { sql } as never,
    {
      APP_ORIGIN: 'https://sosyospark.example',
      FINANCE_ENCRYPTION_KEY: 'test-finance-encryption-key-32-chars',
    } as never,
    {} as never,
    iyzico as never,
  );
  return { service, iyzico, databaseValues };
}

const buyerSupplement = {
  identityNumber: '11111111110',
  gsmNumber: '+905551112233',
  registrationAddress: 'Muratpaşa Antalya',
};

const createIntentInput = {
  provider: 'iyzico' as const,
  purpose: 'wallet_topup' as const,
  amountKurus: '1500',
  idempotencyKey: 'new-iyzico-request-key',
  iyzicoBuyer: buyerSupplement,
};

describe('iyzico wallet settlement orchestration', () => {
  it('reuses an initialized intent for duplicate requests and rejects amount manipulation', async () => {
    const query = async (strings: TemplateStringsArray) => {
      const statement = strings.join(' ').replace(/\s+/g, ' ').trim();
      if (statement.startsWith('insert into payment_provider_configs')) return [];
      if (statement.includes('select enabled, environment, encrypted_credentials')) {
        return [{ enabled: true, environment: 'test', encrypted_credentials: '' }];
      }
      if (statement.includes('select u.email, up.first_name')) {
        return [
          {
            email: 'owner@example.com',
            first_name: 'Ada',
            last_name: 'Lovelace',
            created_at: '2026-01-01T00:00:00.000Z',
            last_login_at: null,
            city: 'Antalya',
          },
        ];
      }
      if (statement.includes('select public_id, provider_reference, redirect_url')) {
        return [
          {
            public_id: INTENT_ID,
            provider_reference: TOKEN,
            redirect_url: 'https://sandbox-cpp.iyzipay.com/pay/token',
            amount_kurus: '1500',
            status: 'pending',
            created_at: '2026-01-01T00:00:00.000Z',
            is_new: false,
          },
        ];
      }
      throw new Error(`Unexpected SQL in duplicate request test: ${statement}`);
    };
    const sql = Object.assign(query, {
      begin: async <T>(callback: (transaction: typeof query) => Promise<T>) => callback(query),
    });
    const iyzico = {
      initialize: vi.fn(),
    };
    const service = new FinanceService(
      { sql } as never,
      {
        APP_ORIGIN: 'https://sosyospark.example',
        FINANCE_ENCRYPTION_KEY: 'test-finance-encryption-key-32-chars',
      } as never,
      {} as never,
      iyzico as never,
    );
    const request = {
      provider: 'iyzico' as const,
      purpose: 'wallet_topup' as const,
      amountKurus: '1500',
      idempotencyKey: 'duplicate-request-key',
      iyzicoBuyer: buyerSupplement,
    };
    await expect(service.createPaymentIntent(OWNER_ID, request, '203.0.113.10')).resolves.toEqual(
      expect.objectContaining({
        publicId: INTENT_ID,
        providerReference: TOKEN,
        redirectUrl: 'https://sandbox-cpp.iyzipay.com/pay/token',
        amountKurus: '1500',
      }),
    );
    expect(iyzico.initialize).not.toHaveBeenCalled();
    await expect(
      service.createPaymentIntent(OWNER_ID, { ...request, amountKurus: '1501' }, '203.0.113.10'),
    ).rejects.toThrow('Idempotency key reused with different amount');
  });

  it('credits the intent owner once across callback, webhook and retries', async () => {
    const test = fixture();
    await expect(test.service.handleIyzicoCallback(TOKEN)).resolves.toEqual({
      publicId: INTENT_ID,
      status: 'succeeded',
    });
    await expect(test.service.handleIyzicoCallback(TOKEN)).resolves.toEqual({
      publicId: INTENT_ID,
      status: 'duplicate',
    });
    const body = { token: TOKEN, paymentConversationId: INTENT_ID };
    await expect(
      test.service.handleIyzicoWebhook(body, 'valid-signature'),
    ).resolves.toBeUndefined();
    await expect(
      test.service.handleIyzicoWebhook(body, 'valid-signature'),
    ).resolves.toBeUndefined();
    expect(test.getLedgerCredits()).toBe(1);
    expect(test.ledger.ensureUserWalletAccount).toHaveBeenCalledWith(expect.anything(), OWNER_ID);
  });

  it('does not credit failed, amount-mismatched or currency-mismatched results', async () => {
    const failed = fixture(verified({ status: 'failed', paymentId: '', amountKurus: '0' }));
    await expect(failed.service.handleIyzicoCallback(TOKEN)).resolves.toEqual({
      publicId: INTENT_ID,
      status: 'failed',
    });
    expect(failed.getIntentStatus()).toBe('failed');
    expect(failed.getLedgerCredits()).toBe(0);

    const amountMismatch = fixture(verified({ amountKurus: '1' }));
    await expect(amountMismatch.service.handleIyzicoCallback(TOKEN)).rejects.toThrow(
      'Payment amount mismatch',
    );
    expect(amountMismatch.getLedgerCredits()).toBe(0);

    const currencyMismatch = fixture(
      verified({ currency: 'USD' as IyzicoVerifiedPayment['currency'] }),
    );
    await expect(currencyMismatch.service.handleIyzicoCallback(TOKEN)).rejects.toThrow(
      'Payment currency mismatch',
    );
    expect(currencyMismatch.getLedgerCredits()).toBe(0);
  });

  it('rejects an invalid webhook signature before retrieval or wallet mutation', async () => {
    const test = fixture();
    await expect(
      test.service.handleIyzicoWebhook({ token: TOKEN }, 'invalid-signature'),
    ).rejects.toThrow();
    expect(test.iyzico.retrieve).not.toHaveBeenCalled();
    expect(test.getLedgerCredits()).toBe(0);
  });

  it('passes buyer data only to iyzico initialize and never to persistence queries', async () => {
    const test = initializationFixture();
    await expect(
      test.service.createPaymentIntent(OWNER_ID, createIntentInput, '::ffff:203.0.113.10'),
    ).resolves.toEqual(
      expect.objectContaining({ publicId: INTENT_ID, status: 'pending', amountKurus: '1500' }),
    );
    expect(test.iyzico.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        amountKurus: '1500',
        buyer: expect.objectContaining({ ...buyerSupplement, ip: '203.0.113.10' }),
      }),
    );
    expect(test.databaseValues).not.toContain(buyerSupplement.identityNumber);
    expect(test.databaseValues).not.toContain(buyerSupplement.gsmNumber);
    expect(test.databaseValues).not.toContain(buyerSupplement.registrationAddress);
    expect(test.databaseValues).not.toContain('203.0.113.10');
  });

  it('maps missing iyzico credentials to a controlled unavailable response', async () => {
    const test = initializationFixture(async () => {
      throw new IyzicoProviderError('IYZICO_CONFIG_MISSING');
    });
    await expect(
      test.service.createPaymentIntent(OWNER_ID, createIntentInput, '203.0.113.10'),
    ).rejects.toMatchObject({
      status: 503,
      response: {
        code: 'IYZICO_CONFIG_MISSING',
        message: 'iyzico payment service is not configured or available',
      },
    });
  });

  it('rejects iyzico initialization when a trusted request IP is unavailable', async () => {
    const test = initializationFixture();
    await expect(
      test.service.createPaymentIntent(OWNER_ID, createIntentInput),
    ).rejects.toMatchObject({
      status: 400,
      response: { code: 'IYZICO_BUYER_IP_MISSING' },
    });
    expect(test.iyzico.initialize).not.toHaveBeenCalled();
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
      `https://sosyospark.example/cuzdan/bakiye-yukle?paymentIntent=${INTENT_ID}`,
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
