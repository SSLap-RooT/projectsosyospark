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
