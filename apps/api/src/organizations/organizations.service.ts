import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type {
  AcceptOrganizationInvitationRequest,
  CreateOrganizationInvitationRequest,
  CreateOrganizationProfileRequest,
  CreateOrganizationRequest,
  OrganizationDecisionRequest,
  OrganizationDocument,
  OrganizationInvitation,
  OrganizationManage,
  OrganizationMember,
  OrganizationStatus,
  OrganizationType,
  OrganizationsCursorQuery,
  PublicOrganizationProfile,
  UpdateOrganizationMemberRoleRequest,
  UpdateOrganizationProfileRequest,
  UpdateOrganizationRequest,
  UploadOrganizationDocumentRequest,
  BusinessFacilities,
} from '@sosyospark/contracts';
import { slugifyLocationName } from '@sosyospark/database';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { validateAndCleanImage } from '../posts/image-safety.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { SystemMessagesService } from '../system-messages/system-messages.service.js';
import { API_ENV } from '../tokens.js';
import { normalizeEmail } from '../auth/lib/normalize-email.js';
import { validateOrganizationDocument } from './document-safety.js';
import {
  canAdminModerateOrganization,
  canAssignMemberRole,
  canManageMembers,
  canManageOrganization,
  canSubmitOrganization,
  canUploadDocuments,
  editableStatus,
} from './organization-policy.js';
import {
  OrganizationsRepository,
  type OrganizationDocumentRow,
  type OrganizationInvitationRow,
  type OrganizationMemberRow,
  type OrganizationProfileRow,
} from './organizations.repository.js';

