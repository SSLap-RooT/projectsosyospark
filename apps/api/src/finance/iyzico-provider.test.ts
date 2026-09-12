import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { AppLogger } from '../logging/logger.js';
import { IyzicoProvider } from './iyzico-provider.js';

const SECRET = 'iyzico-test-secret';
const INTENT = '4db33e73-dcd1-42ef-b08e-2fb31fe923b8';
const TOKEN = 'checkout-token';

function responseSignature(values: Array<string | number>): string {
  return createHmac('sha256', SECRET).update(values.join(':')).digest('hex');
}

function providerWithResponse(body: Record<string, unknown>, status = 200, logger?: AppLogger) {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  return {
    fetchMock,
    provider: new IyzicoProvider(
      {
        apiKey: 'iyzico-test-key',
        secretKey: SECRET,
        baseUrl: 'https://sandbox-api.iyzipay.com',
      },
      fetchMock as typeof fetch,
      logger,
    ),
  };
}

function buyer() {
  return {
    id: 'buyer-id',
    name: 'Ada',
    surname: 'Lovelace',
    identityNumber: '11111111110',
    email: 'ada@example.com',
    gsmNumber: '+905551112233',
    registrationDate: '2026-01-01 00:00:00',
    registrationAddress: 'Muratpaşa Antalya',
    city: 'Antalya',
    country: 'Turkey',
    ip: '203.0.113.10',
  };
}

