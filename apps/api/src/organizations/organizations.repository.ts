import { matchesBusinessDistrict } from '../locations/discovery-location.service.js';
import { BadRequestException, HttpException, Inject, Injectable } from '@nestjs/common';
import type {
  MapPoint,
  OrganizationDocumentStatus,
  OrganizationDocumentType,
  OrganizationMembershipRole,
  OrganizationStatus,
  OrganizationType,
} from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { canAdminModerateOrganization } from './organization-policy.js';
import { auditScopeColumns } from '../common/audit-scope.js';

export interface OrganizationProfileRow {
  id: string;
  publicId: string;
  organizationId: string;
  organizationPublicId: string;
  type: OrganizationType;
  legalName: string;
  registrationNumber: string | null;
  organizationStatus: OrganizationStatus;
  organizationRejectionReason: string | null;
  organizationSubmittedAt: Date | string | null;
  organizationApprovedAt: Date | string | null;
  organizationDecidedAt: Date | string | null;
  slug: string;
  displayName: string;
  description: string | null;
  provinceId: string;
  provinceName: string;
  provinceSlug: string;
  districtId: string;
  districtName: string;
  districtSlug: string;
  addressText: string | null;
  publicPhone: string | null;
  publicEmail: string | null;
  websiteUrl: string | null;
  status: OrganizationStatus;
  rejectionReason: string | null;
  submittedAt: Date | string | null;
  approvedAt: Date | string | null;
  followerCount: number;
  followedByViewer: boolean;
  viewerRole: OrganizationMembershipRole | null;
  createdAt: Date | string;
  hasLogo: boolean;
  hasCover: boolean;
  openingHours: Record<string, unknown> | null;
  verified: boolean;
}

export interface OrganizationDocumentRow {
  id: string;
  publicId: string;
  organizationId: string;
  organizationPublicId: string;
  profileId: string | null;
  profilePublicId: string | null;
  provinceId: string;
  districtId: string;
  documentType: OrganizationDocumentType;
  storageKey: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  sizeBytes: number;
  sha256: string;
  status: OrganizationDocumentStatus;
  uploadedByUserId: string;
  reviewedAt: Date | string | null;
  rejectionReason: string | null;
  createdAt: Date | string;
  viewerRole: OrganizationMembershipRole | null;
}

export interface OrganizationMemberRow {
  username: string;
  firstName: string;
  lastName: string;
  role: OrganizationMembershipRole;
  status: 'pending' | 'active' | 'rejected' | 'revoked';
  profilePublicId: string | null;
  createdAt: Date | string;
}

export interface OrganizationInvitationRow {
  publicId: string;
  email: string;
  role: OrganizationMembershipRole;
  profilePublicId: string | null;
  tokenHash: string;
  expiresAt: Date | string;
  acceptedAt: Date | string | null;
  revokedAt: Date | string | null;
}

