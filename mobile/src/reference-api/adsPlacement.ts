// Generated from apps/web/src/features/ads/ads-placement.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import type { SponsoredFeedItem } from '@sosyospark/contracts';

const PLACEMENT_LIMIT = 2;
export const MOBILE_FEED_AD_SLOTS = [2, 6] as const;

export type RailAdSlot = { kind: 'ad'; ad: SponsoredFeedItem } | { kind: 'preview'; slot: 1 | 2 };

export function uniqueSponsoredAds(
  ads: readonly SponsoredFeedItem[],
  limit = PLACEMENT_LIMIT,
): SponsoredFeedItem[] {
  const seen = new Set<string>();
  const unique: SponsoredFeedItem[] = [];
  for (const ad of ads) {
    if (seen.has(ad.publicId)) continue;
    seen.add(ad.publicId);
    unique.push(ad);
    if (unique.length >= limit) break;
  }
  return unique;
}

export function fillRailAdSlots(ads: readonly SponsoredFeedItem[]): RailAdSlot[] {
  const provinceAd = ads.find((ad) => ad.targetScope === 'province' || ad.targetScope === 'custom');
  const districtAd = ads.find((ad) => ad.targetScope === 'district');
  return ([1, 2] as const).map((slot) => {
    const ad = slot === 1 ? provinceAd : districtAd;
    return ad ? { kind: 'ad' as const, ad } : { kind: 'preview' as const, slot };
  });
}

export function isSafeInternalPath(path: string): boolean {
  const value = path.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return false;
  return value.length > 0 && value.length <= 300;
}

export function organicFeedItems<T extends { type: string }>(items: readonly T[]): T[] {
  return items.filter((item) => item.type !== 'sponsored');
}

export function interleaveFeedAds<T>(
  items: readonly T[],
  slots: readonly RailAdSlot[],
  positions: readonly number[] = MOBILE_FEED_AD_SLOTS,
): Array<{ kind: 'feed'; item: T } | RailAdSlot> {
  const result: Array<{ kind: 'feed'; item: T } | RailAdSlot> = [];
  let slotIndex = 0;
  items.forEach((item, index) => {
    result.push({ kind: 'feed', item });
    if (slotIndex < slots.length && positions.includes(index + 1)) {
      const slot = slots[slotIndex];
      if (slot) {
        result.push(slot);
        slotIndex += 1;
      }
    }
  });
  while (slotIndex < slots.length) {
    const slot = slots[slotIndex];
    if (slot) result.push(slot);
    slotIndex += 1;
  }
  return result;
}
