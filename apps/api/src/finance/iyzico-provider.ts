import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AppLogger } from '../logging/logger.js';

const CHECKOUT_INITIALIZE_PATH = '/payment/iyzipos/checkoutform/initialize/auth/ecom';
const CHECKOUT_RETRIEVE_PATH = '/payment/iyzipos/checkoutform/auth/ecom/detail';
const SANDBOX_ORIGIN = 'https://sandbox-api.iyzipay.com';
const LIVE_ORIGIN = 'https://api.iyzipay.com';
const PROVIDER_ERROR_MESSAGE_MAX_LENGTH = 500;

export interface IyzicoProviderConfig {
  apiKey?: string | undefined;
  secretKey?: string | undefined;
  baseUrl?: string | undefined;
}

export interface IyzicoBuyer {
  id: string;
  name: string;
  surname: string;
  identityNumber: string;
  email: string;
  gsmNumber: string;
  registrationDate: string;
  lastLoginDate?: string;
  registrationAddress: string;
  city: string;
  country: string;
  ip: string;
}

export interface IyzicoInitializeInput {
  basketId?: string;
  productName?: string;
  intentPublicId: string;
  amountKurus: string;
  callbackUrl: string;
  buyer: IyzicoBuyer;
  environment: 'test' | 'live';
}

export interface IyzicoInitializedCheckout {
  token: string;
  paymentPageUrl: string;
}

export interface IyzicoVerifiedPayment {
  providerEventId: string;
  providerReference: string;
  paymentId: string;
  status: 'succeeded' | 'failed' | 'pending';
  amountKurus: string;
  currency: 'TRY';
  conversationId: string;
  basketId: string;
}

export class IyzicoProviderError extends Error {
  constructor(
    readonly code: string,
    readonly providerStatus?: string,
    readonly providerErrorCode?: string,
    readonly providerErrorMessage?: string,
    readonly providerHttpStatus?: number,
  ) {
    super(code);
    this.name = 'IyzicoProviderError';
  }
}

export class IyzicoProvider {
  constructor(
    private readonly config: IyzicoProviderConfig,
    private readonly fetchImpl?: typeof fetch,
    private readonly logger?: AppLogger,
  ) {}

  async initialize(input: IyzicoInitializeInput): Promise<IyzicoInitializedCheckout> {
    const amount = kurusToPrice(input.amountKurus);
    const basketId = input.basketId ?? basketReference(input.intentPublicId);
    const body = {
      locale: 'tr',
      conversationId: input.intentPublicId,
      price: amount,
      paidPrice: amount,
      currency: 'TRY',
      basketId,
      paymentGroup: 'PRODUCT',
      callbackUrl: input.callbackUrl,
      enabledInstallments: [1],
      buyer: input.buyer,
      billingAddress: {
        contactName: `${input.buyer.name} ${input.buyer.surname}`.trim(),
        city: input.buyer.city,
        country: input.buyer.country,
        address: input.buyer.registrationAddress,
      },
      basketItems: [
        {
          id: input.intentPublicId,
          price: amount,
          name: input.productName ?? 'SosyoSpark Dijital Hizmet',
          category1: 'Dijital Hizmet',
          itemType: 'VIRTUAL',
        },
      ],
    };
    let providerResponse: { body: Record<string, unknown>; httpStatus: number };
    try {
      providerResponse = await this.request(CHECKOUT_INITIALIZE_PATH, body, input.environment);
    } catch (error) {
      if (error instanceof IyzicoProviderError) this.logInitializeFailure(error, input);
      throw error;
    }
    const { body: response, httpStatus } = providerResponse;
    if (stringValue(response.status) !== 'success') {
      const error = new IyzicoProviderError(
        'IYZICO_INITIALIZE_FAILED',
        optionalString(response.status),
        optionalScalarString(response.errorCode),
        optionalString(response.errorMessage),
        httpStatus,
      );
      this.logInitializeFailure(error, input);
      throw error;
    }
    const conversationId = requiredString(response, 'conversationId');
    const token = requiredString(response, 'token');
    const paymentPageUrl = requiredString(response, 'paymentPageUrl');
    const signature = requiredString(response, 'signature');
    if (conversationId !== input.intentPublicId) {
      throw new IyzicoProviderError('IYZICO_CONVERSATION_MISMATCH');
    }
    this.verifyResponseSignature([conversationId, token], signature);
    assertHostedPageUrl(paymentPageUrl, input.environment);
    return { token, paymentPageUrl };
  }

