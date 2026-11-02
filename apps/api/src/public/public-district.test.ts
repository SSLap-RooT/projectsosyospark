import { describe, expect, it, vi } from 'vitest';
import type { DatabaseClient } from '@sosyospark/database';
import type { ObjectStorageService } from '../posts/object-storage.service.js';
import type { BadgesService } from '../badges/badges.service.js';
import { PublicService } from './public.service.js';

const districtRow = {
  provinceSlug: 'mersin',
  provinceName: 'Mersin',
  slug: 'akdeniz',
  name: 'Akdeniz',
  events: 0,
  groups: 0,
  organizations: 1,
  campaigns: 1,
  posts: 2,
  updatedAt: new Date('2026-03-04T09:30:00.000Z'),
};

const emptyDistrictRow = {
  provinceSlug: 'mersin',
  provinceName: 'Mersin',
  slug: 'toroslar',
  name: 'Toroslar',
  events: 0,
  groups: 0,
  organizations: 0,
  campaigns: 0,
  posts: 0,
  updatedAt: null,
};

function setup(rows: unknown[]) {
  const sql = vi.fn().mockResolvedValue(rows);
  const service = new PublicService(
    { sql } as unknown as DatabaseClient,
    {} as ObjectStorageService,
    { listForUser: vi.fn() } as unknown as BadgesService,
  );
  return { service, sql };
}

describe('district hubs', () => {
  it('lists only districts that hold content, busiest first', async () => {
    const { service } = setup([emptyDistrictRow, districtRow]);
    const result = await service.districtList();
    expect(result.districts.map((item) => item.slug)).toEqual(['akdeniz']);
    expect(result.districts[0]?.total).toBe(4);
  });

  it('returns a district addressed through its province', async () => {
    const { service } = setup([districtRow]);
    const result = await service.districtHub('mersin', 'akdeniz');
    expect(result?.district).toMatchObject({
      slug: 'akdeniz',
      provinceSlug: 'mersin',
      provinceName: 'Mersin',
    });
  });

  it('does not let a district be reached through the wrong province', async () => {
    // The same district slug exists in many provinces, so the pair has to match.
    const { service } = setup([districtRow]);
    expect(await service.districtHub('amasya', 'akdeniz')).toBeNull();
  });

  it('404s a district with no content instead of serving a thin page', async () => {
    const { service } = setup([emptyDistrictRow]);
    expect(await service.districtHub('mersin', 'toroslar')).toBeNull();
  });

  it('404s a district slug that does not exist at all', async () => {
    const { service } = setup([districtRow]);
    expect(await service.districtHub('mersin', 'olmayan-ilce')).toBeNull();
  });
});

describe('hub lastmod', () => {
  const cityRow = {
    slug: 'mersin',
    name: 'Mersin',
    events: 1,
    groups: 2,
    organizations: 1,
    campaigns: 0,
    posts: 3,
    updatedAt: new Date('2026-02-11T08:15:00.000Z'),
  };

  const emptyCityRow = {
    slug: 'amasya',
    name: 'Amasya',
    events: 0,
    groups: 0,
    organizations: 0,
    campaigns: 0,
    posts: 0,
    updatedAt: null,
  };

  it('exposes the newest item timestamp so the sitemap can date the city hub', async () => {
    const { service } = setup([cityRow]);
    const result = await service.cityList();
    expect(result.cities[0]?.updatedAt).toBe('2026-02-11T08:15:00.000Z');
  });

  it('reports no date for a province without public items', async () => {
    const { service } = setup([emptyCityRow]);
    const result = await service.cityList();
    expect(result.cities).toEqual([]);
    // The hub 404s, so no date is ever consumed; the field stays null rather
    // than being invented.
    expect(await service.cityHub('amasya')).toBeNull();
  });

  it('dates the district hub from its own newest item', async () => {
    const { service } = setup([districtRow]);
    const result = await service.districtHub('mersin', 'akdeniz');
    expect(result?.district.updatedAt).toBe('2026-03-04T09:30:00.000Z');
  });

  it('serialises the timestamp as ISO-8601, not a locale string', async () => {
    const { service } = setup([districtRow]);
    const result = await service.districtHub('mersin', 'akdeniz');
    expect(result?.district.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});
