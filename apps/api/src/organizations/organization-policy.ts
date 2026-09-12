import type { OrganizationMembershipRole, OrganizationStatus } from '@sosyospark/contracts';
import type { ViewerScope } from '../locations/viewer-scope.js';

export interface OrganizationScopedResource {
  provinceId: string;
  districtId: string;
}

export function canAdminModerateOrganization(
  scope: ViewerScope,
  resource: OrganizationScopedResource,
): boolean {
  if (scope.platformRole === 'super_admin') return true;
  if (scope.platformRole === 'province_admin') return scope.adminProvinceId === resource.provinceId;
  if (scope.platformRole === 'district_admin') {
    return (
      scope.adminProvinceId === resource.provinceId && scope.adminDistrictId === resource.districtId
    );
  }
  return false;
}

export function canManageOrganization(role: OrganizationMembershipRole | null): boolean {
  return role === 'owner' || role === 'admin';
}

export function canRedeemCampaign(role: OrganizationMembershipRole | null): boolean {
  return role === 'owner' || role === 'admin' || role === 'staff';
}

export function canManageCampaigns(role: OrganizationMembershipRole | null): boolean {
  return role === 'owner' || role === 'admin';
}

export function canManageMembers(role: OrganizationMembershipRole | null): boolean {
  return role === 'owner' || role === 'admin';
}

export function canUploadDocuments(role: OrganizationMembershipRole | null): boolean {
  return role === 'owner' || role === 'admin';
}

export function canSubmitOrganization(role: OrganizationMembershipRole | null): boolean {
  return role === 'owner';
}

export function editableStatus(status: OrganizationStatus): boolean {
  return status === 'draft' || status === 'rejected' || status === 'changes_requested';
}

export function canAssignMemberRole(params: {
  actorRole: OrganizationMembershipRole | null;
  nextRole: OrganizationMembershipRole;
}): boolean {
  if (params.nextRole === 'owner') return false;
  if (params.actorRole === 'owner') return true;
  return params.actorRole === 'admin' && params.nextRole === 'staff';
}
