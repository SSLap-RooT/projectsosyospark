import { describe, expect, it } from 'vitest';
import type { SponsoredFeedItem } from '@sosyospark/contracts';
import {
  canPreviewEmptyAdSlots,
  fillRailAdSlots,
  interleaveFeedAds,
  isSafeInternalPath,
  organicFeedItems,
  uniqueSponsoredAds,
} from './ads-placement';

function ad(publicId: string, title = publicId): SponsoredFeedItem {
  return {
    type: 'sponsored',
    publicId,
    title,
    body: 'body',
    labelKey: 'sponsored',
    targetScope: 'district',
    imageUrl: `/api/v1/ads/${publicId}/image`,
    imageMobileUrl: `/api/v1/ads/${publicId}/image?variant=mobile`,
    organizationName: `Org ${title}`,
    organizationSlug: `org-${title}`,
    ctaLabel: 'İncele',
    ctaPath: `/isletmeler/org-${title}`,
  };
}

describe('uniqueSponsoredAds', () => {
  it('keeps at most two distinct campaigns', () => {
    const first = ad('11111111-1111-4111-8111-111111111111', 'one');
    const second = ad('22222222-2222-4222-8222-222222222222', 'two');
    const third = ad('33333333-3333-4333-8333-333333333333', 'three');
    expect(uniqueSponsoredAds([first, first, second, third], 2)).toEqual([first, second]);
  });
});

describe('fillRailAdSlots', () => {
  const first = ad('11111111-1111-4111-8111-111111111111', 'one');
  const second = ad('22222222-2222-4222-8222-222222222222', 'two');

  it('collapses empty slots for ordinary members', () => {
    expect(fillRailAdSlots([], false)).toEqual([]);
    expect(fillRailAdSlots([first], false)).toEqual([{ kind: 'ad', ad: first }]);
  });

  it('keeps two admin-only previews when no eligible ads exist', () => {
    expect(fillRailAdSlots([], true)).toEqual([
      { kind: 'preview', slot: 1 },
      { kind: 'preview', slot: 2 },
    ]);
  });

  it('fills only the empty admin slot when one real ad exists', () => {
    expect(fillRailAdSlots([first], true)).toEqual([
      { kind: 'ad', ad: first },
      { kind: 'preview', slot: 2 },
    ]);
    expect(fillRailAdSlots([first, second], true)).toEqual([
      { kind: 'ad', ad: first },
      { kind: 'ad', ad: second },
    ]);
  });
});

describe('canPreviewEmptyAdSlots', () => {
  it('is limited to platform admins', () => {
    expect(canPreviewEmptyAdSlots('standard_user')).toBe(false);
    expect(canPreviewEmptyAdSlots(undefined)).toBe(false);
    expect(canPreviewEmptyAdSlots('super_admin')).toBe(true);
    expect(canPreviewEmptyAdSlots('province_admin')).toBe(true);
    expect(canPreviewEmptyAdSlots('district_admin')).toBe(true);
  });
});

describe('interleaveFeedAds', () => {
  it('places two unique ads after the second and sixth organic items', () => {
    const items = Array.from({ length: 8 }, (_, index) => ({ id: index + 1 }));
    const ads = [
      ad('11111111-1111-4111-8111-111111111111', 'one'),
      ad('22222222-2222-4222-8222-222222222222', 'two'),
    ];
    const result = interleaveFeedAds(items, fillRailAdSlots(ads, false));
    expect(result.filter((entry) => entry.kind === 'ad')).toHaveLength(2);
    expect(result[2]).toMatchObject({ kind: 'ad', ad: ads[0] });
    expect(result[7]).toMatchObject({ kind: 'ad', ad: ads[1] });
  });

  it('appends remaining ads when the feed is shorter than the later slot', () => {
    const ads = [
      ad('11111111-1111-4111-8111-111111111111', 'one'),
      ad('22222222-2222-4222-8222-222222222222', 'two'),
    ];
    const result = interleaveFeedAds([{ id: 1 }], fillRailAdSlots(ads, false));
    expect(result.map((entry) => entry.kind)).toEqual(['feed', 'ad', 'ad']);
  });
});

describe('organicFeedItems', () => {
  it('drops sponsored feed items so rail/mobile slots own placement', () => {
    expect(
      organicFeedItems([
        { type: 'post' as const },
        { type: 'sponsored' as const },
        { type: 'post' as const },
      ]),
    ).toEqual([{ type: 'post' }, { type: 'post' }]);
  });
});

describe('isSafeInternalPath', () => {
  it('accepts organization profile paths and rejects external destinations', () => {
    expect(isSafeInternalPath('/isletmeler/bakkal')).toBe(true);
    expect(isSafeInternalPath('/kuruluslar/bakkal')).toBe(true);
    expect(isSafeInternalPath('https://evil.example')).toBe(false);
    expect(isSafeInternalPath('//evil.example')).toBe(false);
    expect(isSafeInternalPath('/\\evil')).toBe(false);
  });
});
