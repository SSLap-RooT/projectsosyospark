'use client';

import {
  adDeliveryResponseSchema,
  adPlacementResponseSchema,
  type SponsoredFeedItem,
} from '@sosyospark/contracts';
import { uniqueSponsoredAds } from './ads-placement';
import { cachedRequest } from '../auth/client-request-cache';

const recordedImpressions = new Set<string>();
const recordedClicks = new Set<string>();
const inFlightImpressions = new Set<string>();

export async function fetchRailAds(): Promise<SponsoredFeedItem[]> {
  return cachedRequest('rail:ads', 30_000, async () => {
    const response = await fetch('/api/v1/ads/placement/rail', {
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
    });
    if (!response.ok) return [];
    return uniqueSponsoredAds(adPlacementResponseSchema.parse(await response.json()).ads, 2);
  });
}

export async function recordAdImpression(publicId: string, managed = false): Promise<boolean> {
  if (recordedImpressions.has(publicId) || inFlightImpressions.has(publicId)) {
    return recordedImpressions.has(publicId);
  }
  inFlightImpressions.add(publicId);
  try {
    const ok = await postDelivery(publicId, 'impression', managed);
    if (ok) recordedImpressions.add(publicId);
    return ok;
  } finally {
    inFlightImpressions.delete(publicId);
  }
}

export function recordAdClick(publicId: string, managed = false): void {
  if (recordedClicks.has(publicId)) return;
  recordedClicks.add(publicId);
  void postDelivery(publicId, 'click', managed).then((ok) => {
    if (!ok) recordedClicks.delete(publicId);
  });
}

async function postDelivery(
  publicId: string,
  kind: 'impression' | 'click',
  managed: boolean,
): Promise<boolean> {
  try {
    const id = encodeURIComponent(publicId);
    const response = await fetch(
      managed ? `/api/v1/manual-ads/${id}/delivery` : `/api/v1/ads/${id}/${kind}`,
      {
        method: 'POST',
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
        keepalive: kind === 'click',
        ...(managed
          ? {
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({ kind }),
            }
          : {}),
      },
    );
    if (response.status === 404) return false;
    if (!response.ok) return false;
    adDeliveryResponseSchema.parse(await response.json());
    return true;
  } catch {
    return false;
  }
}
