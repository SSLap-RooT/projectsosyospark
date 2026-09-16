import type { ViewerScope } from '../locations/viewer-scope.js';

export interface PostPolicyResource {
  readonly provinceId: string;
  readonly districtId: string | null;
  readonly scope: 'province' | 'district';
}

export function canAdminModeratePost(
  viewer: ViewerScope,
  post: PostPolicyResource,
): boolean {
  if (viewer.platformRole === 'super_admin') return true;
  if (viewer.platformRole === 'province_admin') {
    return viewer.adminProvinceId === post.provinceId;
  }
  return (
    viewer.platformRole === 'district_admin' &&
    post.scope === 'district' &&
    viewer.adminProvinceId === post.provinceId &&
    viewer.adminDistrictId === post.districtId
  );
}