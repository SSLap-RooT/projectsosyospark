import { Injectable } from '@nestjs/common';
import type { ViewerScope, GeoScopedResource } from './viewer-scope.js';
import { canViewGeoScopedResource } from './viewer-scope.js';

@Injectable()
export class LocationPolicyService {
  canView(scope: ViewerScope, resource: GeoScopedResource): boolean {
    return canViewGeoScopedResource(scope, resource);
  }

  filterVisible<T extends GeoScopedResource>(scope: ViewerScope, resources: readonly T[]): T[] {
    return resources.filter((resource) => this.canView(scope, resource));
  }
}
