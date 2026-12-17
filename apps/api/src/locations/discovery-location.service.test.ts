import { describe, expect, it, vi } from 'vitest';
import {
  contains,
  DiscoveryLocationService,
  matchesBusinessDistrict,
} from './discovery-location.service.js';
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

  it('uses the same center district for discovery and the map camera', async () => {
    const { service, locations } = setup();
    const city = { ...province, name: 'Amasya' };
    const central = { ...district, name: 'Merkez' };
    locations.listProvinces.mockResolvedValue([city]);
    locations.listDistricts.mockResolvedValue([central]);
    expect(await service.resolve(40.6511, 35.8163)).toEqual({ province: city, district: central });
    expect(service.center('Amasya', 'Merkez')).not.toEqual(service.center('Amasya', 'unknown'));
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
describe('public business pins', () => {
  it.each([
    ['Amasya', 'Merkez', 40.6511, 35.8163],
    ['Amasya', 'Merzifon', 40.92955, 35.47353],
    ['Karabük', 'Merkez', 41.0572, 32.62067],
    ['Bilecik', 'Merkez', 40.15352, 29.93847],
    ['Afyonkarahisar', 'Merkez', 38.8745, 30.47212],
    ['Rize', 'Merkez', 40.84836, 40.6302],
    ['Giresun', 'Merkez', 40.82867, 38.38647],
    ['Ardahan', 'Merkez', 41.06866, 42.6801],
    ['Kütahya', 'Gediz', 38.94388, 29.48956],
    ['İstanbul', 'Adalar', 40.86623, 29.12546],
    ['Çanakkale', 'Gökçeada', 40.1328, 25.83024],
    ['Kırıkkale', 'Karakeçili', 39.60352, 33.37642],
    ['Denizli', 'Merkezefendi', 37.78208, 29.00047],
    ['Mersin', 'Akdeniz', 36.81673, 34.72141],
  ] as const)('matches the registered district in %s / %s', (city, name, latitude, longitude) => {
    expect(matchesBusinessDistrict({ latitude, longitude }, city, name)).toBe(true);
  });
  it('still requires both polygons, including similarly named districts', () => {
    const point = { latitude: 40.6511, longitude: 35.8163 };
    expect(matchesBusinessDistrict(point, 'Amasya', 'Merzifon')).toBe(false);
    expect(matchesBusinessDistrict(point, 'Tokat', 'Merkez')).toBe(false);
    expect(
      matchesBusinessDistrict({ latitude: 40.92955, longitude: 35.47353 }, 'Amasya', 'Merkez'),
    ).toBe(false);
    expect(
      matchesBusinessDistrict({ latitude: 38.94388, longitude: 29.48956 }, 'Kütahya', 'Merkez'),
    ).toBe(false);
    expect(
      matchesBusinessDistrict({ latitude: 37.78208, longitude: 29.00047 }, 'Denizli', 'Merkez'),
    ).toBe(false);
  });
});
