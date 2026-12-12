import { generateKeyPairSync, randomUUID, verify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { PlayProvider, PlayProviderError, moneyKurus } from './play-provider.js';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const credentials = JSON.stringify({
  type: 'service_account',
  client_email: 'play@example.iam.gserviceaccount.com',
  private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
});
const productId = 'sosyospark_premium_monthly',
  purchaseToken = 'opaque_purchase_token';
const receipt = {
  orderId: 'GPA.fixture',
  obfuscatedExternalAccountId: 'a'.repeat(64),
  obfuscatedExternalProfileId: randomUUID(),
  regionCode: 'TR',
  purchaseCompletionTime: new Date().toISOString(),
  purchaseStateContext: { purchaseState: 'PURCHASED' },
  productLineItem: [
    {
      productId,
      productOfferDetails: {
        purchaseOptionId: 'buy',
        quantity: 1,
        refundableQuantity: 1,
        consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
      },
    },
  ],
};
describe('Google Play verification transport', () => {
  it('uses the publisher-only scope, a fixed app, verified order money and server-side consumption', async () => {
    const transport = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      if (target === 'https://oauth2.googleapis.com/token') {
        const assertion = new URLSearchParams(String(init?.body)).get('assertion')!;
        const [header, body, signature] = assertion.split('.');
        expect(
          verify(
            'RSA-SHA256',
            Buffer.from(`${header}.${body}`),
            keys.publicKey,
            Buffer.from(signature!, 'base64url'),
          ),
        ).toBe(true);
        const claims = JSON.parse(Buffer.from(body!, 'base64url').toString());
        expect(claims.scope).toBe('https://www.googleapis.com/auth/androidpublisher');
        expect(claims.aud).toBe('https://oauth2.googleapis.com/token');
        return Response.json({ access_token: 'test-access', expires_in: 3600 });
      }
      expect(
        target.startsWith(
          'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.sosyospark.app/',
        ),
      ).toBe(true);
      expect(init?.redirect).toBe('error');
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-access');
      if (target.includes('/orders/'))
        return Response.json({
          orderId: receipt.orderId,
          purchaseToken,
          state: 'PROCESSED',
          total: { currencyCode: 'TRY', units: '99', nanos: 900000000 },
          lineItems: [{ productId, oneTimePurchaseDetails: { quantity: 1 } }],
        });
      if (target.endsWith(':consume')) {
        expect(init?.method).toBe('POST');
        return new Response(null, { status: 204 });
      }
      return Response.json(receipt);
    });
    const provider = new PlayProvider('/private/play.json', transport, async () => credentials);
    const [first] = await Promise.all([
      provider.purchase(purchaseToken),
      provider.purchase(purchaseToken),
    ]);
    expect(await provider.amount(purchaseToken, first!)).toBe('9990');
    await provider.consume(productId, purchaseToken);
    expect(transport.mock.calls.filter(([url]) => String(url).includes('oauth2'))).toHaveLength(1);
  });
  it.each([
    { ...receipt, regionCode: 'US' },
    { ...receipt, productLineItem: [] },
    {
      ...receipt,
      productLineItem: [
        {
          ...receipt.productLineItem[0],
          productOfferDetails: { ...receipt.productLineItem[0]!.productOfferDetails, quantity: 2 },
        },
      ],
    },
    {
      ...receipt,
      productLineItem: [
        {
          ...receipt.productLineItem[0],
          productOfferDetails: {
            ...receipt.productLineItem[0]!.productOfferDetails,
            rentOfferDetails: {},
          },
        },
      ],
    },
  ])(
    'rejects unsupported product/region/quantity instead of guessing an entitlement',
    async (value) => {
      const transport = vi.fn(async (url: string | URL | Request) =>
        String(url).includes('oauth2')
          ? Response.json({ access_token: 'test-access', expires_in: 3600 })
          : Response.json(value),
      );
      await expect(
        new PlayProvider('/private/play.json', transport, async () => credentials).purchase(
          purchaseToken,
        ),
      ).rejects.toBeInstanceOf(PlayProviderError);
    },
  );
  it('recognizes a pending purchase without requiring fields that Google has not assigned yet', async () => {
    const transport = vi.fn(async (url: string | URL | Request) =>
      String(url).includes('oauth2')
        ? Response.json({ access_token: 'test-access', expires_in: 3600 })
        : Response.json({ purchaseStateContext: { purchaseState: 'PENDING' } }),
    );
    await expect(
      new PlayProvider('/private/play.json', transport, async () => credentials).purchase(
        purchaseToken,
      ),
    ).rejects.toMatchObject({ code: 'STORE_PURCHASE_PENDING' });
  });
  it('never exposes a remote private error, credentials or token in its exception', async () => {
    const transport = vi.fn(async (url: string | URL | Request) =>
      String(url).includes('oauth2')
        ? Response.json({ access_token: 'test-access', expires_in: 3600 })
        : Response.json({ private: purchaseToken }, { status: 403 }),
    );
    try {
      await new PlayProvider('/private/play.json', transport, async () => credentials).purchase(
        purchaseToken,
      );
      expect.fail('must reject');
    } catch (error) {
      expect(String(error)).not.toContain(purchaseToken);
      expect(error).toMatchObject({ code: 'STORE_GOOGLE_UNAVAILABLE' });
    }
  });
});
describe('store amounts', () => {
  it('keeps large monetary amounts exact, and rejects sub-kuruş, negative or foreign-currency amounts', () => {
    expect(moneyKurus({ currencyCode: 'TRY', units: '9007199254740991', nanos: 990000000 })).toBe(
      '900719925474099199',
    );
    for (const value of [
      { currencyCode: 'USD', units: '99' },
      { currencyCode: 'TRY', units: '-1' },
      { currencyCode: 'TRY', nanos: 1 },
      { currencyCode: 'TRY', units: '0' },
    ])
      expect(() => moneyKurus(value)).toThrow();
  });
});
