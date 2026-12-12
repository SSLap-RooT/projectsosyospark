// Generated from apps/web/src/features/event-hosting/event-hosting-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  businessEventHostingOpportunitiesResponseSchema,
  createEventHostingRoundRequestSchema,
  eventHostAssignmentResponseSchema,
  eventHostingOfferResponseSchema,
  eventHostingRecommendationResponseSchema,
  eventHostingRoundResponseSchema,
  managedEventHostingRoundResponseSchema,
  managedEventHostingRoundsResponseSchema,
  sealedHostingBidResponseSchema,
  selectEventHostRequestSchema,
  submitEventHostingOfferRequestSchema,
  submitSealedHostingBidRequestSchema,
  updateEventHostingRoundRequestSchema,
  requestEventHostingRoundReopenSchema,
  type CreateEventHostingRoundRequest,
  type SelectEventHostRequest,
  type SubmitEventHostingOfferRequest,
  type SubmitSealedHostingBidRequest,
  type UpdateEventHostingRoundRequest,
} from '@sosyospark/contracts';
import { hostingReviewRequestSchema } from '@sosyospark/contracts/auctions';

export class EventHostingApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'EventHostingApiError';
  }
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const requestInit: RequestInit = {
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) {
    const parsed = apiErrorResponseSchema.safeParse(await response.json().catch(() => null));
    throw new EventHostingApiError(
      parsed.success ? parsed.data.code : 'UNKNOWN',
      parsed.success ? parsed.data.message : 'Request failed',
      response.status,
    );
  }
  return response.json();
}

export async function fetchBusinessHostingOpportunities(businessProfilePublicId: string) {
  const query = new URLSearchParams({ businessProfilePublicId });
  return businessEventHostingOpportunitiesResponseSchema.parse(
    await request(`/api/v1/event-hosting/opportunities?${query}`),
  ).opportunities;
}

export async function fetchManagedHostingRounds(groupSlug?: string) {
  const query = groupSlug ? `?${new URLSearchParams({ groupSlug })}` : '';
  return managedEventHostingRoundsResponseSchema.parse(
    await request(`/api/v1/event-hosting/managed-rounds${query}`),
  ).rounds;
}

export async function fetchAdminHostingRounds() {
  return managedEventHostingRoundsResponseSchema.parse(
    await request('/api/v1/admin/event-hosting/rounds'),
  ).rounds;
}

export async function fetchManagedHostingRound(publicId: string, admin = false) {
  const path = admin
    ? `/api/v1/admin/event-hosting/rounds/${publicId}`
    : `/api/v1/event-hosting/rounds/${publicId}/manage`;
  return managedEventHostingRoundResponseSchema.parse(await request(path)).round;
}

export async function fetchHostingRecommendation(eventPublicId: string) {
  return eventHostingRecommendationResponseSchema.parse(
    await request(`/api/v1/event-hosting/events/${eventPublicId}/recommendation`),
  ).recommendation;
}

export async function createHostingRound(input: CreateEventHostingRoundRequest) {
  const body = createEventHostingRoundRequestSchema.parse(input);
  return eventHostingRoundResponseSchema.parse(
    await request('/api/v1/event-hosting/rounds', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).round;
}

export async function openHostingRound(publicId: string, reason?: string) {
  return eventHostingRoundResponseSchema.parse(
    await request(`/api/v1/event-hosting/rounds/${publicId}/open`, {
      method: 'POST',
      body: JSON.stringify({ reason, adminOverride: false }),
    }),
  ).round;
}

export async function requestHostingRoundReopen(
  publicId: string,
  reason: string,
  closesAt: string,
) {
  return eventHostingRoundResponseSchema.parse(
    await request(`/api/v1/event-hosting/rounds/${publicId}/request-reopen`, {
      method: 'POST',
      body: JSON.stringify(requestEventHostingRoundReopenSchema.parse({ reason, closesAt })),
    }),
  ).round;
}

export async function updateHostingRound(publicId: string, input: UpdateEventHostingRoundRequest) {
  return eventHostingRoundResponseSchema.parse(
    await request(`/api/v1/event-hosting/rounds/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(updateEventHostingRoundRequestSchema.parse(input)),
    }),
  ).round;
}

export async function resubmitHostingRound(publicId: string) {
  return eventHostingRoundResponseSchema.parse(
    await request(`/api/v1/event-hosting/rounds/${publicId}/resubmit`, {
      method: 'POST',
      body: '{}',
    }),
  ).round;
}

export async function reviewHostingRound(
  publicId: string,
  decision: 'approve' | 'request-changes' | 'reject',
  reason?: string,
) {
  return eventHostingRoundResponseSchema.parse(
    await request(`/api/v1/admin/event-hosting/rounds/${publicId}/review`, {
      method: 'POST',
      body: JSON.stringify(
        hostingReviewRequestSchema.parse({ decision, reason: reason?.trim() || undefined }),
      ),
    }),
  ).round;
}

export async function submitFreeHostingOffer(
  roundPublicId: string,
  input: SubmitEventHostingOfferRequest,
) {
  const body = submitEventHostingOfferRequestSchema.parse(input);
  return eventHostingOfferResponseSchema.parse(
    await request(`/api/v1/event-hosting/rounds/${roundPublicId}/offers`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).offer;
}

export async function submitSealedHostingBid(
  roundPublicId: string,
  input: SubmitSealedHostingBidRequest,
) {
  const body = submitSealedHostingBidRequestSchema.parse(input);
  return sealedHostingBidResponseSchema.parse(
    await request(`/api/v1/event-hosting/rounds/${roundPublicId}/bids`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).bid;
}

export async function selectHostingWinner(roundPublicId: string, input: SelectEventHostRequest) {
  const body = selectEventHostRequestSchema.parse(input);
  return eventHostAssignmentResponseSchema.parse(
    await request(`/api/v1/event-hosting/rounds/${roundPublicId}/select-host`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).assignment;
}
