import type { ViewerScope } from '../locations/viewer-scope.js';

export const NEWS_DAILY_LIMIT = 2;
export const REPORTER_THRESHOLD = 10;

export function canApproveOwnNews(scope: ViewerScope, authorUserId: string): boolean {
  return scope.platformRole === 'super_admin' && scope.userId === authorUserId;
}

/** The news source district is retained for district-admin review, not audience filtering. */
export function canReviewNews(
  scope: ViewerScope,
  news: {
    authorUserId: string;
    provinceId: string;
    districtId: string;
  },
): boolean {
  if (scope.userId === news.authorUserId) return false;
  if (scope.platformRole === 'super_admin') return true;
  if (scope.adminProvinceId !== news.provinceId) return false;
  return (
    scope.platformRole === 'province_admin' ||
    (scope.platformRole === 'district_admin' && scope.adminDistrictId === news.districtId)
  );
}

export function validNewsMedia(
  body: string,
  media: readonly {
    media_type: string;
    has_audio: boolean | null;
  }[],
): boolean {
  if (!media.length || media.length > 4) return false;
  const videos = media.filter((item) => item.media_type === 'video');
  if (videos.length) return media.length === 1 && videos[0]?.has_audio === true;
  return body.trim().length > 0 && media.every((item) => item.media_type === 'image');
}
