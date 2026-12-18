import { describe, expect, it } from 'vitest';
import { canApproveOwnNews, canReviewNews, validNewsMedia } from './news-policy.js';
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
  it('limits the author exception to super admin approval without general self moderation', () => {
    for (const role of [
      'standard_user',
      'district_admin',
      'province_admin',
      'super_admin',
    ] as const) {
      const author = scope(role, { userId: 'author' });
      expect(canReviewNews(author, news)).toBe(false);
      expect(canApproveOwnNews(author, news.authorUserId)).toBe(role === 'super_admin');
    }
    expect(canApproveOwnNews(scope('super_admin'), news.authorUserId)).toBe(false);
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
