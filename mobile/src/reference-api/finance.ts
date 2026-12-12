// Generated from apps/web/src/features/finance/finance-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  bankTransferRequestsResponseSchema,
  createPaymentIntentSchema,
  financeCursorQuerySchema,
  paymentIntentResponseSchema,
  providerConfigsResponseSchema,
  updateProviderConfigSchema,
  walletPaymentResultResponseSchema,
  walletResponseSchema,
  walletTransactionsResponseSchema,
  type CreatePaymentIntent,
  type UpdateProviderConfig,
} from '@sosyospark/contracts/finance';
import { apiErrorResponseSchema } from '@sosyospark/contracts/auth';

export class FinanceApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'FinanceApiError';
    this.code = code;
    this.status = status;
  }
}

async function parseError(response: Response): Promise<FinanceApiError> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success)
      return new FinanceApiError(parsed.data.code, parsed.data.message, response.status);
  } catch {
    // fallback below
  }
  return new FinanceApiError('UNKNOWN', 'Request failed', response.status);
}

async function json<T>(path: string | URL, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

function url(path: string, query?: { limit?: number; cursor?: string }): URL {
  const target = new URL(path, API_ORIGIN);
  const parsed = query ? financeCursorQuerySchema.partial().parse(query) : undefined;
  if (parsed?.limit) target.searchParams.set('limit', String(parsed.limit));
  if (parsed?.cursor) target.searchParams.set('cursor', parsed.cursor);
  return target;
}

export function tlToKurus(value: string): string {
  const normalized = value.trim().replace(',', '.');
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(normalized)) return '';
  const [lira = '0', kurus = ''] = normalized.split('.');
  return `${lira}${(kurus + '00').slice(0, 2)}`.replace(/^0+(?=\d)/, '') || '0';
}

export function kurusToTl(value: string | null): string {
  if (!value) return '0,00 TL';
  const padded = value.replace(/^0+(?=\d)/, '').padStart(3, '0');
  const lira = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
  return `${lira},${padded.slice(-2)} TL`;
}

export function isPaymentUnavailableError(error: unknown): boolean {
  return (
    error instanceof FinanceApiError &&
    ['IYZICO_CONFIG_MISSING', 'IYZICO_UNAVAILABLE', 'PAYMENT_PROVIDER_DISABLED'].includes(
      error.code,
    )
  );
}

export async function fetchWallet() {
  return walletResponseSchema.parse(await json('/api/v1/wallet')).wallet;
}

export async function fetchWalletTransactions(query?: { limit?: number; cursor?: string }) {
  return walletTransactionsResponseSchema.parse(
    await json(url('/api/v1/wallet/transactions', query)),
  );
}

export async function createPaymentIntent(input: CreatePaymentIntent) {
  const body = createPaymentIntentSchema.parse(input);
  return paymentIntentResponseSchema.parse(
    await json('/api/v1/wallet/payment-intents', { method: 'POST', body: JSON.stringify(body) }),
  ).paymentIntent;
}

export async function fetchWalletPaymentResult(publicId: string) {
  return walletPaymentResultResponseSchema.parse(
    await json(`/api/v1/wallet/payment-intents/${encodeURIComponent(publicId)}`),
  ).paymentIntent;
}

export async function fetchOrganizationWallet(publicId: string) {
  return walletResponseSchema.parse(await json(`/api/v1/organizations/${publicId}/wallet`)).wallet;
}

export async function fetchOrganizationWalletTransactions(
  publicId: string,
  query?: { limit?: number; cursor?: string },
) {
  return walletTransactionsResponseSchema.parse(
    await json(url(`/api/v1/organizations/${publicId}/wallet/transactions`, query)),
  );
}

export async function fetchAdminEftRequests(query?: { limit?: number; cursor?: string }) {
  return bankTransferRequestsResponseSchema.parse(
    await json(url('/api/v1/admin/finance/eft-requests', query)),
  );
}

/*
 * EFT onayı kaldırıldı: TL cüzdanı kapatıldığı için arka uç onay ucunda her
 * isteğe 410 `TL_WALLET_RETIRED` döner ve kaydı değiştirmez. Çağrısı olmayan
 * bir istemci yardımcısı bırakmak, düğmeyi yeniden bu uca bağlamaya davetiye
 * olurdu; bu yüzden yardımcı da kaldırıldı. Bekleyen bildirim yalnız reddedilir.
 */

export async function rejectEft(publicId: string, reason: string) {
  await json(`/api/v1/admin/finance/eft-requests/${publicId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function fetchProviders() {
  return providerConfigsResponseSchema.parse(await json('/api/v1/admin/finance/providers'))
    .providers;
}

export async function updateProvider(provider: string, input: UpdateProviderConfig) {
  const body = updateProviderConfigSchema.parse(input);
  return providerConfigsResponseSchema.parse(
    await json(`/api/v1/admin/finance/providers/${provider}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).providers;
}
