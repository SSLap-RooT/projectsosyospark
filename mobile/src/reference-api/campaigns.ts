// Generated from apps/web/src/features/campaigns/campaigns-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  createPromoCampaignSchema,
  promoCampaignResponseSchema,
  promoCampaignsResponseSchema,
  promoParticipationResponseSchema,
  promoParticipationsResponseSchema,
  promoRedeemLookupResponseSchema,
  rejectPromoCampaignSchema,
  reviewPromoCampaignSchema,
  updatePromoCampaignSchema,
  type CreatePromoCampaign,
  type PromoCampaignsQuery,
  type UpdatePromoCampaign,
} from '@sosyospark/contracts';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) {
    let code = 'CAMPAIGN_REQUEST_FAILED';
    try {
      const body = (await response.json()) as { code?: string };
      if (typeof body.code === 'string' && body.code.length > 0) code = body.code;
    } catch {
      // keep generic code
    }
    throw new Error(code);
  }
  return (await response.json()) as T;
}

export async function fetchCampaigns(query: PromoCampaignsQuery = { limit: 20 }) {
  const params = new URLSearchParams();
  params.set('limit', String(query.limit));
  if (query.period) params.set('period', query.period);
  if (query.cursor) params.set('cursor', query.cursor);
  if (query.category) params.set('category', query.category);
  if (query.districtId) params.set('districtId', query.districtId);
  if (query.filter) params.set('filter', query.filter);
  if (query.organizationSlug) params.set('organizationSlug', query.organizationSlug);
  return promoCampaignsResponseSchema.parse(await json(`/api/v1/campaigns?${params}`));
}

export async function fetchCampaign(publicId: string) {
  return promoCampaignResponseSchema.parse(await json(`/api/v1/campaigns/${publicId}`)).campaign;
}

export async function joinCampaign(publicId: string) {
  return promoParticipationResponseSchema.parse(
    await json(`/api/v1/campaigns/${publicId}/join`, { method: 'POST' }),
  ).participation;
}

export async function fetchMyParticipations() {
  return promoParticipationsResponseSchema.parse(await json('/api/v1/campaigns/mine'))
    .participations;
}

export async function fetchParticipation(publicId: string) {
  return promoParticipationResponseSchema.parse(
    await json(`/api/v1/campaigns/participations/${publicId}`),
  ).participation;
}

export async function fetchManagedCampaigns(
  organizationPublicId: string,
  profile?: string,
  activeOnly = false,
) {
  const query = new URLSearchParams({ organizationPublicId });
  if (profile) query.set('profile', profile);
  if (activeOnly) query.set('active', '1');
  return promoCampaignsResponseSchema.parse(await json(`/api/v1/campaigns/manage?${query}`))
    .campaigns;
}

export async function createCampaign(input: CreatePromoCampaign) {
  return promoCampaignResponseSchema.parse(
    await json('/api/v1/campaigns', {
      method: 'POST',
      body: JSON.stringify(createPromoCampaignSchema.parse(input)),
    }),
  ).campaign;
}

export async function updateCampaign(publicId: string, input: UpdatePromoCampaign) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/campaigns/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(updatePromoCampaignSchema.parse(input)),
    }),
  ).campaign;
}

export async function submitCampaign(publicId: string) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/campaigns/${publicId}/submit`, { method: 'POST' }),
  ).campaign;
}

export async function pauseCampaign(publicId: string) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/campaigns/${publicId}/pause`, { method: 'POST' }),
  ).campaign;
}

export async function resumeCampaign(publicId: string) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/campaigns/${publicId}/resume`, { method: 'POST' }),
  ).campaign;
}

export async function archiveCampaign(publicId: string) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/campaigns/${publicId}/archive`, { method: 'POST' }),
  ).campaign;
}

export async function uploadCampaignImage(publicId: string, file: File) {
  const response = await fetch(`/api/v1/campaigns/${publicId}/image`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type,
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    credentials: 'include',
    body: file,
  });
  if (!response.ok) {
    let code = 'CAMPAIGN_IMAGE_FAILED';
    try {
      const body = (await response.json()) as { code?: string };
      if (typeof body.code === 'string' && body.code.length > 0) code = body.code;
    } catch {
      // keep generic code
    }
    throw new Error(code);
  }
  return promoCampaignResponseSchema.parse(await response.json()).campaign;
}

export async function lookupCampaignCode(code: string) {
  return promoRedeemLookupResponseSchema.parse(
    await json(`/api/v1/campaigns/redeem/${encodeURIComponent(code)}`),
  );
}

export async function redeemCampaignCode(code: string) {
  return promoParticipationResponseSchema.parse(
    await json('/api/v1/campaigns/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  ).participation;
}

export async function fetchPendingCampaigns() {
  return promoCampaignsResponseSchema.parse(await json('/api/v1/admin/campaigns/pending'))
    .campaigns;
}

export async function approveCampaign(publicId: string, revision: number) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/admin/campaigns/${publicId}/approve`, {
      method: 'POST',
      body: JSON.stringify(reviewPromoCampaignSchema.parse({ revision })),
    }),
  ).campaign;
}

export async function rejectCampaign(publicId: string, reason: string, revision: number) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/admin/campaigns/${publicId}/reject`, {
      method: 'POST',
      body: JSON.stringify(rejectPromoCampaignSchema.parse({ reason, revision })),
    }),
  ).campaign;
}

export async function requestCampaignChanges(publicId: string, reason: string, revision: number) {
  return promoCampaignResponseSchema.parse(
    await json(`/api/v1/admin/campaigns/${publicId}/request-changes`, {
      method: 'POST',
      body: JSON.stringify(rejectPromoCampaignSchema.parse({ reason, revision })),
    }),
  ).campaign;
}