  async retrieve(input: {
    token: string;
    intentPublicId: string;
    basketId?: string;
    environment: 'test' | 'live';
  }): Promise<IyzicoVerifiedPayment> {
    const { body: response } = await this.request(
      CHECKOUT_RETRIEVE_PATH,
      { locale: 'tr', conversationId: input.intentPublicId, token: input.token },
      input.environment,
    );
    if (stringValue(response.status) !== 'success') {
      return failedPayment(input);
    }
    const paymentStatusValue = requiredString(response, 'paymentStatus');
    const paymentStatus = paymentStatusValue.toUpperCase();
    const paymentId = requiredString(response, 'paymentId');
    const currency = requiredString(response, 'currency');
    const basketId = requiredString(response, 'basketId');
    const conversationId = requiredString(response, 'conversationId');
    const token = requiredString(response, 'token');
    const price = response.price;
    const paidPrice = response.paidPrice;
    const signature = requiredString(response, 'signature');
    this.verifyResponseSignature(
      [
        paymentStatusValue,
        paymentId,
        currency,
        basketId,
        conversationId,
        normalizeSignaturePrice(paidPrice),
        normalizeSignaturePrice(price),
        token,
      ],
      signature,
    );
    if (
      conversationId !== input.intentPublicId ||
      ![basketReference(input.intentPublicId), `purchase:${input.intentPublicId}`].includes(
        basketId,
      )
    ) {
      throw new IyzicoProviderError('IYZICO_PAYMENT_REFERENCE_MISMATCH');
    }
    if (token !== input.token) throw new IyzicoProviderError('IYZICO_TOKEN_MISMATCH');
    if (currency !== 'TRY') throw new IyzicoProviderError('WEBHOOK_CURRENCY_MISMATCH');
    const amountKurus = priceToKurus(price);
    if (priceToKurus(paidPrice) !== amountKurus) {
      throw new IyzicoProviderError('WEBHOOK_AMOUNT_MISMATCH');
    }
    const fraudStatus = integerValue(response.fraudStatus);
    const status =
      paymentStatus === 'SUCCESS'
        ? fraudStatus === 1
          ? 'succeeded'
          : fraudStatus === 0
            ? 'pending'
            : 'failed'
        : 'failed';
    return {
      providerEventId: `iyzico-payment:${paymentId}`,
      providerReference: token,
      paymentId,
      status,
      amountKurus,
      currency: 'TRY',
      conversationId,
      basketId,
    };
  }

  verifyWebhookSignatureV3(body: Record<string, unknown>, signature: string | undefined): void {
    const secretKey = this.credentials().secretKey;
    const eventType = requiredString(body, 'iyziEventType');
    const paymentId = requiredScalarString(body, 'iyziPaymentId');
    const token = requiredString(body, 'token');
    const conversationId = requiredString(body, 'paymentConversationId');
    const status = requiredString(body, 'status');
    const expected = createHmac('sha256', secretKey)
      .update(`${secretKey}${eventType}${paymentId}${token}${conversationId}${status}`)
      .digest('hex');
    if (!signature || !safeEqual(expected, signature.toLowerCase())) {
      throw new IyzicoProviderError('INVALID_WEBHOOK_SIGNATURE');
    }
  }

  webhookReference(body: Record<string, unknown>): {
    eventId: string;
    token: string;
    conversationId: string;
  } {
    return {
      eventId: requiredString(body, 'iyziReferenceCode'),
      token: requiredString(body, 'token'),
      conversationId: requiredString(body, 'paymentConversationId'),
    };
  }

  private async request(
    path: string,
    body: Record<string, unknown>,
    environment: 'test' | 'live',
  ): Promise<{ body: Record<string, unknown>; httpStatus: number }> {
    const { apiKey, secretKey, baseUrl } = this.credentials(environment);
    const serialized = JSON.stringify(body);
    const randomKey = randomBytes(16).toString('hex');
    const signature = createHmac('sha256', secretKey)
      .update(`${randomKey}${path}${serialized}`)
      .digest('hex');
    const authorization = Buffer.from(
      `apiKey:${apiKey}&randomKey:${randomKey}&signature:${signature}`,
    ).toString('base64');
    let response: Response;
    try {
      response = await (this.fetchImpl ?? globalThis.fetch)(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `IYZWSv2 ${authorization}`,
          'Content-Type': 'application/json',
          'x-iyzi-rnd': randomKey,
        },
        body: serialized,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new IyzicoProviderError('IYZICO_UNAVAILABLE');
    }
    if (!response.ok) {
      const errorBody = await optionalJsonObject(response);
      throw new IyzicoProviderError(
        'IYZICO_REQUEST_FAILED',
        optionalString(errorBody?.status),
        optionalScalarString(errorBody?.errorCode),
        optionalString(errorBody?.errorMessage),
        response.status,
      );
    }
    try {
      const parsed: unknown = await response.json();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      return { body: parsed as Record<string, unknown>, httpStatus: response.status };
    } catch {
      throw new IyzicoProviderError(
        'IYZICO_INVALID_RESPONSE',
        undefined,
        undefined,
        undefined,
        response.status,
      );
    }
  }

