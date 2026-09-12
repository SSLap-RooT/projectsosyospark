import type { GroupMembershipRole, GroupStatus } from '@sosyospark/contracts';
import type { ViewerScope } from '../locations/viewer-scope.js';

export interface GroupPolicySubject {
  readonly viewerUserId: string;
  readonly membershipRole: GroupMembershipRole | null;
}

export interface GroupPolicyResource {
  readonly creatorUserId: string;
  readonly scope: 'province' | 'district';
  readonly provinceId: string;
  readonly districtId: string | null;
  readonly status: GroupStatus;
}

export function canAdminModerateGroup(scope: ViewerScope, group: GroupPolicyResource): boolean {
  if (scope.platformRole === 'super_admin') {
    return true;
  }
  if (scope.platformRole === 'province_admin') {
    return scope.adminProvinceId === group.provinceId;
  }
  if (scope.platformRole === 'district_admin') {
    return (
      group.scope === 'district' &&
      scope.adminProvinceId === group.provinceId &&
      scope.adminDistrictId === group.districtId
    );
  }
  return false;
}

export function canEditGroup(subject: GroupPolicySubject): boolean {
  return subject.membershipRole === 'owner' || subject.membershipRole === 'admin';
}

export function canManageMembers(subject: GroupPolicySubject): boolean {
  return subject.membershipRole === 'owner' || subject.membershipRole === 'admin';
}

export function canModeratePosts(subject: GroupPolicySubject): boolean {
  return (
    subject.membershipRole === 'owner' ||
    subject.membershipRole === 'admin' ||
    subject.membershipRole === 'moderator'
  );
}

export function canAccessGroupManagement(subject: GroupPolicySubject): boolean {
  return canModeratePosts(subject);
}

export function canSubmitGroup(subject: GroupPolicySubject, group: GroupPolicyResource): boolean {
  return (
    subject.membershipRole === 'owner' &&
    ['draft', 'rejected', 'changes_requested'].includes(group.status)
  );
}

export function canChangeMemberRole(params: {
  actorRole: GroupMembershipRole | null;
  targetRole: GroupMembershipRole;
  nextRole: GroupMembershipRole;
}): boolean {
  if (params.actorRole === 'owner') {
    return true;
  }
  if (params.actorRole !== 'admin') {
    return false;
  }
  return params.targetRole !== 'owner' && params.nextRole !== 'owner';
}

export function canRemoveMember(params: {
  actorRole: GroupMembershipRole | null;
  targetRole: GroupMembershipRole;
}): boolean {
  if (params.actorRole === 'owner') {
    return true;
  }
  if (params.actorRole !== 'admin') {
    return false;
  }
  return params.targetRole !== 'owner';
}

export function canBanMember(params: {
  actorRole: GroupMembershipRole | null;
  targetRole: GroupMembershipRole;
  isSelf: boolean;
}): boolean {
  if (params.isSelf) {
    return false;
  }
  if (params.targetRole === 'owner') {
    return false;
  }
  return params.actorRole === 'owner' || params.actorRole === 'admin';
}
