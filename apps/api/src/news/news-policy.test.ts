import { describe, expect, it } from 'vitest';
import { canReviewNews, validNewsMedia } from './news-policy.js';
import type { ViewerScope } from '../locations/viewer-scope.js';

const news = { authorUserId: 'author', provinceId: 'province', districtId: 'district' };
const scope = (role: ViewerScope['platformRole'], extra = {}) =>
  ({
    userId: 'reviewer',
    platformRole: role,
    adminProvinceId: 'province',
    adminDistrictId: 'district',
    ...extra,
  }) as ViewerScope;

describe('local news policies', () => {
  it('never permits self approval, including super admins', () => {
    expect(canReviewNews(scope('super_admin', { userId: 'author' }), news)).toBe(false);
  });
  it('enforces province and district assignments', () => {
    expect(canReviewNews(scope('standard_user'), news)).toBe(false);
    expect(canReviewNews(scope('province_admin'), news)).toBe(true);
    expect(canReviewNews(scope('province_admin', { adminProvinceId: 'other' }), news)).toBe(false);
    expect(canReviewNews(scope('district_admin'), news)).toBe(true);
    expect(canReviewNews(scope('district_admin', { adminDistrictId: 'other' }), news)).toBe(false);
    expect(canReviewNews(scope('super_admin'), news)).toBe(true);
  });
  it('requires text with images or exactly one server-verified audio video', () => {
    expect(validNewsMedia('', [{ media_type: 'image', has_audio: null }])).toBe(false);
    expect(validNewsMedia('Report', [{ media_type: 'image', has_audio: null }])).toBe(true);
    expect(validNewsMedia('', [{ media_type: 'video', has_audio: true }])).toBe(true);
    expect(validNewsMedia('Report', [{ media_type: 'video', has_audio: null }])).toBe(false);
    expect(validNewsMedia('Report', [{ media_type: 'video', has_audio: false }])).toBe(false);
    expect(
      validNewsMedia('Report', [
        { media_type: 'video', has_audio: true },
        { media_type: 'image', has_audio: null },
      ]),
    ).toBe(false);
    expect(validNewsMedia('Report', [])).toBe(false);
  });
});