  private logInitializeFailure(error: IyzicoProviderError, input: IyzicoInitializeInput): void {
    this.logger?.warn({
      provider: 'iyzico',
      operation: 'checkout_initialize',
      httpStatus: error.providerHttpStatus ?? null,
      providerStatus: error.providerStatus ?? null,
      errorCode: error.providerErrorCode ?? null,
      errorMessage: sanitizeProviderErrorMessage(error.providerErrorMessage, [
        this.config.apiKey,
        this.config.secretKey,
        input.intentPublicId,
        basketReference(input.intentPublicId),
        input.callbackUrl,
        ...Object.values(input.buyer),
      ]),
    });
  }

  private credentials(environment?: 'test' | 'live'): {
    apiKey: string;
    secretKey: string;
    baseUrl: string;
  } {
    const { apiKey, secretKey, baseUrl } = this.config;
    if (!apiKey || !secretKey || !baseUrl) {
      throw new IyzicoProviderError('IYZICO_CONFIG_MISSING');
    }
    const origin = new URL(baseUrl).origin;
    if (environment === 'test' && origin !== SANDBOX_ORIGIN) {
      throw new IyzicoProviderError('IYZICO_ENVIRONMENT_MISMATCH');
    }
    if (environment === 'live' && origin !== LIVE_ORIGIN) {
      throw new IyzicoProviderError('IYZICO_ENVIRONMENT_MISMATCH');
    }
    return { apiKey, secretKey, baseUrl: origin };
  }

  private verifyResponseSignature(values: string[], signature: string): void {
    const expected = createHmac('sha256', this.credentials().secretKey)
      .update(values.join(':'))
      .digest('hex');
    if (!safeEqual(expected, signature.toLowerCase())) {
      throw new IyzicoProviderError('IYZICO_INVALID_RESPONSE_SIGNATURE');
    }
  }
}

function basketReference(intentPublicId: string): string {
  return `wallet-topup:${intentPublicId}`;
}

function kurusToPrice(value: string): string {
  if (!/^[1-9]\d*$/.test(value)) throw new IyzicoProviderError('INVALID_AMOUNT_KURUS');
  const padded = value.padStart(3, '0');
  const lira = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
  const kurus = padded.slice(-2).replace(/0+$/, '');
  return kurus ? `${lira}.${kurus}` : lira;
}

function priceToKurus(value: unknown): string {
  const normalized = normalizeSignaturePrice(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new IyzicoProviderError('IYZICO_INVALID_AMOUNT');
  }
  const [lira = '0', kurus = ''] = normalized.split('.');
  const result = `${lira}${(kurus + '00').slice(0, 2)}`.replace(/^0+(?=\d)/, '');
  if (!/^[1-9]\d*$/.test(result)) throw new IyzicoProviderError('IYZICO_INVALID_AMOUNT');
  return result;
}

function normalizeSignaturePrice(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new IyzicoProviderError('IYZICO_INVALID_AMOUNT');
  }
  const text = String(value);
  if (!/^\d+(?:\.\d+)?$/.test(text)) throw new IyzicoProviderError('IYZICO_INVALID_AMOUNT');
  const [whole = '0', fraction] = text.split('.');
  const normalizedWhole = whole.replace(/^0+(?=\d)/, '');
  const normalizedFraction = fraction?.replace(/0+$/, '');
  return normalizedFraction ? `${normalizedWhole}.${normalizedFraction}` : normalizedWhole;
}

function requiredString(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.length === 0) {
    throw new IyzicoProviderError('IYZICO_INVALID_PAYLOAD');
  }
  return value;
}

function requiredScalarString(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  throw new IyzicoProviderError('IYZICO_INVALID_PAYLOAD');
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function optionalScalarString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

async function optionalJsonObject(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await response.json();
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function sanitizeProviderErrorMessage(
  message: string | undefined,
  sensitiveValues: Array<string | undefined>,
): string | null {
  if (!message) return null;
  let sanitized = message;
  for (const value of sensitiveValues) {
    if (value) sanitized = sanitized.replaceAll(value, '[REDACTED]');
  }
  return sanitized.slice(0, PROVIDER_ERROR_MESSAGE_MAX_LENGTH);
}

function integerValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function assertHostedPageUrl(value: string, environment: 'test' | 'live'): void {
  const url = new URL(value);
  const allowedHost = environment === 'test' ? 'sandbox-cpp.iyzipay.com' : 'cpp.iyzipay.com';
  if (url.protocol !== 'https:' || url.hostname !== allowedHost) {
    throw new IyzicoProviderError('IYZICO_INVALID_PAYMENT_PAGE_URL');
  }
}

function failedPayment(input: {
  token: string;
  intentPublicId: string;
  basketId?: string;
}): IyzicoVerifiedPayment {
  return {
    providerEventId: `iyzico-failed:${input.token}`,
    providerReference: input.token,
    paymentId: '',
    status: 'failed',
    amountKurus: '0',
    currency: 'TRY',
    conversationId: input.intentPublicId,
    basketId: input.basketId ?? basketReference(input.intentPublicId),
  };
}