type InternalOrganizationManage = Omit<OrganizationManage, 'profiles'> & {
  profiles: (OrganizationManage['profiles'][number] & { id: string })[];
};

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(OrganizationsRepository) private readonly organizations: OrganizationsRepository,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(SystemMessagesService) private readonly systemMessages: SystemMessagesService,
  ) {}

  async create(userId: string, input: CreateOrganizationRequest): Promise<OrganizationManage> {
    const accountKind = await this.organizations.accountKindForUser(userId);
    if (accountKind === 'business' || accountKind === 'institution') {
      throw organizationError('ACCOUNT_KIND_FORBIDDEN', HttpStatus.FORBIDDEN);
    }
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    await this.requireDistrict(input.provinceId, input.districtId);
    const publicId = await this.organizations.createOrganization({
      ownerUserId: userId,
      type: input.type,
      legalName: input.legalName,
      registrationNumber: input.registrationNumber ?? null,
      taxNumberHash: input.taxNumber ? hashTaxNumber(input.taxNumber) : null,
      slug: `${slugifyLocationName(input.displayName)}-${randomUUID().slice(0, 8)}`,
      displayName: input.displayName,
      description: input.description ?? null,
      provinceId: input.provinceId,
      districtId: input.districtId,
      addressText: input.addressText ?? null,
      publicPhone: input.publicPhone ?? null,
      publicEmail: input.publicEmail ?? null,
      websiteUrl: input.websiteUrl ?? null,
      now: new Date(),
    });
    return this.mustManage(publicId, userId);
  }

  async list(scope: ViewerScope, input: OrganizationsCursorQuery) {
    const params: { limit: number; cursor?: string; type?: OrganizationType } = {
      limit: input.limit + 1,
    };
    if (input.cursor) params.cursor = input.cursor;
    if (input.type) params.type = input.type;
    const rows = await this.organizations.listVisible(scope, params);
    return pagePublic(rows, input.limit);
  }

  async getVisibleByPublicIds(
    scope: ViewerScope,
    publicIds: readonly string[],
  ): Promise<PublicOrganizationProfile[]> {
    const rows = await this.organizations.findVisibleByPublicIds(scope, publicIds);
    return rows.map((row) => toPublic(row));
  }

  async following(scope: ViewerScope, input: OrganizationsCursorQuery) {
    const rows = await this.organizations.following(
      scope.userId,
      scope,
      input.limit + 1,
      input.cursor,
    );
    return pagePublic(rows, input.limit);
  }

  async get(scope: ViewerScope, slug: string): Promise<PublicOrganizationProfile | null> {
    const row = await this.organizations.findPublicBySlug(scope, slug);
    if (!row) return null;
    const facilities =
      row.type === 'business' ? await this.organizations.findFacilities(row.id) : null;
    return toPublic(row, [], toPublicFacilities(facilities, row.type === 'business'));
  }

  async mine(userId: string, input: OrganizationsCursorQuery) {
    const rows = await this.organizations.listMine(userId, input.limit + 1, input.cursor);
    const page = rows.slice(0, input.limit);
    return {
      organizations: groupManage(page),
      nextCursor: rows.length > input.limit ? (page.at(-1)?.organizationPublicId ?? null) : null,
    };
  }

  async manage(publicId: string, userId: string): Promise<OrganizationManage> {
    return this.mustManage(publicId, userId);
  }

  async update(publicId: string, userId: string, input: UpdateOrganizationRequest) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.mustManage(publicId, userId);
    const role = manage.profiles[0]?.viewerRole ?? null;
    if (!canManageOrganization(role) || !editableStatus(manage.status)) throw notFound();
    const values: {
      legalName?: string;
      registrationNumber?: string | null;
      taxNumberHash?: string | null;
    } = {};
    if (input.legalName !== undefined) values.legalName = input.legalName;
    if (input.registrationNumber !== undefined)
      values.registrationNumber = input.registrationNumber;
    if (input.taxNumber !== undefined) values.taxNumberHash = hashTaxNumber(input.taxNumber);
    await this.organizations.updateOrganization(publicId, values, new Date());
    return this.mustManage(publicId, userId);
  }

  async createProfile(publicId: string, userId: string, input: CreateOrganizationProfileRequest) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    await this.requireDistrict(input.provinceId, input.districtId);
    const profilePublicId = await this.organizations.createProfile({
      organizationPublicId: publicId,
      actorUserId: userId,
      slug: `${slugifyLocationName(input.displayName)}-${randomUUID().slice(0, 8)}`,
      displayName: input.displayName,
      description: input.description ?? null,
      provinceId: input.provinceId,
      districtId: input.districtId,
      addressText: input.addressText ?? null,
      publicPhone: input.publicPhone ?? null,
      publicEmail: input.publicEmail ?? null,
      websiteUrl: input.websiteUrl ?? null,
      now: new Date(),
    });
    if (!profilePublicId)
      throw organizationError('ORGANIZATION_PROFILE_LIMIT', HttpStatus.BAD_REQUEST);
    return this.mustManage(publicId, userId);
  }

  async updateProfile(
    publicId: string,
    profilePublicId: string,
    userId: string,
    input: UpdateOrganizationProfileRequest,
  ) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.mustManage(publicId, userId);
    const profile = manage.profiles.find((item) => item.publicId === profilePublicId);
    if (!profile || !canManageOrganization(profile.viewerRole)) {
      throw notFound();
    }
    const active = profile.status === 'active' && manage.status === 'active';
    if (!active && !editableStatus(profile.status)) {
      throw notFound();
    }
    if (active && (input.provinceId || input.districtId)) {
      throw organizationError('ORGANIZATION_LOCATION_LOCKED', HttpStatus.BAD_REQUEST);
    }
    if (input.provinceId && input.districtId)
      await this.requireDistrict(input.provinceId, input.districtId);
    const values: {
      displayName?: string;
      description?: string | null;
      provinceId?: string;
      districtId?: string;
      addressText?: string | null;
      publicPhone?: string | null;
      publicEmail?: string | null;
      websiteUrl?: string | null;
    } = {};
    if (input.displayName !== undefined) values.displayName = input.displayName;
    if (input.description !== undefined) values.description = input.description;
    if (input.provinceId !== undefined) values.provinceId = input.provinceId;
    if (input.districtId !== undefined) values.districtId = input.districtId;
    if (input.addressText !== undefined) values.addressText = input.addressText;
    if (input.publicPhone !== undefined) values.publicPhone = input.publicPhone;
    if (input.publicEmail !== undefined) values.publicEmail = input.publicEmail;
    if (input.websiteUrl !== undefined) values.websiteUrl = input.websiteUrl;
    await this.organizations.updateProfile(publicId, profilePublicId, values, new Date());
    return this.mustManage(publicId, userId);
  }

  async submit(publicId: string, userId: string): Promise<OrganizationManage> {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.mustManage(publicId, userId);
    const role = manage.profiles[0]?.viewerRole ?? null;
    if (!canSubmitOrganization(role) || !editableStatus(manage.status)) throw notFound();
    const org = await this.organizations.organizationType(publicId);
    if (!org) throw notFound();
    const docs = await this.organizations.documents(publicId, userId);
    const required = org.type === 'business' ? 'tax_certificate' : 'official_authorization';
    if (
      !docs.some(
        (doc) => doc.documentType === required && ['pending', 'accepted'].includes(doc.status),
      )
    ) {
      throw organizationError('ORGANIZATION_REQUIRED_DOCUMENT_MISSING', HttpStatus.BAD_REQUEST);
    }
    const accountKind = await this.organizations.accountKindForUser(userId);
    if (accountKind !== 'member' && !manage.profiles[0]?.logoUrl) {
      throw organizationError('ORGANIZATION_LOGO_REQUIRED', HttpStatus.BAD_REQUEST);
    }
    await this.organizations.transition({
      organizationId: org.id,
      actorUserId: userId,
      toStatus: 'pending_approval',
      now: new Date(),
    });
    for (const profile of manage.profiles) {
      await this.organizations.transition({
        profileId: profile.id,
        actorUserId: userId,
        toStatus: 'pending_approval',
        now: new Date(),
      });
    }
    return this.mustManage(publicId, userId);
  }

  async submitProfile(publicId: string, profilePublicId: string, userId: string) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.mustManage(publicId, userId);
    const profile = manage.profiles.find((item) => item.publicId === profilePublicId);
    if (!profile || !canManageOrganization(profile.viewerRole) || !editableStatus(profile.status)) {
      throw notFound();
    }
    await this.organizations.transition({
      profileId: profile.id,
      actorUserId: userId,
      toStatus: 'pending_approval',
      now: new Date(),
    });
    return this.mustManage(publicId, userId);
  }

  async uploadLogo(
    publicId: string,
    userId: string,
    body: Buffer,
    contentType: string | undefined,
  ): Promise<OrganizationManage> {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.mustManage(publicId, userId);
    const role = manage.profiles[0]?.viewerRole ?? null;
    if (!canManageOrganization(role)) throw notFound();
    const declaredType = normalizeOrgImageContentType(contentType);
    if (!declaredType) {
      throw organizationError('ORGANIZATION_LOGO_UNSUPPORTED_TYPE', HttpStatus.BAD_REQUEST);
    }
    if (body.length === 0) {
      throw organizationError('ORGANIZATION_LOGO_EMPTY', HttpStatus.BAD_REQUEST);
    }
    if (body.length > ORGANIZATION_LOGO_MAX_BYTES) {
      throw organizationError('ORGANIZATION_LOGO_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    let safe: ReturnType<typeof validateAndCleanImage>;
    try {
      safe = validateAndCleanImage(body);
    } catch {
      throw organizationError('ORGANIZATION_LOGO_INVALID_IMAGE', HttpStatus.BAD_REQUEST);
    }
    if (safe.mimeType !== declaredType) {
      throw organizationError('ORGANIZATION_LOGO_CONTENT_TYPE_MISMATCH', HttpStatus.BAD_REQUEST);
    }
    const extension =
      safe.mimeType === 'image/png' ? 'png' : safe.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const key = this.storage.createOrganizationImageKey(publicId, 'logo', extension);
    const previous = await this.organizations.findLogoKey(publicId);
    await this.storage.putObject({ key, body: safe.buffer, mimeType: safe.mimeType });
    await this.organizations.updateLogoKey(publicId, key, new Date());
    if (previous && previous !== key) {
      await this.storage.deleteObject(previous).catch(() => undefined);
    }
    return this.mustManage(publicId, userId);
  }

  async logoContent(publicId: string, userId: string) {
    const manage = await this.mustManage(publicId, userId);
    if (!canManageOrganization(manage.profiles[0]?.viewerRole ?? null)) throw notFound();
    const logoKey = await this.organizations.findLogoKey(publicId);
    if (!logoKey) {
      throw organizationError('ORGANIZATION_LOGO_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(logoKey);
  }

  async uploadDocument(
    publicId: string,
    userId: string,
    meta: UploadOrganizationDocumentRequest,
    body: Buffer,
    contentType: string,
  ) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.mustManage(publicId, userId);
    const role = manage.profiles[0]?.viewerRole ?? null;
    if (!canUploadDocuments(role)) throw notFound();
    let safe: ReturnType<typeof validateOrganizationDocument>;
    try {
      safe = validateOrganizationDocument(
        body,
        contentType.toLowerCase(),
        this.env.ORGANIZATION_DOCUMENT_MAX_BYTES,
      );
    } catch (error) {
      throw organizationError(
        error instanceof Error ? error.message : 'ORGANIZATION_DOCUMENT_INVALID',
        HttpStatus.BAD_REQUEST,
      );
    }
    const extension =
      safe.mimeType === 'application/pdf' ? 'pdf' : safe.mimeType === 'image/png' ? 'png' : 'jpg';
    const key = this.storage.createOrganizationDocumentKey(publicId, extension);
    try {
      await this.storage.putObject({ key, body: safe.buffer, mimeType: safe.mimeType });
      const documentPublicId = await this.organizations.createDocument({
        organizationPublicId: publicId,
        profilePublicId: meta.profilePublicId ?? null,
        uploadedByUserId: userId,
        documentType: meta.documentType,
        storageKey: key,
        mimeType: safe.mimeType,
        sizeBytes: safe.sizeBytes,
        sha256: safe.sha256,
        now: new Date(),
      });
      if (!documentPublicId) throw notFound();
      return { documents: (await this.organizations.documents(publicId, userId)).map(toDocument) };
    } catch (error) {
      await this.storage.deleteObject(key).catch(() => undefined);
      throw error;
    }
  }

  async documents(publicId: string, userId: string) {
    return { documents: (await this.organizations.documents(publicId, userId)).map(toDocument) };
  }

  async documentContent(
    publicId: string,
    documentPublicId: string,
    userId: string,
    scope: ViewerScope,
  ) {
    const doc = await this.organizations.documentByPublicId(documentPublicId, userId);
    if (!doc || doc.organizationPublicId !== publicId) throw notFound();
    const canReadAsMember = doc.viewerRole === 'owner' || doc.viewerRole === 'admin';
    if (!canReadAsMember && !canAdminModerateOrganization(scope, doc)) throw notFound();
    return { document: toDocument(doc), object: await this.storage.getObject(doc.storageKey) };
  }

  async adminPending(scope: ViewerScope, input: OrganizationsCursorQuery) {
    const rows = await this.organizations.pendingForAdmin(
      scope,
      input.limit + 1,
      input.cursor,
      input.type,
    );
    const page = rows.slice(0, input.limit);
    return {
      organizations: groupManage(page),
      nextCursor: rows.length > input.limit ? (page.at(-1)?.organizationPublicId ?? null) : null,
    };
  }

  async adminActive(scope: ViewerScope, input: OrganizationsCursorQuery) {
    const rows = await this.organizations.activeForAdmin(
      scope,
      input.limit + 1,
      input.cursor,
      input.type,
    );
    const organizations = groupManage(rows);
    const page = organizations.slice(0, input.limit);
    return {
      organizations: page,
      nextCursor: organizations.length > input.limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async adminDecision(
    scope: ViewerScope,
    publicId: string,
    action: 'approve' | 'reject' | 'request-changes' | 'suspend' | 'close',
    input: OrganizationDecisionRequest,
  ) {
    const rows = await this.organizations.profilesForAdmin(publicId, scope.userId);
    if (rows.length === 0 || !rows.every((row) => canAdminModerateOrganization(scope, row))) {
      throw notFound();
    }
    const first = rows[0]!;
    const org = await this.organizations.organizationType(publicId);
    if (!org) throw notFound();
    const expectedStatus: OrganizationStatus =
      action === 'suspend' || action === 'close' ? 'active' : 'pending_approval';
    if (
      first.organizationStatus !== expectedStatus ||
      !rows.every((row) => row.status === expectedStatus)
    ) {
      throw notFound();
    }
    if (action === 'approve') {
      const ok = await this.organizations.requiredAcceptedDocumentExists(org.id, org.type);
      if (!ok)
        throw organizationError(
          'ORGANIZATION_REQUIRED_DOCUMENT_NOT_ACCEPTED',
          HttpStatus.BAD_REQUEST,
        );
    }
    const toStatus: OrganizationStatus =
      action === 'approve'
        ? 'active'
        : action === 'reject'
          ? 'rejected'
          : action === 'request-changes'
            ? 'changes_requested'
            : action === 'suspend'
              ? 'suspended'
              : 'closed';
    const orgTransition = {
      organizationId: first.organizationId,
      actorUserId: scope.userId,
      toStatus,
      now: new Date(),
    };
    if (input.reason) Object.assign(orgTransition, { reason: input.reason });
    await this.organizations.transition(orgTransition);
    for (const row of rows) {
      const profileTransition = {
        profileId: row.id,
        actorUserId: scope.userId,
        toStatus,
        now: new Date(),
      };
      if (input.reason) Object.assign(profileTransition, { reason: input.reason });
      await this.organizations.transition(profileTransition);
    }
    const message = organizationDecisionMessage(action, first.legalName, input.reason);
    if (message) {
      await this.systemMessages.create({
        recipientUserId: org.ownerUserId,
        templateKey: message.templateKey,
        subject: message.subject,
        body: message.body,
        entityType: 'organization',
        entityPublicId: publicId,
        ctaLabel: 'Başvuruyu gör',
        ctaPath: `/kuruluslarim/${publicId}/yonet`,
      });
    }
    return this.mustAdminManage(publicId, scope.userId);
  }

  async reviewDocument(
    scope: ViewerScope,
    publicId: string,
    action: 'accept' | 'reject',
    input: OrganizationDecisionRequest,
  ) {
    const doc = await this.organizations.documentByPublicId(publicId, scope.userId);
    if (!doc || !canAdminModerateOrganization(scope, doc)) throw notFound();
    await this.organizations.reviewDocument(
      publicId,
      scope.userId,
      action === 'accept' ? 'accepted' : 'rejected',
      input.reason ?? null,
      new Date(),
    );
    const updated = await this.organizations.documentByPublicId(publicId, scope.userId);
    if (!updated) throw notFound();
    return toDocument(updated);
  }

  async adminDocument(scope: ViewerScope, publicId: string) {
    const doc = await this.organizations.documentByPublicId(publicId, scope.userId);
    if (!doc || !canAdminModerateOrganization(scope, doc)) throw notFound();
    return toDocument(doc);
  }

  /**
   * Bir kuruluşun bütün belgelerini yöneticiye listeler.
   *
   * Onay ön koşulu kabul edilmiş bir `tax_certificate`/`official_authorization`
   * olduğu için yöneticinin belgeleri görüp karara bağlayabileceği bir yüzey
   * şarttır; aksi hâlde onay hiçbir zaman tamamlanamaz.
   */
  async adminDocuments(scope: ViewerScope, publicId: string) {
    const rows = await this.organizations.profilesForAdmin(publicId, scope.userId);
    if (rows.length === 0 || !rows.every((row) => canAdminModerateOrganization(scope, row))) {
      throw notFound();
    }
    const documents = await this.organizations.documentsForAdmin(publicId);
    return { documents: documents.map(toDocument) };
  }

  async adminDocumentContent(scope: ViewerScope, publicId: string) {
    const doc = await this.organizations.documentByPublicId(publicId, scope.userId);
    if (!doc || !canAdminModerateOrganization(scope, doc)) throw notFound();
    return { document: toDocument(doc), object: await this.storage.getObject(doc.storageKey) };
  }

  async adminLogoContent(scope: ViewerScope, publicId: string) {
    const rows = await this.organizations.profilesForAdmin(publicId, scope.userId);
    if (!rows.length || !rows.every((row) => canAdminModerateOrganization(scope, row))) {
      throw notFound();
    }
    const key = await this.organizations.findLogoKey(publicId);
    if (!key) throw organizationError('ORGANIZATION_LOGO_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(key);
  }

  async follow(scope: ViewerScope, slug: string) {
    if (!(await this.organizations.follow(scope, slug, new Date()))) throw notFound();
    return this.getOrThrow(scope, slug);
  }

  async unfollow(scope: ViewerScope, slug: string) {
    if (!(await this.organizations.unfollow(scope, slug))) throw notFound();
    return this.getOrThrow(scope, slug);
  }

  async members(publicId: string, userId: string) {
    return { members: (await this.organizations.members(publicId, userId)).map(toMember) };
  }

  async invite(publicId: string, userId: string, input: CreateOrganizationInvitationRequest) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const manage = await this.mustManage(publicId, userId);
    const role = manage.profiles[0]?.viewerRole ?? null;
    if (!canAssignMemberRole({ actorRole: role, nextRole: input.role })) throw notFound();
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
    const invitationPublicId = await this.organizations.createInvitation({
      publicId,
      profilePublicId: input.profilePublicId ?? null,
      actorUserId: userId,
      emailNormalized: normalizeEmail(input.email),
      role: input.role,
      tokenHash: hashOpaqueToken(token),
      expiresAt,
      now: new Date(),
    });
    if (!invitationPublicId) throw notFound();
    return this.invitations(publicId, userId, token);
  }

  async invitations(publicId: string, userId: string, freshToken?: string) {
    const rows = await this.organizations.invitations(publicId, userId);
    return {
      invitations: rows.map((row, index) =>
        toInvitation(row, index === 0 ? freshToken : undefined),
      ),
    };
  }

  async acceptInvitation(
    invitationPublicId: string,
    auth: { user: { id: string; email: string } },
    input: AcceptOrganizationInvitationRequest,
  ) {
    const ok = await this.organizations.acceptInvitation({
      invitationPublicId,
      tokenHash: hashOpaqueToken(input.token),
      userId: auth.user.id,
      emailNormalized: normalizeEmail(auth.user.email),
      now: new Date(),
    });
    if (!ok) throw notFound();
    return { ok: true as const };
  }

  async changeMemberRole(
    publicId: string,
    username: string,
    userId: string,
    input: UpdateOrganizationMemberRoleRequest,
  ) {
    const manage = await this.mustManage(publicId, userId);
    const role = manage.profiles[0]?.viewerRole ?? null;
    if (
      !canManageMembers(role) ||
      !canAssignMemberRole({ actorRole: role, nextRole: input.role })
    ) {
      throw notFound();
    }
    const ok = await this.organizations.setMemberRole(publicId, username, input.role, new Date());
    if (!ok) throw notFound();
    return this.members(publicId, userId);
  }

  async revokeMember(publicId: string, username: string, userId: string) {
    const manage = await this.mustManage(publicId, userId);
    if (!canManageMembers(manage.profiles[0]?.viewerRole ?? null)) throw notFound();
    const ok = await this.organizations.revokeMember(publicId, username, new Date());
    if (!ok) throw organizationError('ORGANIZATION_LAST_OWNER', HttpStatus.CONFLICT);
    return { ok: true as const };
  }

  private async getOrThrow(scope: ViewerScope, slug: string) {
    const org = await this.get(scope, slug);
    if (!org) throw notFound();
    return org;
  }

  private async mustManage(publicId: string, userId: string) {
    const rows = await this.organizations.profilesForManage(publicId, userId);
    if (rows.length === 0) throw notFound();
    return groupManage(rows)[0]!;
  }

  private async mustAdminManage(publicId: string, userId: string) {
    const rows = await this.organizations.profilesForAdmin(publicId, userId);
    if (rows.length === 0) throw notFound();
    return groupManage(rows)[0]!;
  }

  private async requireDistrict(provinceId: string, districtId: string) {
    if (!(await this.organizations.districtBelongsToProvince(provinceId, districtId))) {
      throw organizationError('ORGANIZATION_GEO_INVALID', HttpStatus.BAD_REQUEST);
    }
  }
}

function pagePublic(rows: OrganizationProfileRow[], limit: number) {
  const page = rows.slice(0, limit);
  return {
    organizations: page.map((row) => toPublic(row)),
    nextCursor: rows.length > limit ? (page.at(-1)?.publicId ?? null) : null,
  };
}

function groupManage(rows: OrganizationProfileRow[]): InternalOrganizationManage[] {
  const map = new Map<string, InternalOrganizationManage>();
  for (const row of rows) {
    const current =
      map.get(row.organizationPublicId) ??
      ({
        publicId: row.organizationPublicId,
        type: row.type,
        legalName: row.legalName,
        registrationNumber: row.registrationNumber,
        status: row.organizationStatus,
        rejectionReason: null,
        submittedAt: null,
        approvedAt: null,
        profiles: [],
      } satisfies InternalOrganizationManage);
    current.profiles.push(toManageProfile(row));
    map.set(row.organizationPublicId, current);
  }
  return [...map.values()];
}

function toPublic(
  row: OrganizationProfileRow,
  amenities: { slug: string; name_key: string }[] = [],
  facilities: BusinessFacilities | null = null,
): PublicOrganizationProfile {
  return {
    publicId: row.publicId,
    organizationPublicId: row.organizationPublicId,
    slug: row.slug,
    type: row.type,
    displayName: row.displayName,
    description: row.description,
    addressText: row.addressText,
    publicPhone: row.publicPhone,
    publicEmail: row.publicEmail,
    websiteUrl: row.websiteUrl,
    logoUrl: row.hasLogo ? `/api/v1/organizations/${row.slug}/media/logo` : null,
    coverUrl: row.hasCover ? `/api/v1/organizations/${row.slug}/media/cover` : null,
    verified: row.verified,
    openingHours: parseOpeningHours(row.openingHours),
    amenities: amenities.map((item) => ({ slug: item.slug, nameKey: item.name_key })),
    facilities,
    viewerCanManage: canManageOrganization(row.viewerRole),
    province: { id: row.provinceId, name: row.provinceName, slug: row.provinceSlug },
    district: { id: row.districtId, name: row.districtName, slug: row.districtSlug },
    followerCount: row.followerCount,
    followedByViewer: row.followedByViewer,
    status: 'active',
  };
}

function toPublicFacilities(
  row: {
    max_capacity: number | null;
    has_internet: boolean;
    service_type: 'SELF_SERVICE' | 'WAITER_SERVICE' | null;
    smoking_allowed: boolean;
    has_kids_area: boolean;
    has_alcohol_service: boolean;
    has_air_conditioning: boolean;
    has_music: boolean;
    custom_facilities: string[];
    facilities_updated_at: Date | string | null;
  } | null,
  isBusiness: boolean,
): BusinessFacilities | null {
  if (!isBusiness) return null;
  return {
    declared: Boolean(row?.facilities_updated_at),
    maxCapacity: row?.max_capacity ?? null,
    hasInternet: row?.has_internet ?? false,
    serviceType: row?.service_type ?? null,
    smokingAllowed: row?.smoking_allowed ?? false,
    hasKidsArea: row?.has_kids_area ?? false,
    hasAlcoholService: row?.has_alcohol_service ?? false,
    hasAirConditioning: row?.has_air_conditioning ?? false,
    hasMusic: row?.has_music ?? false,
    customFacilities: row?.custom_facilities ?? [],
  };
}

function parseOpeningHours(value: Record<string, unknown> | null) {
  if (!value || !Array.isArray(value.days)) return null;
  const days = value.days
    .map((day) => {
      if (!day || typeof day !== 'object') return null;
      const item = day as Record<string, unknown>;
      const weekday = Number(item.weekday);
      if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) return null;
      return {
        weekday,
        closed: Boolean(item.closed),
        open: typeof item.open === 'string' ? item.open : null,
        close: typeof item.close === 'string' ? item.close : null,
      };
    })
    .filter((day): day is NonNullable<typeof day> => day !== null);
  return days.length > 0 ? { days } : null;
}

function toManageProfile(row: OrganizationProfileRow) {
  return {
    id: row.id,
    ...toPublic({ ...row, status: 'active' }),
    logoUrl: row.hasLogo ? `/api/v1/organizations/${row.organizationPublicId}/logo` : null,
    coverUrl: row.hasCover
      ? `/api/v1/organizations/${row.organizationPublicId}/profiles/${row.publicId}/cover`
      : null,
    status: row.status,
    rejectionReason: row.rejectionReason,
    submittedAt: toIso(row.submittedAt),
    approvedAt: toIso(row.approvedAt),
    viewerRole: row.viewerRole,
  };
}

function toDocument(row: OrganizationDocumentRow): OrganizationDocument {
  return {
    publicId: row.publicId,
    profilePublicId: row.profilePublicId,
    documentType: row.documentType,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    status: row.status,
    reviewedAt: toIso(row.reviewedAt),
    rejectionReason: row.rejectionReason,
    createdAt: toIso(row.createdAt)!,
  };
}

function toMember(row: OrganizationMemberRow): OrganizationMember {
  return {
    username: row.username,
    firstName: row.firstName,
    lastName: row.lastName,
    role: row.role,
    status: row.status,
    profilePublicId: row.profilePublicId,
    createdAt: toIso(row.createdAt)!,
  };
}

function toInvitation(row: OrganizationInvitationRow, token?: string): OrganizationInvitation {
  return {
    publicId: row.publicId,
    email: row.email,
    role: row.role,
    profilePublicId: row.profilePublicId,
    expiresAt: toIso(row.expiresAt)!,
    acceptedAt: toIso(row.acceptedAt),
    revokedAt: toIso(row.revokedAt),
    developmentAcceptUrl: token
      ? `/organization-invitations/${row.publicId}/accept?token=${token}`
      : null,
  };
}

function hashTaxNumber(value: string): string {
  const normalized = value.replace(/\D/g, '');
  return createHash('sha256').update(`tax:${normalized}`).digest('hex');
}

function hashOpaqueToken(value: string): string {
  return createHash('sha256').update(`organization-invitation:${value}`).digest('hex');
}

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

const ORGANIZATION_LOGO_MAX_BYTES = 5 * 1024 * 1024;

function normalizeOrgImageContentType(
  value: string | undefined,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const normalized = value?.split(';')[0]?.trim().toLowerCase();
  if (normalized === 'image/jpeg' || normalized === 'image/png' || normalized === 'image/webp') {
    return normalized;
  }
  return null;
}

function notFound() {
  return organizationError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
}

function organizationError(code: string, status: HttpStatus) {
  return new HttpException({ code, message: code }, status);
}

function organizationDecisionMessage(
  action: 'approve' | 'reject' | 'request-changes' | 'suspend' | 'close',
  legalName: string,
  reason?: string,
) {
  if (action === 'approve') {
    return {
      templateKey: 'organization_approved' as const,
      subject: 'İşletme başvurunuz onaylandı',
      body: `"${legalName}" başvurunuz incelendi ve onaylandı. Profiliniz artık konumunuzdaki üyeler tarafından görülebilir.`,
    };
  }
  if (action === 'reject') {
    return {
      templateKey: 'organization_rejected' as const,
      subject: 'İşletme başvurunuz reddedildi',
      body: `"${legalName}" başvurunuz reddedildi.${reason ? ` Gerekçe: ${reason}` : ''} Gerekli belgelerle yeniden başvurabilirsiniz.`,
    };
  }
  if (action === 'request-changes') {
    return {
      templateKey: 'organization_changes_requested' as const,
      subject: 'Başvurunuz için ek belge gerekli',
      body: `"${legalName}" başvurunuz için ek bilgi veya belge istendi.${reason ? ` Not: ${reason}` : ''} Lütfen işletme yönetiminden güncelleyin.`,
    };
  }
  return null;
}
