import { describe, expect, it } from 'vitest';
import { LocationPolicyService } from './location-policy.service.js';
import type { ViewerScope } from './viewer-scope.js';

const scope: ViewerScope = {
  userId: 'user-1',
  provinceId: 'antalya',
  districtId: 'muratpasa',
  provinceSlug: 'antalya',
  districtSlug: 'muratpasa',
  locationChangedAt: new Date('2026-01-01T00:00:00.000Z'),
  nextLocationChangeAt: new Date('2026-01-31T00:00:00.000Z'),
  platformRole: 'standard_user',
  adminProvinceId: null,
  adminDistrictId: null,
};

describe('LocationPolicyService', () => {
  const policy = new LocationPolicyService();

  it('allows province scoped content across districts in the same province', () => {
    expect(
      policy.canView(scope, {
        geoScope: 'province',
        provinceId: 'antalya',
      }),
    ).toBe(true);
  });

  it('allows only the viewer district for district scoped content', () => {
    expect(
      policy.canView(scope, {
        geoScope: 'district',
        provinceId: 'antalya',
        districtId: 'muratpasa',
      }),
    ).toBe(true);
    expect(
      policy.canView(scope, {
        geoScope: 'district',
        provinceId: 'antalya',
        districtId: 'kepez',
      }),
    ).toBe(false);
  });

  it('rejects another province for standard users', () => {
    expect(
      policy.canView(scope, {
        geoScope: 'province',
        provinceId: 'izmir',
      }),
    ).toBe(false);
  });
});
