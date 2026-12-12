// Generated from apps/web/src/features/premium/premium-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  premiumHistoryResponseSchema,
  premiumPlansResponseSchema,
  premiumStatusResponseSchema,
  purchasePremiumRequestSchema,
  purchasePremiumResponseSchema,
  type PurchasePremiumRequest,
} from '@sosyospark/contracts';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw new Error('PREMIUM_REQUEST_FAILED');
  return (await response.json()) as T;
}

export async function fetchPremiumPlans() {
  return premiumPlansResponseSchema.parse(await json('/api/v1/premium/plans')).plans;
}

export async function fetchPremiumStatus() {
  return premiumStatusResponseSchema.parse(await json('/api/v1/premium/status')).status;
}

export async function purchasePremium(input: PurchasePremiumRequest) {
  const body = purchasePremiumRequestSchema.parse(input);
  return purchasePremiumResponseSchema.parse(
    await json('/api/v1/premium/purchase', { method: 'POST', body: JSON.stringify(body) }),
  );
}

export async function fetchPremiumHistory() {
  return premiumHistoryResponseSchema.parse(await json('/api/v1/premium/history')).history;
}
