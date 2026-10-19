import { describe, expect, it, vi } from 'vitest';
import { contains, DiscoveryLocationService } from './discovery-location.service.js';
import type { LocationsRepository } from './locations.repository.js';

const province = { id: 'city', name: 'İstanbul', code: 34, slug: 'istanbul' };
const district = {
  id: 'district',
  provinceId: province.id,
  name: 'Kadıköy',
  code: 1421,
  slug: 'kadikoy',
};

describe('discovery location suggestions', () => {
  function setup() {
    const locations = {
      listProvinces: vi.fn().mockResolvedValue([province]),
      listDistricts: vi.fn().mockResolvedValue([district]),
    };
    const service = new DiscoveryLocationService(locations as unknown as LocationsRepository);
    return { service, locations };
  }

  it('resolves a Turkish city and district without an external geocoder', async () => {
    const { service, locations } = setup();
    expect(await service.resolve(40.985, 29.035)).toEqual({ province, district });
    expect(locations.listDistricts).toHaveBeenCalledWith(province.id);
  });

  it('returns no suggestion outside the supported boundaries', async () => {
    const { service, locations } = setup();
    expect(await service.resolve(52.52, 13.405)).toEqual({ province: null, district: null });
    expect(locations.listProvinces).not.toHaveBeenCalled();
  });

  it('keeps the city usable when district data cannot be matched', async () => {
    const { service, locations } = setup();
    locations.listDistricts.mockResolvedValue([]);
    expect(await service.resolve(40.985, 29.035)).toEqual({ province, district: null });
  });

  it('does not invent database identifiers for unmatched cities', async () => {
    const { service, locations } = setup();
    locations.listProvinces.mockResolvedValue([]);
    expect(await service.resolve(40.985, 29.035)).toEqual({ province: null, district: null });
    expect(locations.listDistricts).not.toHaveBeenCalled();
  });

  it('respects polygon holes and disjoint islands', () => {
    const boundary = {
      name: 'test',
      box: [0, 0, 12, 12],
      polygons: [
        [
          [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
            [0, 0],
          ],
          [
            [4, 4],
            [6, 4],
            [6, 6],
            [4, 6],
            [4, 4],
          ],
        ],
        [
          [
            [11, 11],
            [12, 11],
            [12, 12],
            [11, 12],
            [11, 11],
          ],
        ],
      ],
    };
    expect(contains(boundary, 1, 1)).toBe(true);
    expect(contains(boundary, 5, 5)).toBe(false);
    expect(contains(boundary, 11.5, 11.5)).toBe(true);
    expect(contains(boundary, 11, 1)).toBe(false);
    expect(contains(boundary, 20, 20)).toBe(false);
  });
});
