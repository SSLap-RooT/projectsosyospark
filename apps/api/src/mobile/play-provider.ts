import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const PACKAGE = 'com.sosyospark.app';
const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}`;
const moneySchema = z.object({
  currencyCode: z.literal('TRY'),
  units: z
    .string()
    .regex(/^\d{1,16}$/)
    .default('0'),
  nanos: z.number().int().min(0).max(999999999).default(0),
});
export const playPurchaseSchema = z.object({
  orderId: z.string().min(1).max(160),
  obfuscatedExternalAccountId: z.string().regex(/^[a-f0-9]{64}$/),
  obfuscatedExternalProfileId: z.string().uuid(),
  regionCode: z.literal('TR'),
  purchaseCompletionTime: z.string().datetime({ offset: true }),
  purchaseStateContext: z.object({ purchaseState: z.enum(['PURCHASED', 'PENDING', 'CANCELLED']) }),
  testPurchaseContext: z.object({ fopType: z.literal('TEST') }).optional(),
  productLineItem: z
    .array(
      z.object({
        productId: z.string(),
        productOfferDetails: z.object({
          purchaseOptionId: z.literal('buy'),
          offerId: z.string().optional(),
          quantity: z.literal(1),
          refundableQuantity: z.number().int().min(0).max(1),
          consumptionState: z.enum([
            'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
            'CONSUMPTION_STATE_CONSUMED',
          ]),
          rentOfferDetails: z.unknown().optional(),
          preorderOfferDetails: z.unknown().optional(),
        }),
      }),
    )
    .length(1),
});
export type PlayPurchase = z.infer<typeof playPurchaseSchema>;
export class PlayProviderError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'PlayProviderError';
  }
}
export function moneyKurus(value: unknown): string {
  const parsed = moneySchema.safeParse(value);
  if (!parsed.success) throw new PlayProviderError('STORE_ORDER_CURRENCY_INVALID');
  const nano = BigInt(parsed.data.nanos);
  if (nano % 10_000_000n !== 0n) throw new PlayProviderError('STORE_ORDER_PRECISION_INVALID');
  const amount = BigInt(parsed.data.units) * 100n + nano / 10_000_000n;
  if (amount <= 0n || amount > 9_223_372_036_854_775_807n)
    throw new PlayProviderError('STORE_ORDER_AMOUNT_INVALID');
  return amount.toString();
}
export class PlayProvider {
  private token: { value: string; until: number } | null = null;
  private tokenRequest: Promise<string> | null = null;
  constructor(
    private readonly credentialFile: string,
    private readonly transport: typeof fetch = fetch,
    private readonly loadFile: (path: string) => Promise<string> = (path) => readFile(path, 'utf8'),
  ) {}

  async purchase(purchaseToken: string): Promise<PlayPurchase> {
    const body = await this.request(
      `/purchases/productsv2/tokens/${encodeURIComponent(purchaseToken)}`,
    );
    const state = z
      .object({ purchaseStateContext: z.object({ purchaseState: z.string() }) })
      .safeParse(body);
    if (state.success && state.data.purchaseStateContext.purchaseState === 'PENDING')
      throw new PlayProviderError('STORE_PURCHASE_PENDING');
    if (state.success && state.data.purchaseStateContext.purchaseState === 'CANCELLED')
      throw new PlayProviderError('STORE_PURCHASE_CANCELLED');
    const parsed = playPurchaseSchema.safeParse(body);
    if (!parsed.success) throw new PlayProviderError('STORE_RECEIPT_INVALID');
    const offer = parsed.data.productLineItem[0]!.productOfferDetails;
    if (offer.offerId || offer.rentOfferDetails || offer.preorderOfferDetails)
      throw new PlayProviderError('STORE_OFFER_NOT_SUPPORTED');
    return parsed.data;
  }
  async amount(purchaseToken: string, receipt: PlayPurchase): Promise<string> {
    if (receipt.testPurchaseContext) return '0';
    const schema = z.object({
      orderId: z.string(),
      purchaseToken: z.string(),
      state: z.literal('PROCESSED'),
      total: moneySchema,
      lineItems: z
        .array(
          z.object({
            productId: z.string(),
            oneTimePurchaseDetails: z
              .object({ quantity: z.number().int().optional() })
              .passthrough(),
          }),
        )
        .length(1),
    });
    const parsed = schema.safeParse(
      await this.request(`/orders/${encodeURIComponent(receipt.orderId)}`),
    );
    if (
      !parsed.success ||
      parsed.data.orderId !== receipt.orderId ||
      parsed.data.purchaseToken !== purchaseToken ||
      parsed.data.lineItems[0]!.productId !== receipt.productLineItem[0]!.productId ||
      (parsed.data.lineItems[0]!.oneTimePurchaseDetails.quantity !== undefined &&
        parsed.data.lineItems[0]!.oneTimePurchaseDetails.quantity !== 1)
    )
      throw new PlayProviderError('STORE_ORDER_INVALID');
    return moneyKurus(parsed.data.total);
  }
  async consume(productId: string, purchaseToken: string) {
    await this.request(
      `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:consume`,
      'POST',
    );
  }
  async refundState(orderId: string) {
    const parsed = z
      .object({ orderId: z.string(), state: z.string() })
      .safeParse(await this.request(`/orders/${encodeURIComponent(orderId)}`));
    if (!parsed.success || parsed.data.orderId !== orderId)
      throw new PlayProviderError('STORE_ORDER_INVALID');
    return parsed.data.state;
  }
  async voided(startTime: number, endTime: number, token?: string) {
    const params = new URLSearchParams({
      startTime: String(startTime),
      endTime: String(endTime),
      type: '0',
      maxResults: '1000',
    });
    if (token) params.set('token', token);
    const schema = z.object({
      tokenPagination: z.object({ nextPageToken: z.string().nullish() }).optional(),
      voidedPurchases: z
        .array(
          z.object({
            purchaseToken: z.string().min(10).max(4096),
            orderId: z.string(),
            voidedTimeMillis: z.string().regex(/^\d+$/),
          }),
        )
        .default([]),
    });
    const parsed = schema.safeParse(await this.request(`/purchases/voidedpurchases?${params}`));
    if (!parsed.success) throw new PlayProviderError('STORE_GOOGLE_RESPONSE_INVALID');
    return parsed.data;
  }
  private async request(path: string, method = 'GET'): Promise<unknown> {
    const token = await this.accessToken();
    let response: Response;
    try {
      response = await this.transport(base + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new PlayProviderError('STORE_GOOGLE_UNAVAILABLE');
    }
    if (!response.ok) {
      if (response.status === 401) this.token = null;
      await response.body?.cancel().catch(() => {});
      throw new PlayProviderError(
        response.status === 404 ? 'STORE_PURCHASE_NOT_FOUND' : 'STORE_GOOGLE_UNAVAILABLE',
      );
    }
    if (method === 'POST' || response.status === 204) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    try {
      return await response.json();
    } catch {
      throw new PlayProviderError('STORE_GOOGLE_RESPONSE_INVALID');
    }
  }
  private async accessToken(): Promise<string> {
    if (this.token && this.token.until > Date.now()) return this.token.value;
    if (this.tokenRequest) return this.tokenRequest;
    this.tokenRequest = this.authenticate();
    try {
      return await this.tokenRequest;
    } finally {
      this.tokenRequest = null;
    }
  }
  private async authenticate(): Promise<string> {
    try {
      const credentials = z
        .object({
          type: z.literal('service_account'),
          client_email: z.string().email(),
          private_key: z.string().startsWith('-----BEGIN PRIVATE KEY-----'),
        })
        .parse(JSON.parse(await this.loadFile(this.credentialFile)));
      const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url'),
        now = Math.floor(Date.now() / 1000);
      const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: credentials.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
      const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(credentials.private_key).toString('base64url')}`;
      const response = await this.transport('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) throw new Error('Authentication failed');
      const value = z
        .object({ access_token: z.string().min(1), expires_in: z.number().int().positive() })
        .parse(await response.json());
      this.token = {
        value: value.access_token,
        until: Date.now() + Math.min(value.expires_in - 60, 3300) * 1000,
      };
      return value.access_token;
    } catch {
      throw new PlayProviderError('STORE_GOOGLE_AUTHENTICATION_FAILED');
    }
  }
}
