// Generated from apps/web/src/features/auctions/auctions-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  adminAuctionBidsResponseSchema,
  adminAuctionResponseSchema,
  adminAuctionsResponseSchema,
  auctionBidRequestSchema,
  auctionCursorQuerySchema,
  adminAuctionQuerySchema,
  auctionEligibilityResponseSchema,
  auctionOkResponseSchema,
  auctionAccessResponseSchema,
  auctionResponseSchema,
  auctionsResponseSchema,
  createAuctionRequestSchema,
  myAuctionBidResponseSchema,
  myAuctionBidsResponseSchema,
  selectAuctionWinnerRequestSchema,
  updateAuctionRequestSchema,
  type AuctionBidRequest,
  type AdminAuctionQuery,
  type BusinessAuction,
  type CreateAuctionRequest,
  type SelectAuctionWinnerRequest,
  type UpdateAuctionRequest,
} from '@sosyospark/contracts/auctions';
import { apiErrorResponseSchema } from '@sosyospark/contracts/auth';

export class AuctionsApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'AuctionsApiError';
    this.code = code;
    this.status = status;
  }
}

async function parseError(response: Response): Promise<AuctionsApiError> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success)
      return new AuctionsApiError(parsed.data.code, parsed.data.message, response.status);
  } catch {
    // fallback below
  }
  return new AuctionsApiError('UNKNOWN', 'Request failed', response.status);
}

function url(path: string, query?: { limit?: number; cursor?: string }): URL {
  const target = new URL(path, API_ORIGIN);
  const parsed = query ? auctionCursorQuerySchema.partial().parse(query) : undefined;
  if (parsed?.limit) target.searchParams.set('limit', String(parsed.limit));
  if (parsed?.cursor) target.searchParams.set('cursor', parsed.cursor);
  return target;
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

export function tlToKurus(value: string): string {
  const normalized = value.trim().replace(',', '.');
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(normalized)) return '';
  const [lira = '0', kurus = ''] = normalized.split('.');
  return `${lira}${(kurus + '00').slice(0, 2)}`.replace(/^0+(?=\d)/, '');
}

export function kurusToTl(value: string | null): string {
  if (!value) return '-';
  const normalized = value.replace(/^0+(?=\d)/, '');
  const padded = normalized.padStart(3, '0');
  const lira = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
  const kurus = padded.slice(-2);
  return `${lira},${kurus} TL`;
}

export async function fetchAuctionAccess(): Promise<boolean> {
  return auctionAccessResponseSchema.parse(await json('/api/v1/auctions/access')).allowed;
}

export async function fetchAuctions(query?: {
  openOnly?: string;
  limit?: number;
  cursor?: string;
}) {
  return auctionsResponseSchema.parse(await json(url('/api/v1/auctions', query)));
}

export async function fetchAuction(publicId: string): Promise<BusinessAuction> {
  return auctionResponseSchema.parse(await json(`/api/v1/auctions/${publicId}`)).auction;
}

export async function fetchAuctionEligibility(publicId: string) {
  return auctionEligibilityResponseSchema.parse(
    await json(`/api/v1/auctions/${publicId}/eligibility`),
  ).eligibility;
}

export async function submitAuctionBid(publicId: string, input: AuctionBidRequest) {
  const body = auctionBidRequestSchema.parse(input);
  return myAuctionBidResponseSchema.parse(
    await json(`/api/v1/auctions/${publicId}/bids`, { method: 'POST', body: JSON.stringify(body) }),
  ).bid;
}

export async function updateAuctionBid(publicId: string, input: AuctionBidRequest) {
  const body = auctionBidRequestSchema.parse(input);
  return myAuctionBidResponseSchema.parse(
    await json(`/api/v1/auctions/${publicId}/bids/mine`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).bid;
}

export async function withdrawAuctionBid(publicId: string) {
  auctionOkResponseSchema.parse(
    await json(`/api/v1/auctions/${publicId}/bids/mine`, { method: 'DELETE' }),
  );
}

export async function fetchMyAuctionBids(query?: { limit?: number; cursor?: string }) {
  return myAuctionBidsResponseSchema.parse(await json(url('/api/v1/auction-bids/mine', query)));
}

export async function fetchAdminAuctions(query: Partial<AdminAuctionQuery> = {}) {
  const target = new URL('/api/v1/admin/auctions', API_ORIGIN);
  const parsed = adminAuctionQuerySchema.parse(query);
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined && value !== '') target.searchParams.set(key, String(value));
  }
  return adminAuctionsResponseSchema.parse(await json(target));
}

export async function fetchAdminAuction(publicId: string) {
  return adminAuctionResponseSchema.parse(await json(`/api/v1/admin/auctions/${publicId}`)).auction;
}

export async function fetchAdminAuctionBids(
  publicId: string,
  query?: { limit?: number; cursor?: string },
) {
  return adminAuctionBidsResponseSchema.parse(
    await json(url(`/api/v1/admin/auctions/${publicId}/bids`, query)),
  );
}

export async function createAuction(input: CreateAuctionRequest) {
  const body = createAuctionRequestSchema.parse(input);
  return adminAuctionResponseSchema.parse(
    await json('/api/v1/admin/auctions', { method: 'POST', body: JSON.stringify(body) }),
  ).auction;
}

export async function updateAuction(publicId: string, input: UpdateAuctionRequest) {
  const body = updateAuctionRequestSchema.parse(input);
  return adminAuctionResponseSchema.parse(
    await json(`/api/v1/admin/auctions/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).auction;
}

export async function adminAuctionAction(
  publicId: string,
  action: 'open' | 'close' | 'confirm-manual' | 'mark-default',
) {
  const path =
    action === 'confirm-manual' || action === 'mark-default'
      ? `/api/v1/admin/auctions/${publicId}/payment/${action}`
      : `/api/v1/admin/auctions/${publicId}/${action}`;
  return adminAuctionResponseSchema.parse(await json(path, { method: 'POST' })).auction;
}

export async function selectWinner(publicId: string, input: SelectAuctionWinnerRequest) {
  const body = selectAuctionWinnerRequestSchema.parse(input);
  return adminAuctionResponseSchema.parse(
    await json(`/api/v1/admin/auctions/${publicId}/select-winner`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).auction;
}