@Injectable()
export class OrganizationsRepository {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async adminDecision(
    scope: ViewerScope,
    publicId: string,
    toStatus: OrganizationStatus,
    reason: string | null,
  ) {
    const notices = await this.database.sql.begin(async (sql) => {
      const [organization] = await sql<
        {
          id: string;
          owner_user_id: string;
          legal_name: string;
          status: OrganizationStatus;
          type: OrganizationType;
        }[]
      >`
        select id, owner_user_id, legal_name, status, type from organizations where public_id = ${publicId} for update
      `;
      if (!organization) throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, 404);
      const profiles = await sql<OrganizationProfileRow[]>`
        ${this.baseSelect(scope.userId)} where o.id = ${organization.id} for update of op
      `;
      if (
        !profiles.length ||
        !profiles.every((profile) => canAdminModerateOrganization(scope, profile))
      ) {
        throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, 404);
      }
      const expected = ['suspended', 'closed'].includes(toStatus) ? 'active' : 'pending_approval';
      if (
        organization.status !== expected ||
        profiles.some((profile) => profile.status !== expected)
      ) {
        throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, 404);
      }
      if (toStatus !== 'active' && !reason?.trim()) {
        throw new HttpException(
          { code: 'REASON_REQUIRED', message: 'Kararın gerekçesini yazın.' },
          400,
        );
      }
      if (toStatus === 'active') {
        const required =
          organization.type === 'business' ? 'tax_certificate' : 'official_authorization';
        const documents = await sql<{ id: string }[]>`
          select id from organization_documents where organization_id = ${organization.id}
            and document_type = ${required} and status = 'accepted' for share
        `;
        if (!documents.length)
          throw new HttpException({ code: 'ORGANIZATION_REQUIRED_DOCUMENT_NOT_ACCEPTED' }, 400);
      }
      await sql`
        update organizations set status = ${toStatus}, rejection_reason = ${reason},
          approved_at = case when ${toStatus} = 'active' then now() else approved_at end,
          approved_by_user_id = case when ${toStatus} = 'active' then ${scope.userId}::uuid else approved_by_user_id end,
          updated_at = now() where id = ${organization.id}
      `;
      await sql`
        insert into organization_status_history (organization_id, from_status, to_status, actor_user_id, reason)
        values (${organization.id}, ${organization.status}, ${toStatus}, ${scope.userId}, ${reason})
      `;
      await sql`
        insert into organization_status_history (profile_id, from_status, to_status, actor_user_id, reason)
        select id, status, ${toStatus}, ${scope.userId}, ${reason} from organization_profiles where organization_id = ${organization.id}
      `;
      await sql`
        update organization_profiles set status = ${toStatus}, rejection_reason = ${reason},
          approved_at = case when ${toStatus} = 'active' then now() else approved_at end,
          approved_by_user_id = case when ${toStatus} = 'active' then ${scope.userId}::uuid else approved_by_user_id end,
          updated_at = now() where organization_id = ${organization.id}
      `;
      // Onay, kuruluşu yöneten sahibi operatör hesabına yükseltir; böylece
      // üyelik üzerinden başvuran kişi de işletme hesabı sahibiyle aynı panele düşer.
      // Askıya alma/kapatmada tür korunur: kullanıcı geri üyeliğe düşürülmez.
      const accountKind = organization.type === 'business' ? 'business' : 'institution';
      if (toStatus === 'active') {
        if (accountKind === 'business') {
          const [pending] = await sql<{ slug: string }[]>`
            select a.slug from organization_profile_addresses a join organization_profiles op on op.id=a.profile_id
            where op.organization_id=${organization.id} and a.pending_owner_id=${organization.owner_user_id}
            and a.slug=op.slug for update of a`;
          if (pending) {
            await sql`update user_profiles set username=${pending.slug}, normalized_username=${pending.slug},updated_at=now()
              where user_id=${organization.owner_user_id}`;
            await sql`update organization_profile_addresses set pending_owner_id=null where slug=${pending.slug}`;
          }
        }
        await sql`
          update users set account_kind = ${accountKind}::account_kind, updated_at = now()
          where id = ${organization.owner_user_id} and account_kind = 'member'
        `;
      }
      // Onay/ret/askıya alma kararı denetim kaydına yazılır: "işletme benim onayım
      // olmadan nasıl aktifleşti" sorusunun cevabı her zaman tek bir aktör ve
      // tek bir karar olmalıdır. Kapsam kolonları aktörün rolünden materyalize edilir.
      await sql`
        insert into admin_audit_events (
          actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id
        ) values (
          ${scope.userId}, ${`organization.${toStatus}`}, 'organization', ${publicId},
          ${JSON.stringify({
            legalName: organization.legal_name,
            type: organization.type,
            from: organization.status,
            to: toStatus,
            reason,
            ownerUserId: organization.owner_user_id,
          })}::jsonb,
          ${auditScopeColumns(sql, scope.userId)}
        )
      `;
      const managers = await sql<{ user_id: string }[]>`
        select user_id from organization_memberships where organization_id = ${organization.id}
          and status = 'active' and role in ('owner', 'admin')
      `;
      const panelRoot = accountKind === 'business' ? '/isletme-paneli' : '/kurum-paneli';
      return this.notifications.createDecisionInTransaction(sql, {
        recipientUserIds: [
          organization.owner_user_id,
          ...managers.map((manager) => manager.user_id),
        ],
        actorUserId: scope.userId,
        type: 'organization_approval',
        entityType: 'organization_profile',
        entityPublicId: profiles[0]!.publicId,
        decision: toStatus,
        reason,
        title: organization.legal_name,
        targetPath: `${panelRoot}`,
        dedupeKey: `organization-review:${publicId}:${toStatus}:${crypto.randomUUID()}`,
      });
    });
    this.notifications.announceCommitted(notices);
  }

  async districtBelongsToProvince(provinceId: string, districtId: string): Promise<boolean> {
    const rows = await this.database.sql<{ id: string }[]>`
      select id from districts where id = ${districtId} and province_id = ${provinceId} limit 1
    `;
    return rows.length > 0;
  }

  async hasVenue(publicId: string) {
    const rows = await this.database
      .sql`select 1 from organization_profiles op join mobile_map_venues v on op.id=v.profile_id where op.public_id=${publicId}`;
    return rows.length > 0;
  }
  private async registerPoint(
    tx: TransactionSql,
    profileId: string | undefined,
    point: MapPoint | undefined,
  ) {
    if (!profileId || !point) throw new BadRequestException({ code: 'MAP_LOCATION_REQUIRED' });
    const [area] = await tx<
      { province: string; district: string }[]
    >`select d.name district,p.name province from organization_profiles op join districts d on op.district_id=d.id join provinces p on op.province_id=p.id where op.id=${profileId}`;
    if (!area || !matchesBusinessDistrict(point, area.province, area.district))
      throw new BadRequestException({ code: 'MAP_DISTRICT' });
    await tx`insert into mobile_map_venues(profile_id,latitude,longitude,category) values(${profileId},${point.latitude},${point.longitude},'other')`;
  }
  async createOrganization(params: {
    mapLocation: MapPoint | undefined;

    reserveHandle: boolean;
    ownerUserId: string;
    type: OrganizationType;
    legalName: string;
    registrationNumber: string | null;
    taxNumberHash: string | null;
    slug: string;
    displayName: string;
    description: string | null;
    provinceId: string;
    districtId: string;
    addressText: string | null;
    publicPhone: string | null;
    publicEmail: string | null;
    websiteUrl: string | null;
    now: Date;
  }): Promise<string> {
    const timestamp = params.now.toISOString();
    return this.database.sql
      .begin(async (sql) => {
        const org = await sql<{ id: string; public_id: string }[]>`
        insert into organizations (
          type, legal_name, registration_number, tax_number_hash, status,
          owner_user_id, created_at, updated_at
        )
        values (
          ${params.type}, ${params.legalName}, ${params.registrationNumber}, ${params.taxNumberHash},
          'draft', ${params.ownerUserId}, ${timestamp}, ${timestamp}
        )
        returning id, public_id
      `;
        const created = org[0];
        if (!created) throw new Error('ORGANIZATION_CREATE_FAILED');
        const profile = await sql<{ id: string }[]>`
        insert into organization_profiles (
          organization_id, slug, display_name, description, province_id, district_id,
          address_text, public_phone, public_email, website_url, status, created_at, updated_at
        )
        values (
          ${created.id}, ${params.slug}, ${params.displayName}, ${params.description},
          ${params.provinceId}, ${params.districtId}, ${params.addressText}, ${params.publicPhone},
          ${params.publicEmail}, ${params.websiteUrl}, 'draft', ${timestamp}, ${timestamp}
        )
        returning id
      `;
        if (params.type === 'business')
          await this.registerPoint(sql, profile[0]?.id, params.mapLocation);
        await sql`
        insert into organization_memberships (
          organization_id, profile_id, user_id, role, status, approved_by_user_id,
          approved_at, created_at, updated_at
        )
        values (${created.id}, null, ${params.ownerUserId}, 'owner', 'active',
          ${params.ownerUserId}, ${timestamp}, ${timestamp}, ${timestamp})
      `;
        await sql`
        insert into organization_status_history (organization_id, from_status, to_status, actor_user_id, created_at)
        values (${created.id}, null, 'draft', ${params.ownerUserId}, ${timestamp})
      `;
        if (profile[0]) {
          await sql`
          insert into organization_status_history (profile_id, from_status, to_status, actor_user_id, created_at)
          values (${profile[0].id}, null, 'draft', ${params.ownerUserId}, ${timestamp})
        `;
        }
        if (params.reserveHandle) {
          await sql`select pg_advisory_xact_lock(hashtextextended('business-handle:' || ${params.slug}, 0))`;
          const [taken] =
            await sql`select 1 from user_profiles where normalized_username=${params.slug} and user_id <> ${params.ownerUserId}`;
          if (taken) throw handleConflict();
          await sql`update organization_profile_addresses set pending_owner_id=${params.ownerUserId}
          where profile_id=${profile[0]!.id} and slug=${params.slug}`;
        }
        return created.public_id;
      })
      .catch(mapHandleConflict);
  }

  async listVisible(
    scope: ViewerScope,
    params: { limit: number; cursor?: string; type?: OrganizationType; q?: string },
  ) {
    return this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(scope.userId)}
      where op.status = 'active'
        and o.status = 'active'
        and op.province_id = ${scope.provinceId}
        and (o.type <> 'business' or op.district_id = ${scope.districtId})
        and (${params.type ?? null}::organization_type is null or o.type = ${params.type ?? null})
        and (${params.cursor ?? null}::uuid is null or (op.created_at,op.public_id) < (select created_at,public_id from organization_profiles where public_id=${params.cursor ?? null}::uuid))
 and (${params.q ?? null}::text is null or strpos(lower(translate(op.display_name,'İI','iı')),lower(translate(${params.q ?? null}::text,'İI','iı'))) > 0)
      order by op.created_at desc, op.public_id desc
      limit ${params.limit}
    `;
  }

  async findVisibleByPublicIds(scope: ViewerScope, publicIds: readonly string[]) {
    if (publicIds.length === 0) {
      return [];
    }
    return this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(scope.userId)}
      where op.status = 'active'
        and o.status = 'active'
        and op.province_id = ${scope.provinceId}
        and (o.type <> 'business' or op.district_id = ${scope.districtId})
        and op.public_id = any(${publicIds}::uuid[])
    `;
  }

  async following(userId: string, scope: ViewerScope, limit: number, cursor?: string) {
    return this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(userId)}
      join organization_follows follow_filter on follow_filter.organization_profile_id = op.id
        and follow_filter.user_id = ${userId}
      where op.status = 'active'
        and o.status = 'active'
        and op.province_id = ${scope.provinceId}
        and (o.type <> 'business' or op.district_id = ${scope.districtId})
        and (${cursor ?? null}::uuid is null or op.public_id < ${cursor ?? null}::uuid)
      order by follow_filter.created_at desc, op.public_id desc
      limit ${limit}
    `;
  }

  async findPublicBySlug(scope: ViewerScope, slug: string) {
    const rows = await this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(scope.userId)}
      where op.id = (select profile_id from organization_profile_addresses where slug = ${slug})
        and op.status = 'active'
        and o.status = 'active'
        and op.province_id = ${scope.provinceId}
        and (o.type <> 'business' or op.district_id = ${scope.districtId})
      limit 1
    `;
    return rows[0] ?? null;
  }

  async listMine(userId: string, limit: number, cursor?: string) {
    return this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(userId)}
      where om.user_id = ${userId}
        and om.status = 'active'
        and (${cursor ?? null}::uuid is null or o.public_id < ${cursor ?? null}::uuid)
      order by o.created_at desc, o.public_id desc, op.created_at asc
      limit ${limit}
    `;
  }

  async profilesForManage(publicId: string, userId: string) {
    return this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(userId)}
      where o.public_id = ${publicId}
        and om.user_id = ${userId}
        and om.status = 'active'
      order by op.created_at asc
    `;
  }

  async profilesForAdmin(publicId: string, adminUserId: string) {
    return this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(adminUserId)}
      where o.public_id = ${publicId}
      order by op.created_at asc
    `;
  }

  async pendingForAdmin(
    scope: ViewerScope,
    limit: number,
    cursor?: string,
    type?: OrganizationType,
  ) {
    return this.database.sql<OrganizationProfileRow[]>`
      ${this.baseSelect(scope.userId)}
      where (op.status = 'pending_approval' or o.status = 'pending_approval')
        and (
          ${scope.platformRole} = 'super_admin'
          or (${scope.platformRole} = 'province_admin' and op.province_id = ${scope.adminProvinceId})
          or (${scope.platformRole} = 'district_admin' and op.province_id = ${scope.adminProvinceId} and op.district_id = ${scope.adminDistrictId})
        )
        and (${type ?? null}::organization_type is null or o.type = ${type ?? null})
        and (${cursor ?? null}::uuid is null or o.public_id < ${cursor ?? null}::uuid)
      order by coalesce(op.submitted_at, o.submitted_at) desc nulls last, o.public_id desc
      limit ${limit}
    `;
  }

  async activeForAdmin(
    scope: ViewerScope,
    limit: number,
    cursor?: string,
    type?: OrganizationType,
  ) {
    // Page organizations, then fetch all profiles. Decisions affect every profile,
    // so every profile must be active and inside the administrator's scope.
    return this.database.sql<OrganizationProfileRow[]>`
      with eligible as (
        select o.id, o.public_id
        from organizations o
        where o.status = 'active'
          and (${type ?? null}::organization_type is null or o.type = ${type ?? null})
          and (${cursor ?? null}::uuid is null or o.public_id < ${cursor ?? null}::uuid)
          and exists (select 1 from organization_profiles p where p.organization_id = o.id)
          and not exists (
            select 1 from organization_profiles p
            where p.organization_id = o.id
              and (p.status <> 'active' or not coalesce((
                ${scope.platformRole} = 'super_admin'
                or (${scope.platformRole} = 'province_admin' and p.province_id = ${scope.adminProvinceId})
                or (${scope.platformRole} = 'district_admin' and p.province_id = ${scope.adminProvinceId} and p.district_id = ${scope.adminDistrictId})
              ), false))
          )
        order by o.public_id desc
        limit ${limit}
      )
      ${this.baseSelect(scope.userId)}
      where o.id in (select id from eligible)
      order by o.public_id desc, op.created_at asc, op.public_id asc
    `;
  }

  async organizationType(publicId: string) {
    const rows = await this.database.sql<
      { id: string; type: OrganizationType; ownerUserId: string }[]
    >`
      select id, type, owner_user_id as "ownerUserId" from organizations where public_id = ${publicId} limit 1
    `;
    return rows[0] ?? null;
  }

  async accountKindForUser(userId: string) {
    const rows = await this.database.sql<{ account_kind: 'member' | 'business' | 'institution' }[]>`
      select account_kind from users where id = ${userId} limit 1
    `;
    return rows[0]?.account_kind ?? 'member';
  }

  async listSelectedAmenities(profileId: string) {
    return this.database.sql<{ slug: string; name_key: string }[]>`
      select a.slug, a.name_key
      from organization_profile_amenities pa
      join organization_amenities a on a.id = pa.amenity_id
      where pa.organization_profile_id = ${profileId} and a.active = true
      order by a.position asc, a.slug asc
    `;
  }

  async findFacilities(profileId: string) {
    const rows = await this.database.sql<
      {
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
      }[]
    >`
      select max_capacity, has_internet, service_type, smoking_allowed, has_kids_area,
        has_alcohol_service, has_air_conditioning, has_music, custom_facilities, facilities_updated_at
      from organization_profiles
      where id = ${profileId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async findLogoKey(publicId: string) {
    const rows = await this.database.sql<{ logo_key: string | null }[]>`
      select op.logo_key
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      where o.public_id = ${publicId}
      order by op.created_at asc
      limit 1
    `;
    return rows[0]?.logo_key ?? null;
  }

  async updateLogoKey(publicId: string, logoKey: string, now: Date) {
    const timestamp = now.toISOString();
    await this.database.sql`
      update organization_profiles op
      set logo_key = ${logoKey}, updated_at = ${timestamp}
      from organizations o
      where op.organization_id = o.id and o.public_id = ${publicId}
    `;
  }

  async createProfile(params: {
    mapLocation: MapPoint | undefined;

    organizationPublicId: string;
    actorUserId: string;
    slug: string;
    displayName: string;
    description: string | null;
    provinceId: string;
    districtId: string;
    addressText: string | null;
    publicPhone: string | null;
    publicEmail: string | null;
    websiteUrl: string | null;
    now: Date;
  }): Promise<string | null> {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const org = await sql<{ id: string; type: OrganizationType }[]>`
        select o.id, o.type
        from organizations o
        join organization_memberships om on om.organization_id = o.id
          and om.user_id = ${params.actorUserId}
          and om.status = 'active'
          and om.role in ('owner', 'admin')
        where o.public_id = ${params.organizationPublicId}
        limit 1
      `;
      if (!org[0]) return null;
      if (org[0].type !== 'business') {
        const existing = await sql<{ id: string }[]>`
          select id from organization_profiles
          where organization_id = ${org[0].id} and status in ('draft', 'pending_approval', 'active', 'changes_requested')
          limit 1
        `;
        if (existing[0]) return null;
      }
      const rows = await sql<{ id: string; public_id: string }[]>`
        insert into organization_profiles (
          organization_id, slug, display_name, description, province_id, district_id,
          address_text, public_phone, public_email, website_url, status, created_at, updated_at
        )
        values (
          ${org[0].id}, ${params.slug}, ${params.displayName}, ${params.description},
          ${params.provinceId}, ${params.districtId}, ${params.addressText}, ${params.publicPhone},
          ${params.publicEmail}, ${params.websiteUrl}, 'draft', ${timestamp}, ${timestamp}
        )
        returning id,public_id
      `;
      if (org[0].type === 'business')
        await this.registerPoint(sql, rows[0]?.id, params.mapLocation);
      return rows[0]?.public_id ?? null;
    });
  }

  async updateOrganization(
    publicId: string,
    values: {
      legalName?: string;
      registrationNumber?: string | null;
      taxNumberHash?: string | null;
    },
    now: Date,
  ) {
    const timestamp = now.toISOString();
    await this.database.sql`
      update organizations
      set legal_name = coalesce(${values.legalName ?? null}, legal_name),
          registration_number = coalesce(${values.registrationNumber ?? null}, registration_number),
          tax_number_hash = coalesce(${values.taxNumberHash ?? null}, tax_number_hash),
          updated_at = ${timestamp}
      where public_id = ${publicId}
    `;
  }

  async updateProfile(
    publicId: string,
    profilePublicId: string,
    values: {
      displayName?: string;
      description?: string | null;
      provinceId?: string;
      districtId?: string;
      addressText?: string | null;
      publicPhone?: string | null;
      publicEmail?: string | null;
      websiteUrl?: string | null;
    },
    now: Date,
    handle?: { name: string; userId: string },
  ) {
    const timestamp = now.toISOString();
    await this.database.sql
      .begin(async (sql) => {
        if (handle) {
          const [owned] = await sql`select op.id from organization_profiles op
          join organizations o on o.id=op.organization_id
          join users u on u.id=o.owner_user_id
          join organization_memberships om on om.organization_id=o.id and om.user_id=u.id
          where o.public_id=${publicId} and op.public_id=${profilePublicId} and u.id=${handle.userId}
          and o.type='business' and u.account_kind='business' and om.role='owner' and om.status='active'
          and o.status in ('draft','active','changes_requested','rejected') and op.status=o.status
          for update of op,o,om`;
          if (!owned) throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, 404);
          const [updated] =
            await sql`update user_profiles set username=${handle.name},normalized_username=${handle.name},updated_at=${timestamp}
          where user_id=${handle.userId} returning user_id`;
          if (!updated) throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, 404);
          await sql`update organization_profiles set slug=${handle.name} where id=${owned.id}`;
        }
        await sql`
      update organization_profiles op
      set display_name = coalesce(${values.displayName ?? null}, display_name),
          description = case when ${values.description !== undefined} then ${values.description ?? null} else description end,
          province_id = coalesce(${values.provinceId ?? null}::uuid, province_id),
          district_id = coalesce(${values.districtId ?? null}::uuid, district_id),
          address_text = case when ${values.addressText !== undefined} then ${values.addressText ?? null} else address_text end,
          public_phone = case when ${values.publicPhone !== undefined} then ${values.publicPhone ?? null} else public_phone end,
          public_email = case when ${values.publicEmail !== undefined} then ${values.publicEmail ?? null} else public_email end,
          website_url = case when ${values.websiteUrl !== undefined} then ${values.websiteUrl ?? null} else website_url end,
          updated_at = ${timestamp}
      from organizations o
      where op.organization_id = o.id and o.public_id = ${publicId} and op.public_id = ${profilePublicId}
    `;
      })
      .catch(mapHandleConflict);
  }

  async transition(params: {
    organizationId?: string;
    profileId?: string;
    includeProfiles?: boolean;
    actorUserId: string;
    toStatus: OrganizationStatus;
    reason?: string;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      if (params.organizationId) {
        const rows = await sql<{ status: OrganizationStatus }[]>`
          select status from organizations where id = ${params.organizationId} for update
        `;
        const from = rows[0]?.status;
        if (!from) return false;
        if (
          params.includeProfiles &&
          (params.toStatus !== 'pending_approval' ||
            !['draft', 'rejected', 'changes_requested'].includes(from))
        )
          throw new HttpException({ code: 'ORGANIZATION_INVALID_TRANSITION' }, 409);
        await sql`
          update organizations
          set status = ${params.toStatus},
              rejection_reason = ${params.reason ?? null},
              submitted_at = case when ${params.toStatus} = 'pending_approval' then ${timestamp} else submitted_at end,
              approved_at = case when ${params.toStatus} = 'active' then ${timestamp} else approved_at end,
              approved_by_user_id = case when ${params.toStatus} = 'active' then ${params.actorUserId}::uuid else approved_by_user_id end,
              updated_at = ${timestamp}
          where id = ${params.organizationId}
        `;
        await sql`
          insert into organization_status_history (organization_id, from_status, to_status, actor_user_id, reason, created_at)
          values (${params.organizationId}, ${from}, ${params.toStatus}, ${params.actorUserId}, ${params.reason ?? null}, ${timestamp})
        `;
        if (params.includeProfiles) {
          const profiles = await sql<{ id: string; status: OrganizationStatus }[]>`
            select id, status from organization_profiles where organization_id = ${params.organizationId} order by id for update
          `;
          if (!profiles.length) throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, 404);
          await sql`
            insert into organization_status_history(profile_id, from_status, to_status, actor_user_id, reason, created_at)
            select id, status, ${params.toStatus}, ${params.actorUserId}, ${params.reason ?? null}, ${timestamp}
            from organization_profiles where organization_id = ${params.organizationId}
          `;
          await sql`
            update organization_profiles set status = ${params.toStatus}, rejection_reason = ${params.reason ?? null},
              submitted_at = ${timestamp}, updated_at = ${timestamp}
            where organization_id = ${params.organizationId}
          `;
        }
      }
      if (params.profileId) {
        const rows = await sql<{ status: OrganizationStatus }[]>`
          select status from organization_profiles where id = ${params.profileId} for update
        `;
        const from = rows[0]?.status;
        if (!from) return false;
        await sql`
          update organization_profiles
          set status = ${params.toStatus},
              rejection_reason = ${params.reason ?? null},
              submitted_at = case when ${params.toStatus} = 'pending_approval' then ${timestamp} else submitted_at end,
              approved_at = case when ${params.toStatus} = 'active' then ${timestamp} else approved_at end,
              approved_by_user_id = case when ${params.toStatus} = 'active' then ${params.actorUserId}::uuid else approved_by_user_id end,
              updated_at = ${timestamp}
          where id = ${params.profileId}
        `;
        await sql`
          insert into organization_status_history (profile_id, from_status, to_status, actor_user_id, reason, created_at)
          values (${params.profileId}, ${from}, ${params.toStatus}, ${params.actorUserId}, ${params.reason ?? null}, ${timestamp})
        `;
      }
      return true;
    });
  }

  async requiredAcceptedDocumentExists(organizationId: string, type: OrganizationType) {
    const required: OrganizationDocumentType =
      type === 'business' ? 'tax_certificate' : 'official_authorization';
    const rows = await this.database.sql<{ id: string }[]>`
      select id from organization_documents
      where organization_id = ${organizationId}
        and document_type = ${required}
        and status = 'accepted'
      limit 1
    `;
    return rows.length > 0;
  }

  async createDocument(params: {
    organizationPublicId: string;
    profilePublicId: string | null;
    uploadedByUserId: string;
    documentType: OrganizationDocumentType;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
    now: Date;
  }): Promise<string | null> {
    const timestamp = params.now.toISOString();
    const rows = await this.database.sql<{ public_id: string }[]>`
      insert into organization_documents (
        organization_id, profile_id, document_type, storage_key, mime_type, size_bytes,
        sha256, status, uploaded_by_user_id, created_at
      )
      select o.id, op.id, ${params.documentType}, ${params.storageKey}, ${params.mimeType},
        ${params.sizeBytes}, ${params.sha256}, 'pending', ${params.uploadedByUserId}, ${timestamp}
      from organizations o
      left join organization_profiles op on op.organization_id = o.id
        and ${params.profilePublicId ?? null}::uuid is not null
        and op.public_id = ${params.profilePublicId ?? null}::uuid
      join organization_memberships om on om.organization_id = o.id
        and om.user_id = ${params.uploadedByUserId}
        and om.status = 'active'
        and om.role in ('owner', 'admin')
      where o.public_id = ${params.organizationPublicId}
        and (${params.profilePublicId ?? null}::uuid is null or op.id is not null)
      returning public_id
    `;
    return rows[0]?.public_id ?? null;
  }

  async documents(publicId: string, userId: string) {
    return this.database.sql<OrganizationDocumentRow[]>`
      ${this.documentSelect(userId)}
      where o.public_id = ${publicId}
        and (om.role in ('owner', 'admin') or o.owner_user_id = ${userId})
      order by od.created_at desc
    `;
  }

  /**
   * Yönetici görünümü: kuruluşa üye olmayan bir yönetici belgeleri görebilsin
   * diye üyelik koşulu uygulanmaz. Yetki, servis katmanındaki
   * `canAdminModerateOrganization` ile verilir; `viewerRole` burada null kalır.
   */
  async documentsForAdmin(publicId: string) {
    return this.database.sql<OrganizationDocumentRow[]>`
      ${this.documentSelect(null)}
      where o.public_id = ${publicId}
      order by od.created_at desc
    `;
  }

  async documentByPublicId(publicId: string, userId: string) {
    const rows = await this.database.sql<OrganizationDocumentRow[]>`
      ${this.documentSelect(userId)}
      where od.public_id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async reviewDocument(
    publicId: string,
    scope: ViewerScope,
    status: 'accepted' | 'rejected',
    reason: string | null,
    now: Date,
  ) {
    const timestamp = now.toISOString();
    if (status === 'rejected' && !reason?.trim())
      throw new HttpException({ code: 'REASON_REQUIRED' }, 400);
    const notices = await this.database.sql.begin(async (sql) => {
      // Lock the organization before its documents, as organization approval does.
      await sql`select o.id from organizations o join organization_documents od on od.organization_id = o.id
        where od.public_id = ${publicId} for update of o`;
      const [doc] = await sql<OrganizationDocumentRow[]>`
        ${this.documentSelect(scope.userId)} where od.public_id = ${publicId} for update of od
      `;
      if (!doc || !canAdminModerateOrganization(scope, doc))
        throw new HttpException({ code: 'ORGANIZATION_NOT_FOUND' }, 404);
      if (doc.status !== 'pending')
        throw new HttpException({ code: 'ORGANIZATION_DOCUMENT_ALREADY_REVIEWED' }, 409);
      await sql`
        update organization_documents set status = ${status}, reviewed_by_user_id = ${scope.userId},
          reviewed_at = ${timestamp}, rejection_reason = ${reason} where id = ${doc.id}
      `;
      const recipients = await sql<{ user_id: string }[]>`
        select owner_user_id as user_id from organizations where id = ${doc.organizationId}
        union select user_id from organization_memberships where organization_id = ${doc.organizationId}
          and status = 'active' and role in ('owner', 'admin')
      `;
      return this.notifications.createDecisionInTransaction(sql, {
        recipientUserIds: [doc.uploadedByUserId, ...recipients.map((row) => row.user_id)],
        actorUserId: scope.userId,
        type: 'organization_approval',
        entityType: 'organization_profile',
        entityPublicId: doc.profilePublicId ?? doc.organizationPublicId,
        decision: status,
        reason,
        title: 'Başvuru belgesi',
        targetPath: `/kuruluslarim/${doc.organizationPublicId}/yonet`,
        dedupeKey: `document-review:${publicId}:${status}:${timestamp}`,
      });
    });
    this.notifications.announceCommitted(notices);
  }

  async follow(scope: ViewerScope, slug: string, now: Date) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const rows = await sql<{ id: string }[]>`
        select op.id from organization_profiles op
        join organizations o on o.id = op.organization_id
        where op.id = (select profile_id from organization_profile_addresses where slug = ${slug}) and op.status = 'active' and o.status = 'active'
          and op.province_id = ${scope.provinceId}
          and (o.type <> 'business' or op.district_id = ${scope.districtId})
        limit 1
      `;
      const profile = rows[0];
      if (!profile) return false;
      const inserted = await sql<{ organization_profile_id: string }[]>`
        insert into organization_follows (organization_profile_id, user_id, created_at)
        values (${profile.id}, ${scope.userId}, ${timestamp})
        on conflict do nothing
        returning organization_profile_id
      `;
      if (inserted.length > 0) {
        await sql`update organization_profiles set follower_count = follower_count + 1 where id = ${profile.id}`;
      }
      return true;
    });
  }

  async unfollow(scope: ViewerScope, slug: string) {
    return this.database.sql.begin(async (sql) => {
      const rows = await sql<{ id: string }[]>`
        select op.id from organization_profiles op
        join organizations o on o.id = op.organization_id
        where op.id = (select profile_id from organization_profile_addresses where slug = ${slug}) and op.status = 'active' and o.status = 'active'
          and op.province_id = ${scope.provinceId}
          and (o.type <> 'business' or op.district_id = ${scope.districtId})
        limit 1
      `;
      const profile = rows[0];
      if (!profile) return false;
      const deleted = await sql<{ organization_profile_id: string }[]>`
        delete from organization_follows
        where organization_profile_id = ${profile.id} and user_id = ${scope.userId}
        returning organization_profile_id
      `;
      if (deleted.length > 0) {
        await sql`
          update organization_profiles
          set follower_count = greatest(follower_count - 1, 0)
          where id = ${profile.id}
        `;
      }
      return true;
    });
  }

  async members(publicId: string, userId: string) {
    return this.database.sql<OrganizationMemberRow[]>`
      select up.username, up.first_name as "firstName", up.last_name as "lastName",
        om.role, om.status, op.public_id as "profilePublicId", om.created_at as "createdAt"
      from organization_memberships om
      join organizations o on o.id = om.organization_id
      join user_profiles up on up.user_id = om.user_id
      left join organization_profiles op on op.id = om.profile_id
      where o.public_id = ${publicId}
        and exists (
          select 1 from organization_memberships viewer
          where viewer.organization_id = o.id and viewer.user_id = ${userId}
            and viewer.status = 'active' and viewer.role in ('owner', 'admin')
        )
      order by up.username asc
    `;
  }

  async createInvitation(params: {
    publicId: string;
    profilePublicId: string | null;
    actorUserId: string;
    emailNormalized: string;
    role: OrganizationMembershipRole;
    tokenHash: string;
    expiresAt: Date;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    const rows = await this.database.sql<{ public_id: string }[]>`
      insert into organization_invitations (
        organization_id, profile_id, email_normalized, role, token_hash, expires_at,
        invited_by_user_id, created_at
      )
      select o.id, op.id, ${params.emailNormalized}, ${params.role}, ${params.tokenHash},
        ${params.expiresAt.toISOString()}, ${params.actorUserId}, ${timestamp}
      from organizations o
      left join organization_profiles op on op.organization_id = o.id
        and ${params.profilePublicId ?? null}::uuid is not null
        and op.public_id = ${params.profilePublicId ?? null}::uuid
      join organization_memberships om on om.organization_id = o.id
        and om.user_id = ${params.actorUserId}
        and om.status = 'active'
        and om.role in ('owner', 'admin')
      where o.public_id = ${params.publicId}
        and (${params.profilePublicId ?? null}::uuid is null or op.id is not null)
      returning public_id
    `;
    return rows[0]?.public_id ?? null;
  }

  async invitations(publicId: string, userId: string) {
    return this.database.sql<OrganizationInvitationRow[]>`
      select oi.public_id as "publicId", oi.email_normalized as email, oi.role,
        op.public_id as "profilePublicId", oi.token_hash as "tokenHash", oi.expires_at as "expiresAt",
        oi.accepted_at as "acceptedAt", oi.revoked_at as "revokedAt"
      from organization_invitations oi
      join organizations o on o.id = oi.organization_id
      left join organization_profiles op on op.id = oi.profile_id
      where o.public_id = ${publicId}
        and exists (
          select 1 from organization_memberships viewer
          where viewer.organization_id = o.id and viewer.user_id = ${userId}
            and viewer.status = 'active' and viewer.role in ('owner', 'admin')
        )
      order by oi.created_at desc
    `;
  }

  async acceptInvitation(params: {
    invitationPublicId: string;
    tokenHash: string;
    userId: string;
    emailNormalized: string;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const rows = await sql<
        {
          id: string;
          organization_id: string;
          profile_id: string | null;
          role: OrganizationMembershipRole;
        }[]
      >`
        select id, organization_id, profile_id, role
        from organization_invitations
        where public_id = ${params.invitationPublicId}
          and token_hash = ${params.tokenHash}
          and email_normalized = ${params.emailNormalized}
          and accepted_at is null
          and revoked_at is null
          and expires_at > ${timestamp}
        for update
      `;
      const invitation = rows[0];
      if (!invitation) return false;
      const inserted = await sql<{ id: string }[]>`
        insert into organization_memberships (
          organization_id, profile_id, user_id, role, status, invited_by_user_id,
          approved_by_user_id, approved_at, created_at, updated_at
        )
        select organization_id, profile_id, ${params.userId}, role, 'active',
          invited_by_user_id, ${params.userId}, ${timestamp}, ${timestamp}, ${timestamp}
        from organization_invitations
        where id = ${invitation.id}
        on conflict do nothing
        returning id
      `;
      if (inserted.length === 0) return false;
      await sql`update organization_invitations set accepted_at = ${timestamp} where id = ${invitation.id}`;
      return true;
    });
  }

  async setMemberRole(
    publicId: string,
    username: string,
    role: OrganizationMembershipRole,
    now: Date,
  ): Promise<boolean> {
    const timestamp = now.toISOString();
    const rows = await this.database.sql<{ id: string }[]>`
      update organization_memberships om
      set role = ${role}, updated_at = ${timestamp}
      from organizations o, user_profiles up
      where om.organization_id = o.id and om.user_id = up.user_id
        and o.public_id = ${publicId}
        and up.normalized_username = lower(${username})
        and om.status = 'active'
        and om.role <> 'owner'
      returning om.id
    `;
    return rows.length > 0;
  }

  async revokeMember(publicId: string, username: string, now: Date) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const target = await sql<
        { id: string; organization_id: string; role: OrganizationMembershipRole }[]
      >`
        select om.id, om.organization_id, om.role
        from organization_memberships om
        join organizations o on o.id = om.organization_id
        join user_profiles up on up.user_id = om.user_id
        where o.public_id = ${publicId}
          and up.normalized_username = lower(${username})
          and om.status = 'active'
        for update
      `;
      const membership = target[0];
      if (!membership) return true;
      if (membership.role === 'owner') {
        const owners = await sql<{ count: string }[]>`
          select count(*)::text as count from organization_memberships
          where organization_id = ${membership.organization_id} and role = 'owner' and status = 'active'
        `;
        if (Number(owners[0]?.count ?? 0) <= 1) return false;
      }
      await sql`
        update organization_memberships
        set status = 'revoked', revoked_at = ${timestamp}, updated_at = ${timestamp}
        where id = ${membership.id}
      `;
      return true;
    });
  }

  private baseSelect(userId: string) {
    return this.database.sql`
      select
        op.id, op.public_id as "publicId", op.organization_id as "organizationId",
        o.public_id as "organizationPublicId", o.type, o.legal_name as "legalName",
        o.registration_number as "registrationNumber", o.status as "organizationStatus",
        o.rejection_reason as "organizationRejectionReason", o.submitted_at as "organizationSubmittedAt",
        o.approved_at as "organizationApprovedAt",
        case when o.status in ('active', 'rejected', 'changes_requested', 'suspended', 'closed') then
          coalesce((select h.created_at from organization_status_history h
            where h.organization_id = o.id and h.to_status = o.status
            order by h.created_at desc, h.id desc limit 1),
            case when o.status = 'active' then o.approved_at end)
        end as "organizationDecidedAt",
        op.slug, op.display_name as "displayName", op.description,
        op.province_id as "provinceId", p.name as "provinceName", p.slug as "provinceSlug",
        op.district_id as "districtId", d.name as "districtName", d.slug as "districtSlug",
        op.address_text as "addressText", op.public_phone as "publicPhone",
        op.public_email as "publicEmail", op.website_url as "websiteUrl",
        op.status, op.rejection_reason as "rejectionReason", op.submitted_at as "submittedAt",
        op.approved_at as "approvedAt", op.follower_count as "followerCount",
        (ofl.user_id is not null) as "followedByViewer",
        om.role as "viewerRole", op.created_at as "createdAt",
        (op.logo_key is not null) as "hasLogo",
        (op.cover_key is not null) as "hasCover",
        op.opening_hours as "openingHours",
        op.verified
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      join provinces p on p.id = op.province_id
      join districts d on d.id = op.district_id
      left join organization_follows ofl on ofl.organization_profile_id = op.id and ofl.user_id = ${userId}
      left join organization_memberships om on om.organization_id = o.id
        and om.user_id = ${userId}
        and om.status = 'active'
    `;
  }

  private documentSelect(userId: string | null) {
    return this.database.sql`
      select od.id, od.public_id as "publicId", od.organization_id as "organizationId",
        o.public_id as "organizationPublicId", od.profile_id as "profileId",
        op.public_id as "profilePublicId", coalesce(op.province_id, first_op.province_id) as "provinceId",
        coalesce(op.district_id, first_op.district_id) as "districtId",
        od.document_type as "documentType", od.storage_key as "storageKey",
        od.mime_type as "mimeType", od.size_bytes as "sizeBytes", od.sha256,
        od.status, od.uploaded_by_user_id as "uploadedByUserId",
        od.reviewed_at as "reviewedAt", od.rejection_reason as "rejectionReason",
        od.created_at as "createdAt", om.role as "viewerRole"
      from organization_documents od
      join organizations o on o.id = od.organization_id
      left join organization_profiles op on op.id = od.profile_id
      left join lateral (
        select province_id, district_id from organization_profiles
        where organization_id = o.id
        order by created_at asc
        limit 1
      ) first_op on true
      left join organization_memberships om on om.organization_id = o.id
        and om.user_id = ${userId}
        and om.status = 'active'
    `;
  }
}

function handleConflict() {
  return new HttpException({ code: 'USERNAME_TAKEN', message: 'Username unavailable' }, 409);
}
function mapHandleConflict(error: unknown): never {
  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === '23505' &&
    'constraint_name' in error &&
    [
      'user_profiles_normalized_username_uidx',
      'organization_profiles_slug_uidx',
      'organization_profile_addresses_pkey',
    ].includes(String(error.constraint_name))
  )
    throw handleConflict();
  throw error;
}
