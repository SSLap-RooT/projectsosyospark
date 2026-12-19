import { createHmac, timingSafeEqual } from 'node:crypto';

export type PaymentProvider = 'paytr' | 'shopier' | 'iyzico';
export type LegacyPaymentProvider = Exclude<PaymentProvider, 'iyzico'>;
export type PaymentStatus = 'succeeded' | 'failed' | 'pending';

export interface ProviderCredentials {
  shopierToken?: string;
  shopierMode?: 'manual' | 'automatic';
  merchantId?: string;
  merchantKey?: string;
  merchantSalt?: string;
  webhookSecret?: string;
}

export interface CreatePaymentInput {
  intentPublicId: string;
  amountKurus: string;
  providerReference: string;
}

export interface CreatedProviderPayment {
  providerReference: string;
  redirectUrl: string | null;
}

export interface ParsedWebhook {
  providerEventId: string;
  providerReference: string;
  status: PaymentStatus;
  amountKurus: string;
  currency: 'TRY';
}

export interface PaymentProviderAdapter {
  readonly provider: LegacyPaymentProvider;
  createPayment(input: CreatePaymentInput): CreatedProviderPayment;
  parseAndVerifyWebhook(input: {
    body: Record<string, unknown>;
    credentials: ProviderCredentials;
  }): ParsedWebhook;
  normalizeStatus(status: string): PaymentStatus;
}

export class PaytrAdapter implements PaymentProviderAdapter {
  readonly provider = 'paytr' as const;

  createPayment(input: CreatePaymentInput): CreatedProviderPayment {
    return {
      providerReference: input.providerReference,
      redirectUrl: null,
    };
  }

  parseAndVerifyWebhook(input: {
    body: Record<string, unknown>;
    credentials: ProviderCredentials;
  }): ParsedWebhook {
    const merchantOid = stringField(input.body, 'merchant_oid');
    const status = stringField(input.body, 'status');
    const totalAmount = stringField(input.body, 'total_amount');
    const hash = stringField(input.body, 'hash');
    const currency = optionalStringField(input.body, 'currency') ?? 'TL';
    if (!input.credentials.merchantKey || !input.credentials.merchantSalt) {
      throw new Error('PROVIDER_CREDENTIALS_MISSING');
    }
    const token = `${merchantOid}${input.credentials.merchantSalt}${status}${totalAmount}`;
    const expected = createHmac('sha256', input.credentials.merchantKey)
      .update(token)
      .digest('base64');
    if (!safeEqual(expected, hash)) throw new Error('INVALID_WEBHOOK_SIGNATURE');
    if (!['TL', 'TRY'].includes(currency)) throw new Error('WEBHOOK_CURRENCY_MISMATCH');
    return {
      providerEventId: `${merchantOid}:${status}:${totalAmount}`,
      providerReference: merchantOid,
      status: this.normalizeStatus(status),
      amountKurus: totalAmount,
      currency: 'TRY',
    };
  }

  normalizeStatus(status: string): PaymentStatus {
    if (status === 'success') return 'succeeded';
    if (status === 'failed') return 'failed';
    return 'pending';
  }
}

export class ShopierAdapter implements PaymentProviderAdapter {
  readonly provider = 'shopier' as const;

  createPayment(input: CreatePaymentInput): CreatedProviderPayment {
    return {
      providerReference: input.providerReference,
      redirectUrl: null,
    };
  }

  parseAndVerifyWebhook(): ParsedWebhook {
    throw new Error('SHOPIER_WEBHOOK_NOT_CONFIGURED');
  }

  normalizeStatus(status: string): PaymentStatus {
    if (status === 'success' || status === 'paid') return 'succeeded';
    if (status === 'failed' || status === 'cancelled') return 'failed';
    return 'pending';
  }
}

export function adapterFor(provider: LegacyPaymentProvider): PaymentProviderAdapter {
  return provider === 'paytr' ? new PaytrAdapter() : new ShopierAdapter();
}

function stringField(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.length === 0) throw new Error('INVALID_WEBHOOK_PAYLOAD');
  return value;
}

function optionalStringField(body: Record<string, unknown>, field: string): string | null {
  const value = body[field];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}
