import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  AdminAssignCommunityRoleRequest,
  CommunityApplication,
  CommunityApplicationDecisionRequest,
  CommunityApplicationsQuery,
  CommunityAssignment,
  CreateCommunityApplicationRequest,
} from '@sosyospark/contracts';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { SystemMessagesService } from '../system-messages/system-messages.service.js';
import {
  GovernanceRepository,
  type CommunityApplicationRow,
  type CommunityAssignmentRow,
} from './governance.repository.js';

@Injectable()
export class GovernanceService {
  constructor(
    @Inject(GovernanceRepository) private readonly governance: GovernanceRepository,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(SystemMessagesService) private readonly messages: SystemMessagesService,
  ) {}

  async apply(
    scope: ViewerScope,
    accountKind: string,
    accountStatus: string,
    input: CreateCommunityApplicationRequest,
  ): Promise<CommunityApplication> {
    if (accountKind !== 'member' || accountStatus !== 'active') {
      throw governanceError('COMMUNITY_APPLY_FORBIDDEN', HttpStatus.FORBIDDEN, 'Not allowed');
    }
    await this.moderation.assertMutationAllowed(scope.userId, 'event_creation');

    let groupId: string | null = null;
    let provinceId: string | null = null;
    let districtId: string | null = null;

    if (input.role === 'group_representative') {
      const group = await this.governance.resolveGroupBySlug(input.groupSlug ?? '');
      if (!group || group.status !== 'active') {
        throw governanceError('COMMUNITY_GROUP_NOT_FOUND', HttpStatus.NOT_FOUND, 'Group not found');
      }
      const membership = await this.governance.activeGroupMembership(scope.userId, group.id);
      if (!membership) {
        throw governanceError(
          'COMMUNITY_GROUP_MEMBERSHIP_REQUIRED',
          HttpStatus.FORBIDDEN,
          'Group membership required',
        );
      }
      groupId = group.id;
    } else if (input.role === 'province_representative') {
      if (input.provinceId !== scope.provinceId) {
        throw governanceError(
          'COMMUNITY_SCOPE_MISMATCH',
          HttpStatus.FORBIDDEN,
          'Province does not match viewer location',
        );
      }
      provinceId = scope.provinceId;
    } else {
      if (input.provinceId !== scope.provinceId || input.districtId !== scope.districtId) {
        throw governanceError(
          'COMMUNITY_SCOPE_MISMATCH',
          HttpStatus.FORBIDDEN,
          'District does not match viewer location',
        );
      }
      provinceId = scope.provinceId;
      districtId = scope.districtId;
    }

    const existingRole = await this.governance.findActiveAssignment({
      userId: scope.userId,
      role: input.role,
      groupId,
      provinceId,
      districtId,
    });
    if (existingRole) {
      throw governanceError(
        'COMMUNITY_ALREADY_ASSIGNED',
        HttpStatus.CONFLICT,
        'Role already assigned',
      );
    }
    const duplicate = await this.governance.findPendingDuplicate({
      userId: scope.userId,
      role: input.role,
      groupId,
      provinceId,
      districtId,
    });
    if (duplicate) {
      throw governanceError(
        'COMMUNITY_APPLICATION_DUPLICATE',
        HttpStatus.CONFLICT,
        'Pending application already exists',
      );
    }

    const publicId = await this.governance.createApplication({
      userId: scope.userId,
      role: input.role,
      groupId,
      provinceId,
      districtId,
      statement: input.statement.trim(),
      experience: input.experience?.trim() || null,
    });
    if (!publicId) throw new Error('Application was not created');
    const created = await this.governance.findApplicationByPublicId(publicId);
    if (!created) throw new Error('Application was not created');
    return toApplication(created);
  }