describe('iyzico Checkout Form provider', () => {
  it('initializes a hosted checkout from the immutable minor-unit amount', async () => {
    const { provider, fetchMock } = providerWithResponse({
      status: 'success',
      conversationId: INTENT,
      token: TOKEN,
      paymentPageUrl: 'https://sandbox-cpp.iyzipay.com/pay/token',
      signature: responseSignature([INTENT, TOKEN]),
    });

    await expect(
      provider.initialize({
        intentPublicId: INTENT,
        amountKurus: '1234',
        callbackUrl: 'https://sosyospark.example/api/v1/payments/callbacks/iyzico',
        buyer: buyer(),
        environment: 'test',
      }),
    ).resolves.toEqual({
      token: TOKEN,
      paymentPageUrl: 'https://sandbox-cpp.iyzipay.com/pay/token',
    });
    const calls = fetchMock.mock.calls as unknown as Array<[unknown, RequestInit?]>;
    const request = calls[0]?.[1];
    const sent = JSON.parse(String(request?.body)) as Record<string, unknown>;
    expect(sent).toEqual(
      expect.objectContaining({
        conversationId: INTENT,
        basketId: `wallet-topup:${INTENT}`,
        price: '12.34',
        paidPrice: '12.34',
        currency: 'TRY',
        buyer: expect.objectContaining({ ip: '203.0.113.10' }),
        billingAddress: {
          contactName: 'Ada Lovelace',
          city: 'Antalya',
          country: 'Turkey',
          address: 'Muratpaşa Antalya',
        },
        basketItems: [
          {
            id: INTENT,
            price: '12.34',
            name: 'SosyoSpark Cüzdan Bakiye Yükleme',
            category1: 'Dijital Hizmet',
            itemType: 'VIRTUAL',
          },
        ],
      }),
    );
    expect(sent).not.toHaveProperty('shippingAddress');
    expect(String(new Headers(request?.headers).get('authorization'))).toMatch(/^IYZWSv2 /);
  });

  it('retrieves and verifies a successful TRY payment', async () => {
    const basketId = `wallet-topup:${INTENT}`;
    const { provider } = providerWithResponse({
      status: 'success',
      paymentStatus: 'SUCCESS',
      paymentId: 'payment-123',
      currency: 'TRY',
      basketId,
      conversationId: INTENT,
      paidPrice: 12.34,
      price: '12.340',
      token: TOKEN,
      fraudStatus: 1,
      signature: responseSignature([
        'SUCCESS',
        'payment-123',
        'TRY',
        basketId,
        INTENT,
        '12.34',
        '12.34',
        TOKEN,
      ]),
    });

    await expect(
      provider.retrieve({ token: TOKEN, intentPublicId: INTENT, environment: 'test' }),
    ).resolves.toEqual(
      expect.objectContaining({
        providerReference: TOKEN,
        paymentId: 'payment-123',
        status: 'succeeded',
        amountKurus: '1234',
        currency: 'TRY',
      }),
    );
  });

  it('rejects signed amount and currency mismatches', async () => {
    const basketId = `wallet-topup:${INTENT}`;
    const amountMismatch = providerWithResponse({
      status: 'success',
      paymentStatus: 'SUCCESS',
      paymentId: 'payment-amount',
      currency: 'TRY',
      basketId,
      conversationId: INTENT,
      paidPrice: '12.35',
      price: '12.34',
      token: TOKEN,
      fraudStatus: 1,
      signature: responseSignature([
        'SUCCESS',
        'payment-amount',
        'TRY',
        basketId,
        INTENT,
        '12.35',
        '12.34',
        TOKEN,
      ]),
    }).provider;
    await expect(
      amountMismatch.retrieve({ token: TOKEN, intentPublicId: INTENT, environment: 'test' }),
    ).rejects.toThrow('WEBHOOK_AMOUNT_MISMATCH');

    const currencyMismatch = providerWithResponse({
      status: 'success',
      paymentStatus: 'SUCCESS',
      paymentId: 'payment-currency',
      currency: 'USD',
      basketId,
      conversationId: INTENT,
      paidPrice: '12.34',
      price: '12.34',
      token: TOKEN,
      fraudStatus: 1,
      signature: responseSignature([
        'SUCCESS',
        'payment-currency',
        'USD',
        basketId,
        INTENT,
        '12.34',
        '12.34',
        TOKEN,
      ]),
    }).provider;
    await expect(
      currencyMismatch.retrieve({ token: TOKEN, intentPublicId: INTENT, environment: 'test' }),
    ).rejects.toThrow('WEBHOOK_CURRENCY_MISMATCH');
  });

  it('verifies HPP webhook V3 signatures and rejects invalid signatures', () => {
    const { provider } = providerWithResponse({});
    const body = {
      iyziEventType: 'CHECKOUT_FORM_AUTH',
      iyziPaymentId: 123456,
      token: TOKEN,
      paymentConversationId: INTENT,
      status: 'SUCCESS',
      iyziReferenceCode: 'event-123',
    };
    const signature = createHmac('sha256', SECRET)
      .update(`${SECRET}CHECKOUT_FORM_AUTH123456${TOKEN}${INTENT}SUCCESS`)
      .digest('hex');
    expect(() => provider.verifyWebhookSignatureV3(body, signature)).not.toThrow();
    expect(() => provider.verifyWebhookSignatureV3(body, 'bad-signature')).toThrow(
      'INVALID_WEBHOOK_SIGNATURE',
    );
  });

  it('fails closed when credentials are missing', async () => {
    const provider = new IyzicoProvider({});
    await expect(
      provider.initialize({
        intentPublicId: INTENT,
        amountKurus: '100',
        callbackUrl: 'https://sosyospark.example/callback',
        buyer: buyer(),
        environment: 'test',
      }),
    ).rejects.toThrow('IYZICO_CONFIG_MISSING');
  });

  it('preserves safe iyzico failure diagnostics without exposing request data', async () => {
    const { provider } = providerWithResponse({
      status: 'failure',
      errorCode: 'provider-code',
      errorMessage: 'Provider validation failed',
    });

    await expect(
      provider.initialize({
        intentPublicId: INTENT,
        amountKurus: '1000',
        callbackUrl: 'https://sosyospark.example/api/v1/payments/callbacks/iyzico',
        buyer: buyer(),
        environment: 'test',
      }),
    ).rejects.toMatchObject({
      code: 'IYZICO_INITIALIZE_FAILED',
      providerStatus: 'failure',
      providerErrorCode: 'provider-code',
      providerErrorMessage: 'Provider validation failed',
    });
  });

  it('logs only redacted failure metadata for an iyzico HTTP 400 response', async () => {
    const warn = vi.fn();
    const logger = { warn } as unknown as AppLogger;
    const { provider } = providerWithResponse(
      {
        status: 'failure',
        errorCode: 'provider-code',
        errorMessage: `Validation failed for ada@example.com using ${SECRET}`,
        signature: 'provider-signature',
        token: TOKEN,
        requestBody: buyer(),
      },
      400,
      logger,
    );

    await expect(
      provider.initialize({
        intentPublicId: INTENT,
        amountKurus: '1000',
        callbackUrl: 'https://sosyospark.example/api/v1/payments/callbacks/iyzico',
        buyer: buyer(),
        environment: 'test',
      }),
    ).rejects.toThrow('IYZICO_REQUEST_FAILED');

    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith({
      provider: 'iyzico',
      operation: 'checkout_initialize',
      httpStatus: 400,
      providerStatus: 'failure',
      errorCode: 'provider-code',
      errorMessage: 'Validation failed for [REDACTED] using [REDACTED]',
    });
    const logged = JSON.stringify(warn.mock.calls);
    for (const forbidden of [
      SECRET,
      'iyzico-test-key',
      INTENT,
      TOKEN,
      '11111111110',
      '+905551112233',
      'Muratpaşa Antalya',
      'ada@example.com',
      'Ada',
      'Lovelace',
      '203.0.113.10',
    ]) {
      expect(logged).not.toContain(forbidden);
    }
    expect(logged).not.toContain('requestBody');
    expect(logged).not.toContain('signature');
    expect(logged).not.toContain('authorization');
  });
});
