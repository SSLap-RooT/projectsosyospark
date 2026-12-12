// Generated from apps/web/src/features/ads/ads-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  activateAdCampaignSchema,
  adCampaignResponseSchema,
  adCampaignsResponseSchema,
  adPricingResponseSchema,
  createAdCampaignSchema,
  rejectAdCampaignSchema,
  updateAdCampaignSchema,
  type ActivateAdCampaign,
  type CreateAdCampaign,
  type UpdateAdCampaign,
} from '@sosyospark/contracts';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw new Error('ADS_REQUEST_FAILED');
  return (await response.json()) as T;
}

export async function fetchAdPricing() {
  return adPricingResponseSchema.parse(await json('/api/v1/ads/pricing')).pricing;
}

export async function fetchMyAds() {
  return adCampaignsResponseSchema.parse(await json('/api/v1/ads/mine')).campaigns;
}

export async function fetchAd(publicId: string) {
  return adCampaignResponseSchema.parse(await json(`/api/v1/ads/${publicId}`)).campaign;
}

export async function createAd(input: CreateAdCampaign) {
  return adCampaignResponseSchema.parse(
    await json('/api/v1/ads', {
      method: 'POST',
      body: JSON.stringify(createAdCampaignSchema.parse(input)),
    }),
  ).campaign;
}

export async function updateAd(publicId: string, input: UpdateAdCampaign) {
  return adCampaignResponseSchema.parse(
    await json(`/api/v1/ads/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(updateAdCampaignSchema.parse(input)),
    }),
  ).campaign;
}

export async function submitAd(publicId: string) {
  return adCampaignResponseSchema.parse(
    await json(`/api/v1/ads/${publicId}/submit`, { method: 'POST' }),
  ).campaign;
}

export async function activateAd(publicId: string, input: ActivateAdCampaign) {
  return adCampaignResponseSchema.parse(
    await json(`/api/v1/ads/${publicId}/activate`, {
      method: 'POST',
      body: JSON.stringify(activateAdCampaignSchema.parse(input)),
    }),
  ).campaign;
}

export async function cancelAd(publicId: string) {
  await json(`/api/v1/ads/${publicId}/cancel`, { method: 'POST' });
}

export async function uploadAdImage(publicId: string, file: File) {
  const response = await fetch(`/api/v1/ads/${encodeURIComponent(publicId)}/image`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type || 'application/octet-stream',
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    credentials: 'include',
    body: file,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('ADS_IMAGE_UPLOAD_FAILED');
  return adCampaignResponseSchema.parse(await response.json()).campaign;
}

export async function removeAdImage(publicId: string) {
  return adCampaignResponseSchema.parse(
    await json(`/api/v1/ads/${publicId}/image`, { method: 'DELETE' }),
  ).campaign;
}

export async function fetchPendingAds() {
  return adCampaignsResponseSchema.parse(await json('/api/v1/admin/ads/pending')).campaigns;
}

export async function approveAd(publicId: string) {
  return adCampaignResponseSchema.parse(
    await json(`/api/v1/admin/ads/${publicId}/approve`, { method: 'POST' }),
  ).campaign;
}

export async function rejectAd(publicId: string, reason: string) {
  return adCampaignResponseSchema.parse(
    await json(`/api/v1/admin/ads/${publicId}/reject`, {
      method: 'POST',
      body: JSON.stringify(rejectAdCampaignSchema.parse({ reason })),
    }),
  ).campaign;
}