  async mine(userId: string, limit: number, cursor?: string) {
    const rows = await this.governance.listMine(userId, limit + 1, cursor);
    const page = rows.slice(0, limit);
    return {
      applications: page.map(toApplication),
      nextCursor: rows.length > limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async myAssignments(userId: string) {
    const rows = await this.governance.listAssignments(userId);
    return { assignments: rows.map(toAssignment) };
  }

  async adminList(scope: ViewerScope, query: CommunityApplicationsQuery) {
    this.assertAdmin(scope);
    const rows = await this.governance.listPendingForAdmin({
      limit: query.limit + 1,
      scope,
      ...(query.cursor ? { cursor: query.cursor } : {}),
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
    });
    const page = rows.slice(0, query.limit);
    return {
      applications: page.map(toApplication),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async approve(
    scope: ViewerScope,
    publicId: string,
    input: CommunityApplicationDecisionRequest,
  ): Promise<CommunityApplication> {
    this.assertAdmin(scope);
    const current = await this.governance.findApplicationForAdminByPublicId(publicId, scope);
    if (!current) throw notFound();
    this.assertRegionalAssignmentAllowed(scope, current.role, current.userId);
    const assigned = await this.governance.approveApplication({
      publicId,
      adminUserId: scope.userId,
      reason: input.reason?.trim() || null,
      now: new Date(),
    });
    if (!assigned) {
      throw governanceError(
        'COMMUNITY_APPLICATION_NOT_PENDING',
        HttpStatus.CONFLICT,
        'Application is not pending',
      );
    }
    await this.audit(scope.userId, 'community_role.approve', publicId, {
      role: current.role,
      userId: current.userId,
    });
    await this.messages.create({
      recipientUserId: current.userId,
      templateKey: 'community_role_approved',
      subject: 'Yönetici başvurun onaylandı',
      body:
        current.role === 'group_representative'
          ? 'Grup sözcüsü başvurun incelendi ve onaylandı.'
          : 'Yönetici başvurun onaylandı. Yönetim panelinden yalnız atandığın bölgeyi yönetebilirsin.',
      entityType: 'community_application',
      entityPublicId: publicId,
      ctaLabel: current.role === 'group_representative' ? 'Başvurularım' : 'Yönetim paneli',
      ctaPath: current.role === 'group_representative' ? '/yonetici-basvurulari' : '/yonetim',
    });
    const updated = await this.governance.findApplicationForAdminByPublicId(publicId, scope);
    if (!updated) throw notFound();
    return toApplication(updated);
  }

  async reject(
    scope: ViewerScope,
    publicId: string,
    input: CommunityApplicationDecisionRequest,
  ): Promise<CommunityApplication> {
    this.assertAdmin(scope);
    const reason = input.reason?.trim();
    if (!reason) {
      throw governanceError(
        'COMMUNITY_REJECT_REASON_REQUIRED',
        HttpStatus.BAD_REQUEST,
        'Reject reason is required',
      );
    }
    const current = await this.governance.findApplicationForAdminByPublicId(publicId, scope);
    if (!current) throw notFound();
    const rejected = await this.governance.rejectApplication({
      publicId,
      adminUserId: scope.userId,
      reason,
      now: new Date(),
    });
    if (!rejected) {
      throw governanceError(
        'COMMUNITY_APPLICATION_NOT_PENDING',
        HttpStatus.CONFLICT,
        'Application is not pending',
      );
    }
    await this.audit(scope.userId, 'community_role.reject', publicId, {
      role: current.role,
      userId: current.userId,
      reason,
    });
    await this.messages.create({
      recipientUserId: current.userId,
      templateKey: 'community_role_rejected',
      subject: 'Yönetici başvurun reddedildi',
      body: reason,
      entityType: 'community_application',
      entityPublicId: publicId,
      ctaLabel: 'Başvurularım',
      ctaPath: '/yonetici-basvurulari',
    });
    const updated = await this.governance.findApplicationForAdminByPublicId(publicId, scope);
    if (!updated) throw notFound();
    return toApplication(updated);
  }

  async adminAssign(scope: ViewerScope, input: AdminAssignCommunityRoleRequest): Promise<void> {
    this.assertAdmin(scope);
    this.assertRegionalAssignmentAllowed(scope, input.role, input.userId);
    if (input.userId === scope.userId) {
      throw governanceError(
        'COMMUNITY_SELF_ASSIGN_FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Cannot self-assign',
      );
    }
    let groupId: string | null = null;
    let provinceId: string | null = null;
    let districtId: string | null = null;
    let scopeTarget: { provinceId: string | null; districtId: string | null };
    if (input.role === 'group_representative') {
      const group = await this.governance.resolveGroupBySlug(input.groupSlug ?? '');
      if (!group)
        throw governanceError('COMMUNITY_GROUP_NOT_FOUND', HttpStatus.NOT_FOUND, 'Group not found');
      groupId = group.id;
      scopeTarget = { provinceId: group.provinceId, districtId: group.districtId };
    } else if (input.role === 'province_representative') {
      provinceId = input.provinceId ?? null;
      scopeTarget = { provinceId, districtId: null };
    } else {
      provinceId = input.provinceId ?? null;
      districtId = input.districtId ?? null;
      scopeTarget = { provinceId, districtId };
    }
    this.assertAssignmentWithinScope(scope, scopeTarget);
    const existing = await this.governance.findActiveAssignment({
      userId: input.userId,
      role: input.role,
      groupId,
      provinceId,
      districtId,
    });
    if (existing) {
      throw governanceError(
        'COMMUNITY_ALREADY_ASSIGNED',
        HttpStatus.CONFLICT,
        'Role already assigned',
      );
    }
    const publicId = await this.governance.assignRole({
      userId: input.userId,
      adminUserId: scope.userId,
      role: input.role,
      groupId,
      provinceId,
      districtId,
      now: new Date(),
    });
    if (!publicId) throw new Error('Assignment failed');
    await this.audit(scope.userId, 'community_role.assign', publicId, {
      role: input.role,
      userId: input.userId,
    });
    await this.messages.create({
      recipientUserId: input.userId,
      templateKey: 'community_role_approved',
      subject: 'Topluluk yöneticisi rolü atandı',
      body: 'Sana bir topluluk yöneticisi rolü atandı.',
      entityType: 'community_assignment',
      entityPublicId: publicId,
    });
  }

  async pendingCount() {
    return this.governance.countPendingApplications();
  }

  private assertRegionalAssignmentAllowed(
    scope: ViewerScope,
    role: CommunityApplication['role'],
    userId: string,
  ) {
    if (role === 'group_representative') return;
    if (scope.platformRole !== 'super_admin') {
      throw governanceError('SUPER_ADMIN_ONLY', HttpStatus.FORBIDDEN, 'Super admin required');
    }
    if (scope.userId === userId) {
      throw governanceError(
        'COMMUNITY_SELF_ASSIGN_FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Cannot self-assign',
      );
    }
  }

  private assertAdmin(scope: ViewerScope) {
    if (scope.platformRole === 'standard_user') {
      throw governanceError('COMMUNITY_ADMIN_REQUIRED', HttpStatus.FORBIDDEN, 'Admin required');
    }
  }

  private assertAssignmentWithinScope(
    scope: ViewerScope,
    target: { provinceId: string | null; districtId: string | null },
  ) {
    if (scope.platformRole === 'super_admin') return;
    if (scope.platformRole === 'province_admin') {
      if (!scope.adminProvinceId || target.provinceId !== scope.adminProvinceId) {
        throw governanceError('COMMUNITY_SCOPE_MISMATCH', HttpStatus.FORBIDDEN, 'Out of scope');
      }
      return;
    }
    if (scope.platformRole === 'district_admin') {
      if (
        !scope.adminProvinceId ||
        !scope.adminDistrictId ||
        target.provinceId !== scope.adminProvinceId ||
        target.districtId !== scope.adminDistrictId
      ) {
        throw governanceError('COMMUNITY_SCOPE_MISMATCH', HttpStatus.FORBIDDEN, 'Out of scope');
      }
      return;
    }
    throw governanceError('COMMUNITY_ADMIN_REQUIRED', HttpStatus.FORBIDDEN, 'Admin required');
  }

  private async audit(
    actorUserId: string,
    action: string,
    targetPublicId: string,
    metadata: Record<string, unknown>,
  ) {
    await this.governance.insertAudit(actorUserId, action, targetPublicId, metadata);
  }
}

function toApplication(row: CommunityApplicationRow): CommunityApplication {
  const last = row.hideLastName ? '' : ` ${row.lastName}`;
  return {
    publicId: row.publicId,
    role: row.role,
    status: row.status,
    statement: row.statement,
    experience: row.experience,
    group:
      row.groupPublicId && row.groupSlug && row.groupName
        ? { publicId: row.groupPublicId, slug: row.groupSlug, name: row.groupName }
        : null,
    province:
      row.provinceId && row.provinceName && row.provinceSlug
        ? { id: row.provinceId, name: row.provinceName, slug: row.provinceSlug }
        : null,
    district:
      row.districtId && row.districtName && row.districtSlug
        ? { id: row.districtId, name: row.districtName, slug: row.districtSlug }
        : null,
    reviewReason: row.reviewReason,
    createdAt: iso(row.createdAt),
    decidedAt: row.decidedAt ? iso(row.decidedAt) : null,
    applicant: {
      userId: row.userId,
      username: row.username,
      displayName: `${row.firstName}${last}`.trim(),
      avatarKey: row.avatarKey,
      accountStatus: row.accountStatus,
      provinceName: row.applicantProvinceName,
      districtName: row.applicantDistrictName,
    },
  };
}

function toAssignment(row: CommunityAssignmentRow): CommunityAssignment {
  return {
    publicId: row.publicId,
    role: row.role,
    group:
      row.groupPublicId && row.groupSlug && row.groupName
        ? { publicId: row.groupPublicId, slug: row.groupSlug, name: row.groupName }
        : null,
    province:
      row.provinceId && row.provinceName && row.provinceSlug
        ? { id: row.provinceId, name: row.provinceName, slug: row.provinceSlug }
        : null,
    district:
      row.districtId && row.districtName && row.districtSlug
        ? { id: row.districtId, name: row.districtName, slug: row.districtSlug }
        : null,
    createdAt: iso(row.createdAt),
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function notFound() {
  return governanceError('COMMUNITY_APPLICATION_NOT_FOUND', HttpStatus.NOT_FOUND, 'Not found');
}

function governanceError(code: string, status: HttpStatus, message: string) {
  return new HttpException({ code, message }, status);
}
