export interface ViewerScope {
  readonly userId: string;
  readonly provinceId: string;
  readonly districtId: string;
  readonly provinceSlug: string;
  readonly districtSlug: string;
  readonly locationChangedAt: Date;
  readonly nextLocationChangeAt: Date;
  readonly platformRole: 'standard_user' | 'super_admin' | 'province_admin' | 'district_admin';
  readonly adminProvinceId: string | null;
  readonly adminDistrictId: string | null;
}

export type GeoScopedResource =
  | {
      readonly geoScope: 'province';
      readonly provinceId: string;
      readonly districtId?: string | null;
    }
  | {
      readonly geoScope: 'district';
      readonly provinceId: string;
      readonly districtId: string;
    };

export function canViewGeoScopedResource(scope: ViewerScope, resource: GeoScopedResource): boolean {
  if (scope.platformRole === 'super_admin') {
    return true;
  }

  if (resource.provinceId !== scope.provinceId) {
    return false;
  }

  if (resource.geoScope === 'province') {
    return true;
  }

  return resource.districtId === scope.districtId;
}
