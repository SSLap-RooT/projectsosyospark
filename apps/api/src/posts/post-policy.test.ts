import { describe, expect, it } from 'vitest';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { canAdminModeratePost } from './post-policy.js';

const baseScope: ViewerScope = {
  userId: 'viewer',
  provinceId: 'viewer-province',
  districtId: 'viewer-district',
  provinceSlug: 'viewer-province',
  districtSlug: 'viewer-district',
  locationChangedAt: new Date(0),
  nextLocationChangeAt: new Date(0),
  platformRole: 'standard_user',
  adminProvinceId: null,
  adminDistrictId: null,
};

describe('post moderation policy', () => {
  it('allows super admins globally and rejects standard users', () => {
    const post = { scope: 'province' as const, provinceId: 'other', districtId: null };
    expect(canAdminModeratePost({ ...baseScope, platformRole: 'super_admin' }, post)).toBe(true);
    expect(canAdminModeratePost(baseScope, post)).toBe(false);
  });

  it('limits province and district admins to their assigned content scope', () => {
    const provinceAdmin = {
      ...baseScope,
      platformRole: 'province_admin' as const,
      adminProvinceId: 'antalya',
    };
    const districtAdmin = {
      ...baseScope,
      platformRole: 'district_admin' as const,
      adminProvinceId: 'antalya',
      adminDistrictId: 'muratpasa',
    };

    expect(
      canAdminModeratePost(provinceAdmin, {
        scope: 'district',
        provinceId: 'antalya',
        districtId: 'kepez',
      }),
    ).toBe(true);
    expect(
      canAdminModeratePost(provinceAdmin, {
        scope: 'district',
        provinceId: 'izmir',
        districtId: 'konak',
      }),
    ).toBe(false);
    expect(
      canAdminModeratePost(districtAdmin, {
        scope: 'district',
        provinceId: 'antalya',
        districtId: 'muratpasa',
      }),
    ).toBe(true);
    expect(
      canAdminModeratePost(districtAdmin, {
        scope: 'province',
        provinceId: 'antalya',
        districtId: null,
      }),
    ).toBe(false);
  });
});
