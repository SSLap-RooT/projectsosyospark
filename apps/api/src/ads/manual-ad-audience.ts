import { acceptsAds } from '../premium/entitlements.js';
import type { DatabaseClient } from '@sosyospark/database';
import type { ViewerScope } from '../locations/viewer-scope.js';

// All manual-ad queries use alias a so the delivery, image and placement rules agree.
export function manualAdAudience(sql: DatabaseClient['sql'], scope: ViewerScope) {
  return sql`${acceptsAds(sql, scope.userId)} and (
    (a.target_scope = 'province' and a.province_id = ${scope.provinceId})
    or (a.target_scope = 'district' and a.province_id = ${scope.provinceId} and a.district_id = ${scope.districtId})
    or (a.target_scope = 'custom' and a.target_provinces::jsonb ? ${scope.provinceSlug})
  )`;
}
