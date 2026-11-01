import { describe, expect, it, vi } from 'vitest';
import type { DatabaseClient } from '@sosyospark/database';
import type { ObjectStorageService } from '../posts/object-storage.service.js';
import type { BadgesService } from '../badges/badges.service.js';
import { PublicService } from './public.service.js';

const provinceId = 'd024a4f4-3af1-4d91-8278-55651b4280e3';
const districtId = 'd024a4f4-3af1-4d91-8278-55651b4280e4';
const event = {
  slug: 'sehir-yuruyusu',
  title: 'Şehir yürüyüşü',
  startsAt: new Date('2030-01-01T10:00:00Z'),
  districtId,
  scope: 'district',
  districtName: 'Kadıköy',
  venueName: 'Park',
  hasCover: true,
};

function setup(rows: unknown[], district = false) {
  const sql = vi.fn();
  if (district) sql.mockResolvedValueOnce([{ id: districtId }]);
  sql.mockResolvedValueOnce(rows);
  const service = new PublicService(
    { sql } as unknown as DatabaseClient,
    {} as ObjectStorageService,
    { listForUser: vi.fn() } as unknown as BadgesService,
  );
  return { service, sql };
}

describe('anonymous event discovery', () => {
  it('queries only published, upcoming events in the selected city with a two-card limit', async () => {
    const { service, sql } = setup([event]);
    const result = await service.discoveryEvents({ provinceId });
    const query = (sql.mock.calls[0]?.[0] as string[]).join(' ');
    expect(query).toContain('e.province_id =');
    expect(sql.mock.calls[0]).toContain(provinceId);
    expect(query).toContain("e.status = 'published'");
    expect(query).toContain('e.starts_at > now()');
    expect(query).toContain('limit 2');
    expect(result.events[0]).toEqual({
      slug: event.slug,
      title: event.title,
      startsAt: event.startsAt.toISOString(),
      districtName: 'Kadıköy',
      venueName: 'Park',
      coverUrl: '/api/v1/public/events/sehir-yuruyusu/cover',
    });
    expect(result.expandedToProvince).toBe(false);
  });

  it('does not return another district while local or city-wide events are available', async () => {
    const { service } = setup([event, { ...event, slug: 'other', districtId: 'other' }], true);
    expect(
      (await service.discoveryEvents({ provinceId, districtId })).events.map((e) => e.slug),
    ).toEqual([event.slug]);
    const cityWide = setup([{ ...event, scope: 'province', districtId: 'other' }], true);
    expect(
      (await cityWide.service.discoveryEvents({ provinceId, districtId })).expandedToProvince,
    ).toBe(false);
  });

  it('clearly reports the same-city fallback when the chosen district has no events', async () => {
    const { service } = setup([{ ...event, districtId: 'other', hasCover: false }], true);
    const result = await service.discoveryEvents({ provinceId, districtId });
    expect(result.expandedToProvince).toBe(true);
    expect(result.events[0]?.coverUrl).toBeNull();
  });

  it('returns an honest empty result rather than sample events', async () => {
    const { service } = setup([], true);
    expect(await service.discoveryEvents({ provinceId, districtId })).toEqual({
      events: [],
      expandedToProvince: false,
    });
  });

  it('rejects a district from a different city before listing events', async () => {
    const { service, sql } = setup([]);
    await expect(service.discoveryEvents({ provinceId, districtId })).rejects.toThrow();
    expect(sql).toHaveBeenCalledTimes(1);
  });
});
