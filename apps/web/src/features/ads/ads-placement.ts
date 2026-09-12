import type { SponsoredFeedItem } from '@sosyospark/contracts';

const PLACEMENT_LIMIT = 2;
export const MOBILE_FEED_AD_SLOTS = [2, 6] as const;

export type RailAdSlot = { kind: 'ad'; ad: SponsoredFeedItem } | { kind: 'preview'; slot: 1 | 2 };

export function canPreviewEmptyAdSlots(
  platformRole: 'standard_user' | 'super_admin' | 'province_admin' | 'district_admin' | undefined,
): boolean {
  return (
    platformRole === 'super_admin' ||
    platformRole === 'province_admin' ||
    platformRole === 'district_admin'
  );
}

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

export function fillRailAdSlots(
  ads: readonly SponsoredFeedItem[],
  previewEmpty: boolean,
): RailAdSlot[] {
  const unique = uniqueSponsoredAds(ads, PLACEMENT_LIMIT);
  if (!previewEmpty) return unique.map((ad) => ({ kind: 'ad' as const, ad }));
  return ([1, 2] as const).map((slot) => {
    const ad = unique[slot - 1];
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
