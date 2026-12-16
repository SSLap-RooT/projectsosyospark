import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  CreatePromoCampaign,
  PromoCampaign,
  PromoCampaignsQuery,
  PromoParticipation,
  UpdatePromoCampaign,
} from '@sosyospark/contracts';
import { dispatchCampaignPublications, type DatabaseClient } from '@sosyospark/database';
import { ModerationService } from '../moderation/moderation.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { randomBytes } from 'node:crypto';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { canAdminModerateOrganization } from '../organizations/organization-policy.js';
import { CAMPAIGN_IMAGE_MAX_BYTES, createCampaignCoverImage } from '../posts/image-derivatives.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { BadgesService } from '../badges/badges.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

type CampaignRow = {
  id: string;
  public_id: string;
  organization_id: string;
  organization_public_id: string;
  organization_profile_id: string;
  organization_profile_public_id: string;
  organization_slug: string;
  organization_name: string;
  organization_logo_key: string | null;
  organization_type: string;
  organization_status: string;
  profile_status: string;
  title: string;
  description: string;
  benefit_text: string;
  terms_text: string;
  category: PromoCampaign['category'];
  image_storage_key: string | null;
  province_id: string;
  province_name: string;
  province_slug: string;
  district_id: string | null;
  district_name: string | null;
  district_slug: string | null;
  starts_at: Date | string;
  ends_at: Date | string;
  approved_at: Date | string | null;
  status: PromoCampaign['status'];
  rejection_reason: string | null;
  revision: number;
  created_at: Date | string;
  viewer_joined: boolean;
  participant_count: string | number | null;
  redeemed_count: string | number | null;
  expired_count?: string | number | null;
};

type ParticipationRow = {
  public_id: string;
  campaign_public_id: string;
  campaign_title: string;
  organization_name: string;
  organization_slug: string;
  code: string;
  status: PromoParticipation['status'];
  terms_text: string;
  benefit_text: string;
  expires_at: Date | string;
  redeemed_at: Date | string | null;
  created_at: Date | string;
};

@Injectable()
export class CampaignsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(BadgesService) private readonly badges: BadgesService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  async listPublic(scope: ViewerScope, query: PromoCampaignsQuery) {
    await this.refreshStates();
    const past = query.period === 'past';
    const nearby = query.filter === 'nearby';
    const endingSoon = !past && query.filter === 'ending_soon';
    const isNew = !past && query.filter === 'new';
    const anchor = query.cursor ? await this.byPublicId(query.cursor, scope.userId) : null;
    if (
      query.cursor &&
      (!anchor ||
        !inViewerScope(anchor, scope) ||
        !(past ? isHistoricCampaign(anchor) : isPublicCampaign(anchor)))
    )
      throwCampaign('CAMPAIGN_CURSOR_INVALID', 'Campaign cursor is invalid', 400);
    const cursorAt = anchor ? iso(past ? anchor.ends_at : anchor.starts_at) : null;
    const rows = await this.database.sql<CampaignRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      where ((${past} = false and pc.status = 'active' and pc.starts_at <= now() and pc.ends_at > now())
        or (${past} = true and pc.status = 'expired' and pc.approved_at is not null and pc.ends_at <= now()))
        and o.status = 'active' and op.status = 'active'
        and pc.province_id = ${scope.provinceId}
        and (pc.district_id is null or pc.district_id = ${scope.districtId})
        and (${query.category ?? null}::promo_campaign_category is null
          or pc.category = ${query.category ?? null})
        and (${query.districtId ?? null}::uuid is null or pc.district_id = ${query.districtId ?? null})
        and (${nearby} = false or pc.district_id = ${scope.districtId})
        and (${endingSoon} = false or pc.ends_at <= now() + interval '7 days')
        and (${isNew} = false or pc.created_at >= now() - interval '14 days')
        and (${query.organizationSlug ?? null}::text is null or op.id = (select profile_id from organization_profile_addresses where slug = ${query.organizationSlug ?? null}))
        and (${query.cursor ?? null}::uuid is null or
          ((case when ${past} then pc.ends_at else pc.starts_at end), pc.public_id)
          < (${cursorAt}::timestamptz, ${query.cursor ?? null}::uuid))
      order by (case when ${past} then pc.ends_at else pc.starts_at end) desc, pc.public_id desc
      limit ${query.limit + 1}
    `;
    const joinedIds = new Set(
      (
        await this.database.sql<{ campaign_id: string }[]>`
          select campaign_id::text as campaign_id
          from promo_campaign_participations
          where user_id = ${scope.userId}
        `
      ).map((row) => row.campaign_id),
    );
    const page = rows
      .slice(0, query.limit)
      .map((row) => campaignDto({ ...row, viewer_joined: joinedIds.has(row.id) }, scope.userId));
    return {
      campaigns: page,
      nextCursor: rows.length > query.limit ? (page.at(-1)?.publicId ?? null) : null,
    };
  }

  async getPublic(scope: ViewerScope, publicId: string) {
    await this.refreshStates();
    const row = await this.byPublicId(publicId, scope.userId);
    if (!row) throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    if (!(isPublicCampaign(row) || isHistoricCampaign(row)) || !inViewerScope(row, scope)) {
      throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    }
    return { campaign: campaignDto(row, scope.userId) };
  }

  async getVisibleByPublicIds(
    scope: ViewerScope,
    publicIds: readonly string[],
  ): Promise<PromoCampaign[]> {
    if (publicIds.length === 0) {
      return [];
    }
    await this.refreshStates();
    const rows = await this.database.sql<CampaignRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      where pc.public_id = any(${publicIds}::uuid[])
        and pc.status = 'active'
        and o.status = 'active' and op.status = 'active'
        and pc.starts_at <= now() and pc.ends_at > now()
        and pc.province_id = ${scope.provinceId}
        and (pc.district_id is null or pc.district_id = ${scope.districtId})
    `;
    if (rows.length === 0) {
      return [];
    }
    const joinedIds = new Set(
      (
        await this.database.sql<{ campaign_id: string }[]>`
          select campaign_id::text as campaign_id
          from promo_campaign_participations
          where user_id = ${scope.userId}
            and campaign_id = any(${rows.map((row) => row.id)}::uuid[])
        `
      ).map((row) => row.campaign_id),
    );
    return rows
      .filter((row) => inViewerScope(row, scope))
      .map((row) => campaignDto({ ...row, viewer_joined: joinedIds.has(row.id) }, scope.userId));
  }

  async join(scope: ViewerScope, publicId: string) {
    await this.rateLimit.assertUserAction(scope.userId, 'campaign.join', 30, 3600);
    await this.refreshStates();
    const participation = await this.database.sql.begin(async (sql) => {
      const campaign = (
        await sql<CampaignRow[]>`
          ${sql.unsafe(CAMPAIGN_SELECT)}
          where pc.public_id = ${publicId}
          for update of pc
        `
      )[0];
      if (!campaign || !isPublicCampaign(campaign) || !inViewerScope(campaign, scope)) {
        throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
      }
      if (new Date(campaign.ends_at).getTime() <= Date.now()) {
        throwCampaign('CAMPAIGN_EXPIRED', 'Campaign has ended', 400);
      }
      const existing = (
        await sql<{ public_id: string }[]>`
          select public_id from promo_campaign_participations
          where campaign_id = ${campaign.id} and user_id = ${scope.userId}
          limit 1
        `
      )[0];
      if (existing) {
        return this.participationByPublicIdInTx(sql, existing.public_id, scope.userId);
      }
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const inserted = (
          await sql<{ public_id: string }[]>`
            insert into promo_campaign_participations (
              campaign_id, user_id, code, status, expires_at, campaign_title, benefit_text, terms_text
            )
            values (
              ${campaign.id}, ${scope.userId}, ${generateCampaignCode()}, 'issued', ${campaign.ends_at},
              ${campaign.title}, ${campaign.benefit_text}, ${campaign.terms_text}
            )
            on conflict (code) do nothing
            returning public_id
          `
        )[0];
        if (inserted) {
          return this.participationByPublicIdInTx(sql, inserted!.public_id, scope.userId);
        }
      }
      throwCampaign('CAMPAIGN_CODE_FAILED', 'Could not issue campaign code', 500);
    });
    await this.badges.evaluateAfterCampaignJoin(scope.userId);
    return participation;
  }

  async myParticipations(userId: string) {
    await this.refreshStates();
    const rows = await this.database.sql<ParticipationRow[]>`
      ${this.database.sql.unsafe(PARTICIPATION_SELECT)}
      where p.user_id = ${userId}
      order by p.created_at desc
      limit 100
    `;
    return { participations: rows.map(participationDto) };
  }

  async getParticipation(userId: string, publicId: string) {
    await this.refreshStates();
    const row = (
      await this.database.sql<ParticipationRow[]>`
        ${this.database.sql.unsafe(PARTICIPATION_SELECT)}
        where p.public_id = ${publicId} and p.user_id = ${userId}
        limit 1
      `
    )[0];
    if (!row) throwCampaign('PARTICIPATION_NOT_FOUND', 'Participation not found', 404);
    return { participation: participationDto(row) };
  }

  async manageList(
    userId: string,
    organizationPublicId: string,
    profile?: string,
    activeOnly = false,
  ) {
    await this.refreshStates();
    const membership = await this.requireMembership(userId, organizationPublicId, profile);
    if (!['owner', 'admin', 'staff'].includes(membership.role)) {
      throwCampaign('CAMPAIGN_FORBIDDEN', 'Not allowed', 403);
    }
    const rows = await this.database.sql<CampaignRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      where o.public_id = ${organizationPublicId}
      and (${profile ?? null}::uuid is null or op.public_id=${profile ?? null})
      and exists (select 1 from organization_memberships m where m.organization_id=o.id and m.user_id=${userId} and m.status='active' and (m.profile_id is null or m.profile_id=op.id) and m.role in ('owner','admin','staff'))
      and (not ${activeOnly}::boolean or (pc.status='active' and pc.starts_at<=now() and pc.ends_at>now()))
      order by pc.created_at desc
      limit 100
    `;
    const includeCounts = membership.role === 'owner' || membership.role === 'admin';
    return {
      activeCount:
        (
          await this.database.sql<
            { total: number }[]
          >`select count(*)::int as total from promo_campaigns pc join organizations o on o.id=pc.organization_id join organization_profiles op on op.id=pc.organization_profile_id
          where o.public_id=${organizationPublicId} and (${profile ?? null}::uuid is null or op.public_id=${profile ?? null})
          and exists (select 1 from organization_memberships m where m.organization_id=o.id and m.user_id=${userId} and m.status='active' and (m.profile_id is null or m.profile_id=op.id) and m.role in ('owner','admin','staff'))
          and pc.status='active' and pc.starts_at<=now() and pc.ends_at>now()`
        )[0]?.total ?? 0,
      campaigns: rows.map((row) => campaignDto(row, userId, includeCounts)),
      nextCursor: null,
    };
  }

  async create(userId: string, input: CreatePromoCampaign) {
    const profile = await this.requireBusinessManager(userId, input.organizationProfilePublicId);
    if (input.provinceId !== profile.province_id) {
      throwCampaign('CAMPAIGN_GEO_INVALID', 'Target province must match the business', 400);
    }
    if (input.districtId && input.districtId !== profile.district_id) {
      throwCampaign('CAMPAIGN_GEO_INVALID', 'Target district must match the business', 400);
    }
    if (new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()) {
      throwCampaign('CAMPAIGN_WINDOW_INVALID', 'End must be after start', 400);
    }
    const inserted = (
      await this.database.sql<{ public_id: string }[]>`
        insert into promo_campaigns (
          organization_id, organization_profile_id, created_by_user_id,
          title, description, benefit_text, terms_text, category,
          province_id, district_id, starts_at, ends_at, status
        )
        values (
          ${profile.organization_id}, ${profile.id}, ${userId},
          ${input.title}, ${input.description}, ${input.benefitText}, ${input.termsText},
          ${input.category}, ${input.provinceId}, ${input.districtId ?? null},
          ${input.startsAt}, ${input.endsAt}, 'draft'
        )
        returning public_id
      `
    )[0];
    await this.recordHistory(null, inserted!.public_id, null, 'draft', userId, null);
    return this.getManaged(userId, inserted!.public_id);
  }

  async update(userId: string, publicId: string, input: UpdatePromoCampaign) {
    const campaign = await this.requireManageable(userId, publicId, [
      'draft',
      'rejected',
      'changes_requested',
      'approved',
      'active',
      'paused',
      'pending_approval',
    ]);
    const profile = await this.requireBusinessManager(
      userId,
      campaign.organization_profile_public_id,
    );
    if (input.districtId && input.districtId !== profile.district_id) {
      throwCampaign('CAMPAIGN_GEO_INVALID', 'Target district must match the business', 400);
    }
    const startsAt = input.startsAt ?? iso(campaign.starts_at);
    const endsAt = input.endsAt ?? iso(campaign.ends_at);
    if (
      new Date(endsAt).getTime() <= new Date(startsAt).getTime() ||
      new Date(endsAt).getTime() <= Date.now()
    ) {
      throwCampaign('CAMPAIGN_WINDOW_INVALID', 'End must be after start', 400);
    }
    const next = ['approved', 'active', 'paused', 'pending_approval'].includes(campaign.status)
      ? 'pending_approval'
      : campaign.status === 'changes_requested'
        ? 'changes_requested'
        : 'draft';
    await this.database.sql.begin(async (sql) => {
      const changed = await sql<{ id: string }[]>`
      update promo_campaigns set
        title = coalesce(${input.title ?? null}, title),
        description = coalesce(${input.description ?? null}, description),
        benefit_text = coalesce(${input.benefitText ?? null}, benefit_text),
        terms_text = coalesce(${input.termsText ?? null}, terms_text),
        category = coalesce(${input.category ?? null}, category),
        district_id = case
          when ${input.districtId === undefined} then district_id
          else ${input.districtId ?? null}
        end,
        starts_at = coalesce(${input.startsAt ?? null}::timestamptz, starts_at),
        ends_at = coalesce(${input.endsAt ?? null}::timestamptz, ends_at),
        status = ${next},
        rejection_reason = case when ${next} = 'changes_requested' then rejection_reason else null end,
        submitted_at = case when ${next} = 'pending_approval' then now() else submitted_at end,
        approved_at = null, approved_by_user_id = null, revision = revision + 1,
        updated_at = now()
      where id = ${campaign.id} and status = ${campaign.status} and revision = ${campaign.revision}
      returning id
      `;
      if (!changed.length)
        throwCampaign('CAMPAIGN_CHANGED', 'Campaign changed; refresh and try again', 409);
      await sql`
        insert into promo_campaign_status_history (campaign_id, from_status, to_status, actor_user_id, reason)
        values (${campaign.id}, ${campaign.status}, ${next}, ${userId}, 'edited_by_manager')
      `;
    });
    return this.getManaged(userId, publicId);
  }

  async submit(userId: string, publicId: string) {
    const campaign = await this.requireManageable(userId, publicId, [
      'draft',
      'rejected',
      'changes_requested',
    ]);
    await this.transition(campaign, 'pending_approval', userId, null, {
      submitted: true,
    });
    return this.getManaged(userId, publicId);
  }

  async pause(userId: string, publicId: string) {
    const campaign = await this.requireManageable(userId, publicId, ['active']);
    await this.transition(campaign, 'paused', userId, 'paused_by_manager');
    return this.getManaged(userId, publicId);
  }

  async resume(userId: string, publicId: string) {
    const campaign = await this.requireManageable(userId, publicId, ['paused']);
    const next =
      new Date(campaign.starts_at).getTime() <= Date.now() &&
      new Date(campaign.ends_at).getTime() > Date.now()
        ? 'active'
        : 'approved';
    await this.transition(campaign, next, userId, 'resumed_by_manager');
    await this.refreshStates();
    return this.getManaged(userId, publicId);
  }

  async archive(userId: string, publicId: string) {
    const campaign = await this.requireManageable(userId, publicId, [
      'draft',
      'rejected',
      'changes_requested',
      'paused',
      'approved',
      'active',
      'pending_approval',
    ]);
    await this.transition(campaign, 'cancelled', userId, 'archived_by_manager');
    return this.getManaged(userId, publicId);
  }

  async uploadImage(userId: string, publicId: string, body: Buffer, declaredMimeType?: string) {
    if (body.length === 0) throwCampaign('CAMPAIGN_IMAGE_EMPTY', 'Image is empty', 400);
    if (body.length > CAMPAIGN_IMAGE_MAX_BYTES) {
      throwCampaign('PAYLOAD_TOO_LARGE', 'Campaign image is too large', 413);
    }
    const campaign = await this.requireManageable(userId, publicId, [
      'draft',
      'rejected',
      'changes_requested',
      'pending_approval',
      'approved',
      'paused',
      'active',
    ]);
    await this.requireBusinessManager(userId, campaign.organization_profile_public_id);
    let converted: Awaited<ReturnType<typeof createCampaignCoverImage>>;
    try {
      converted = await createCampaignCoverImage(body);
    } catch (error) {
      throwCampaign(
        error instanceof Error ? error.message : 'CAMPAIGN_IMAGE_INVALID',
        'Unsupported or invalid image',
        400,
      );
    }
    if (declaredMimeType?.toLowerCase() !== converted.source.mimeType) {
      throwCampaign('CAMPAIGN_IMAGE_MIME_MISMATCH', 'Mime mismatch', 400);
    }
    const key = this.storage.createPromoCampaignImageKey(publicId, 'webp');
    const oldKey = campaign.image_storage_key;
    try {
      await this.storage.putObject({ key, body: converted.webp, mimeType: 'image/webp' });
      await this.database.sql.begin(async (sql) => {
        const next = ['active', 'approved', 'paused', 'pending_approval'].includes(campaign.status)
          ? 'pending_approval'
          : campaign.status === 'changes_requested'
            ? 'changes_requested'
            : 'draft';
        const changed = await sql<{ id: string }[]>`
          update promo_campaigns
          set image_storage_key = ${key}, status = ${next}, revision = revision + 1,
            submitted_at = case when ${next} = 'pending_approval' then now() else submitted_at end,
            approved_at = null, approved_by_user_id = null,
            rejection_reason = case when ${next} = 'changes_requested' then rejection_reason else null end, updated_at = now()
          where id = ${campaign.id} and status = ${campaign.status} and revision = ${campaign.revision}
          returning id
        `;
        if (!changed.length)
          throwCampaign('CAMPAIGN_CHANGED', 'Campaign changed; refresh and try again', 409);
        await sql`
          insert into promo_campaign_status_history (campaign_id, from_status, to_status, actor_user_id, reason)
          values (${campaign.id}, ${campaign.status}, ${next}, ${userId}, 'image_edited_by_manager')
        `;
      });
    } catch (error) {
      await this.storage.deleteObject(key).catch(() => undefined);
      throw error;
    }
    if (oldKey && oldKey !== key) await this.storage.deleteObject(oldKey).catch(() => undefined);
    return this.getManaged(userId, publicId);
  }

  async publicImage(scope: ViewerScope, publicId: string) {
    await this.refreshStates();
    const row = await this.byPublicId(publicId, scope.userId);
    if (!row?.image_storage_key) throwCampaign('CAMPAIGN_IMAGE_NOT_FOUND', 'Image not found', 404);
    const canSee =
      ((isPublicCampaign(row) || isHistoricCampaign(row)) && inViewerScope(row, scope)) ||
      canAdminModerateOrganization(scope, {
        provinceId: row.province_id,
        districtId: row.district_id ?? '',
      }) ||
      (await this.hasMembership(scope.userId, row.organization_id));
    if (!canSee) throwCampaign('CAMPAIGN_IMAGE_NOT_FOUND', 'Image not found', 404);
    return this.storage.getObject(row.image_storage_key);
  }

  async lookupCode(userId: string, code: string) {
    await this.refreshStates();
    const normalized = code.trim().toUpperCase();
    const participation = (
      await this.database.sql<ParticipationRow[]>`
        ${this.database.sql.unsafe(PARTICIPATION_SELECT)}
        where p.code = ${normalized}
        limit 1
      `
    )[0];
    if (!participation) throwCampaign('CAMPAIGN_CODE_NOT_FOUND', 'Code not found', 404);
    const campaign = await this.byPublicId(participation.campaign_public_id, userId);
    if (!campaign) throwCampaign('CAMPAIGN_CODE_NOT_FOUND', 'Code not found', 404);
    const membership = await this.membershipForOrg(userId, campaign.organization_id);
    if (!membership || !['owner', 'admin', 'staff'].includes(membership.role)) {
      throwCampaign('CAMPAIGN_FORBIDDEN', 'Not allowed', 403);
    }
    const user = (
      await this.database.sql<{ first_name: string; last_name: string; hide_last_name: boolean }[]>`
        select up.first_name, up.last_name, up.hide_last_name
        from promo_campaign_participations p
        join user_profiles up on up.user_id = p.user_id
        where p.code = ${normalized}
        limit 1
      `
    )[0];
    return {
      participation: participationDto(participation),
      userDisplayName: user
        ? user.hide_last_name
          ? user.first_name
          : `${user.first_name} ${user.last_name}`.trim()
        : 'Üye',
      campaign: campaignDto(campaign, userId, true),
    };
  }

  async redeem(userId: string, code: string) {
    await this.rateLimit.assertUserAction(userId, 'campaign.redeem', 60, 3600);
    await this.refreshStates();
    const normalized = code.trim().toUpperCase();
    const result = await this.database.sql.begin(async (sql) => {
      const row = (
        await sql<
          {
            participation_id: string;
            participation_public_id: string;
            participant_user_id: string;
            status: string;
            expires_at: Date | string;
            organization_id: string;
            campaign_public_id: string;
          }[]
        >`
          select p.id as participation_id, p.public_id as participation_public_id, p.user_id as participant_user_id,
            p.status, p.expires_at, pc.organization_id, pc.public_id as campaign_public_id
          from promo_campaign_participations p
          join promo_campaigns pc on pc.id = p.campaign_id
          where p.code = ${normalized}
          for update of p
        `
      )[0];
      if (!row) throwCampaign('CAMPAIGN_CODE_NOT_FOUND', 'Code not found', 404);
      const membership = await this.membershipForOrg(userId, row.organization_id);
      if (!membership || !['owner', 'admin', 'staff'].includes(membership.role)) {
        throwCampaign('CAMPAIGN_FORBIDDEN', 'Not allowed', 403);
      }
      if (row.status === 'redeemed') {
        throwCampaign('CAMPAIGN_CODE_USED', 'Code already used', 409);
      }
      if (row.status !== 'issued' || new Date(row.expires_at).getTime() <= Date.now()) {
        throwCampaign('CAMPAIGN_CODE_EXPIRED', 'Code is not usable', 400);
      }
      await sql`
        update promo_campaign_participations
        set status = 'redeemed', redeemed_at = now(), redeemed_by_user_id = ${userId}, updated_at = now()
        where id = ${row.participation_id}
      `;
      const participation = await this.participationByPublicIdInTx(
        sql,
        row.participation_public_id,
        userId,
      );
      return { participation, participantUserId: row.participant_user_id };
    });
    await this.badges.evaluateAfterCampaignRedeem(result.participantUserId);
    return result.participation;
  }

  async pending(scope: ViewerScope) {
    await this.refreshStates();
    const rows = await this.database.sql<CampaignRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      where pc.status = 'pending_approval'
        and (
          ${scope.platformRole} = 'super_admin'
          or (${scope.platformRole} = 'province_admin' and pc.province_id = ${scope.adminProvinceId})
          or (
            ${scope.platformRole} = 'district_admin'
            and pc.province_id = ${scope.adminProvinceId}
            and pc.district_id = ${scope.adminDistrictId}
          )
        )
      order by pc.created_at asc
      limit 100
    `;
    return {
      campaigns: rows.map((row) => campaignDto(row, scope.userId, true)),
      nextCursor: null,
    };
  }

  async approve(scope: ViewerScope, publicId: string, revision: number) {
    const campaign = await this.requireReviewable(scope, publicId, ['pending_approval']);
    if (revision !== campaign.revision)
      throwCampaign('CAMPAIGN_CHANGED', 'Campaign changed; review the latest version', 409);
    if (new Date(campaign.ends_at).getTime() <= Date.now())
      throwCampaign('CAMPAIGN_EXPIRED', 'Campaign has ended', 400);
    const next =
      new Date(campaign.starts_at).getTime() <= Date.now() &&
      new Date(campaign.ends_at).getTime() > Date.now()
        ? 'active'
        : 'approved';
    await this.transition(campaign, next, scope.userId, null, {
      approvedBy: scope.userId,
    });
    await this.refreshStates();
    return this.byPublicId(publicId, scope.userId).then((row) => ({
      campaign: campaignDto(row!, scope.userId, true),
    }));
  }

  async reject(scope: ViewerScope, publicId: string, reason: string, revision: number) {
    return this.requestReviewCorrection(scope, publicId, reason, revision, 'rejected');
  }

  async requestChanges(scope: ViewerScope, publicId: string, reason: string, revision: number) {
    return this.requestReviewCorrection(scope, publicId, reason, revision, 'changes_requested');
  }

  private async requestReviewCorrection(
    scope: ViewerScope,
    publicId: string,
    reason: string,
    revision: number,
    decision: 'rejected' | 'changes_requested',
  ) {
    const cleanReason = reason.trim();
    if (cleanReason.length < 3)
      throwCampaign('REASON_REQUIRED', 'Düzeltme veya ret gerekçesini yazın.', 400);
    const campaign = await this.requireReviewable(scope, publicId, ['pending_approval']);
    if (revision !== campaign.revision)
      throwCampaign('CAMPAIGN_CHANGED', 'Campaign changed; review the latest version', 409);
    await this.transition(campaign, decision, scope.userId, cleanReason, {
      rejectionReason: cleanReason,
    });
    return this.byPublicId(publicId, scope.userId).then((row) => ({
      campaign: campaignDto(row!, scope.userId, true),
    }));
  }

  async getManaged(userId: string, publicId: string) {
    const row = await this.byPublicId(publicId, userId);
    if (!row) throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    const membership = await this.membershipForOrg(userId, row.organization_id);
    if (!membership) throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    const includeCounts = membership.role === 'owner' || membership.role === 'admin';
    return { campaign: campaignDto(row, userId, includeCounts) };
  }

  private async refreshStates() {
    this.notifications.announceCommitted(await dispatchCampaignPublications(this.database.sql));
    await this.database.sql`
      update promo_campaigns
      set status = 'expired', updated_at = now()
      where status in ('approved', 'active', 'paused') and ends_at <= now()
    `;
    await this.database.sql`
      update promo_campaign_participations
      set status = 'expired', updated_at = now()
      where status = 'issued' and expires_at <= now()
    `;
  }

  private async byPublicId(publicId: string, viewerUserId: string) {
    const rows = await this.database.sql<CampaignRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      where pc.public_id = ${publicId}
      limit 1
    `;
    if (!rows[0]) return null;
    const joined = (
      await this.database.sql<{ exists: boolean }[]>`
        select exists(
          select 1 from promo_campaign_participations
          where campaign_id = ${rows[0].id} and user_id = ${viewerUserId}
        ) as exists
      `
    )[0];
    return { ...rows[0], viewer_joined: Boolean(joined?.exists) };
  }

  private async requireBusinessManager(userId: string, profilePublicId: string) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const row = (
      await this.database.sql<
        {
          id: string;
          organization_id: string;
          province_id: string;
          district_id: string;
          status: string;
          organization_status: string;
          type: string;
          role: string;
        }[]
      >`
        select op.id, op.organization_id, op.province_id, op.district_id, op.status,
          o.status as organization_status, o.type, om.role
        from organization_profiles op
        join organizations o on o.id = op.organization_id
        join organization_memberships om on om.organization_id = op.organization_id
          and (om.profile_id is null or om.profile_id = op.id)
          and om.user_id = ${userId} and om.status = 'active'
        where op.public_id = ${profilePublicId}
        limit 1
      `
    )[0];
    if (!row || !['owner', 'admin'].includes(row.role)) {
      throwCampaign('CAMPAIGN_MANAGER_ONLY', 'Business owner/admin only', 403);
    }
    if (
      row.type !== 'business' ||
      row.status !== 'active' ||
      row.organization_status !== 'active'
    ) {
      throwCampaign('BUSINESS_PROFILE_NOT_ACTIVE', 'Business profile is not active', 403);
    }
    return row;
  }

  private async requireManageable(
    userId: string,
    publicId: string,
    statuses: string[],
  ): Promise<CampaignRow> {
    const row = await this.byPublicId(publicId, userId);
    if (!row) throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    const membership = await this.membershipForOrg(userId, row.organization_id);
    if (!membership || !['owner', 'admin'].includes(membership.role)) {
      throwCampaign('CAMPAIGN_MANAGER_ONLY', 'Business owner/admin only', 403);
    }
    if (!statuses.includes(row.status)) {
      throwCampaign('CAMPAIGN_STATUS_INVALID', 'Campaign status is invalid', 400);
    }
    await this.requireBusinessManager(userId, row.organization_profile_public_id);
    return row;
  }

  private async requireReviewable(scope: ViewerScope, publicId: string, statuses: string[]) {
    const row = await this.byPublicId(publicId, scope.userId);
    if (!row) throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    if (!statuses.includes(row.status)) {
      throwCampaign('CAMPAIGN_STATUS_INVALID', 'Campaign status is invalid', 400);
    }
    if (
      !canAdminModerateOrganization(scope, {
        provinceId: row.province_id,
        districtId: row.district_id ?? row.province_id,
      })
    ) {
      throwCampaign('CAMPAIGN_NOT_FOUND', 'Campaign not found', 404);
    }
    return row;
  }

  private async requireMembership(userId: string, organizationPublicId: string, profile?: string) {
    const row = (
      await this.database.sql<{ role: string; organization_id: string }[]>`
        select om.role, o.id as organization_id
        from organizations o
        join organization_memberships om on om.organization_id = o.id
          and om.user_id = ${userId} and om.status = 'active'
        where o.public_id = ${organizationPublicId}
        and (${profile ?? null}::uuid is null or om.profile_id is null or om.profile_id=(select id from organization_profiles where public_id=${profile ?? null} and organization_id=o.id))
        order by (om.role in ('owner','admin')) desc
        limit 1
      `
    )[0];
    if (!row) throwCampaign('CAMPAIGN_FORBIDDEN', 'Not allowed', 403);
    return row;
  }

  private async membershipForOrg(userId: string, organizationId: string) {
    return (
      (
        await this.database.sql<{ role: string }[]>`
          select role from organization_memberships
          where organization_id = ${organizationId} and user_id = ${userId} and status = 'active'
          limit 1
        `
      )[0] ?? null
    );
  }

  private async hasMembership(userId: string, organizationId: string) {
    return Boolean(await this.membershipForOrg(userId, organizationId));
  }

  private async transition(
    campaign: CampaignRow,
    to: string,
    actorUserId: string,
    reason: string | null,
    extra?: { submitted?: boolean; approvedBy?: string; rejectionReason?: string },
  ) {
    const notices = await this.database.sql.begin(async (sql) => {
      const changed = await sql<{ id: string }[]>`
      update promo_campaigns set
        status = ${to}, revision = revision + 1,
        submitted_at = case when ${extra?.submitted ?? false} then now() else submitted_at end,
        approved_at = case when ${extra?.approvedBy ?? null}::uuid is null then approved_at else now() end,
        approved_by_user_id = coalesce(${extra?.approvedBy ?? null}::uuid, approved_by_user_id),
        rejection_reason = ${extra?.rejectionReason ?? null},
        updated_at = now()
      where id = ${campaign.id} and status = ${campaign.status} and revision = ${campaign.revision}
      returning id
      `;
      if (!changed.length)
        throwCampaign('CAMPAIGN_CHANGED', 'Campaign changed; refresh and try again', 409);
      await sql`
      insert into promo_campaign_status_history (campaign_id, from_status, to_status, actor_user_id, reason)
      values (${campaign.id}, ${campaign.status}, ${to}, ${actorUserId}, ${reason})
      `;
      if (
        campaign.status !== 'pending_approval' ||
        !['approved', 'active', 'rejected', 'changes_requested'].includes(to)
      )
        return [];
      const recipients = await sql<{ user_id: string }[]>`
        select o.owner_user_id as user_id from organizations o where o.id = ${campaign.organization_id}
        union select pc.created_by_user_id from promo_campaigns pc where pc.id = ${campaign.id}
        union select om.user_id from organization_memberships om
          where om.organization_id = ${campaign.organization_id} and om.status = 'active'
            and om.role in ('owner', 'admin')
            and (om.profile_id is null or om.profile_id = ${campaign.organization_profile_id})
      `;
      const decision = to === 'active' ? 'approved' : to;
      const targetPath = `/kuruluslarim/${campaign.organization_public_id}/kampanyalar`;
      const notices = await this.notifications.createDecisionInTransaction(sql, {
        recipientUserIds: recipients.map((recipient) => recipient.user_id),
        actorUserId,
        type: 'organization_campaign',
        entityType: 'promo_campaign',
        entityPublicId: campaign.public_id,
        decision,
        reason,
        title: campaign.title,
        targetPath,
        dedupeKey: `campaign.review:${campaign.public_id}:${campaign.revision}:${to}`,
      });
      // Keep the existing system inbox entry without producing a second notification.
      // The decision and both user-visible records must commit together.
      if (notices.length) {
        const approved = decision === 'approved';
        const subject = approved
          ? 'Kampanyanız onaylandı'
          : decision === 'changes_requested'
            ? 'Kampanyanızda düzeltme istendi'
            : 'Kampanyanız reddedildi';
        const body = approved
          ? `"${campaign.title}" kampanyanız incelenerek onaylandı. Aktif tarih aralığında üyeler kampanyaya katılabilir.`
          : `"${campaign.title}" kampanyanız için yönetim kararı: ${subject}. Gerekçe: ${reason}`;
        const templateKey = approved
          ? 'campaign_approved'
          : decision === 'changes_requested'
            ? 'moderation_decision'
            : 'campaign_rejected';
        await sql`
          insert into system_messages (
            recipient_user_id, template_key, subject, body, sender_label,
            entity_type, entity_public_id, cta_label, cta_path, metadata_json
          )
          select u.id, ${templateKey}, ${subject}, ${body}, 'SosyoSpark',
            'promo_campaign', ${campaign.public_id},
            ${approved ? 'Kampanyayı gör' : 'Kampanyayı düzenle'}, ${targetPath},
            ${JSON.stringify({ reviewDecision: decision, reason })}::jsonb
          from users u where u.id in ${sql(notices.map((notice) => notice.recipient_user_id))}
        `;
      }
      return notices;
    });
    this.notifications.announceCommitted(notices);
  }

  private async recordHistory(
    _unused: null,
    publicId: string,
    from: string | null,
    to: string,
    actorUserId: string,
    reason: string | null,
  ) {
    await this.database.sql`
      insert into promo_campaign_status_history (campaign_id, from_status, to_status, actor_user_id, reason)
      select id, ${from}, ${to}, ${actorUserId}, ${reason}
      from promo_campaigns where public_id = ${publicId}
    `;
  }

  private async participationByPublicIdInTx(sql: unknown, publicId: string, _userId: string) {
    const run = sql as DatabaseClient['sql'];
    const row = (
      await run<ParticipationRow[]>`
        ${this.database.sql.unsafe(PARTICIPATION_SELECT)}
        where p.public_id = ${publicId}
        limit 1
      `
    )[0];
    if (!row) throwCampaign('PARTICIPATION_NOT_FOUND', 'Participation not found', 404);
    return { participation: participationDto(row) };
  }
}

const CAMPAIGN_SELECT = `
  select pc.id, pc.public_id, pc.organization_id, o.public_id as organization_public_id,
    pc.organization_profile_id, op.public_id as organization_profile_public_id,
    op.slug as organization_slug, op.display_name as organization_name, op.logo_key as organization_logo_key,
    o.type as organization_type, o.status as organization_status, op.status as profile_status,
    pc.title, pc.description, pc.benefit_text, pc.terms_text, pc.category,
    pc.image_storage_key, pc.province_id, pr.name as province_name, pr.slug as province_slug,
    pc.district_id, d.name as district_name, d.slug as district_slug,
    pc.starts_at, pc.ends_at, pc.approved_at, pc.status, pc.rejection_reason, pc.revision, pc.created_at,
    false as viewer_joined,
    (select count(*) from promo_campaign_participations p where p.campaign_id = pc.id) as participant_count,
    (select count(*) from promo_campaign_participations p where p.campaign_id = pc.id and p.status = 'redeemed') as redeemed_count,
    (select count(*) from promo_campaign_participations p where p.campaign_id = pc.id and p.status = 'expired') as expired_count
  from promo_campaigns pc
  join organization_profiles op on op.id = pc.organization_profile_id
  join organizations o on o.id = pc.organization_id
  join provinces pr on pr.id = pc.province_id
  left join districts d on d.id = pc.district_id
`;

const PARTICIPATION_SELECT = `
  select p.public_id, pc.public_id as campaign_public_id, p.campaign_title,
    op.display_name as organization_name, op.slug as organization_slug, p.code, p.status,
    p.terms_text, p.benefit_text, p.expires_at, p.redeemed_at, p.created_at
  from promo_campaign_participations p
  join promo_campaigns pc on pc.id = p.campaign_id
  join organization_profiles op on op.id = pc.organization_profile_id
`;

function campaignDto(
  row: CampaignRow,
  _viewerUserId: string,
  includeCounts = false,
): PromoCampaign {
  return {
    publicId: row.public_id,
    organizationPublicId: row.organization_public_id,
    organizationProfilePublicId: row.organization_profile_public_id,
    organizationSlug: row.organization_slug,
    organizationName: row.organization_name,
    organizationLogoUrl: row.organization_logo_key
      ? `/api/v1/organizations/${row.organization_slug}/media/logo`
      : null,
    title: row.title,
    description: row.description,
    benefitText: row.benefit_text,
    termsText: row.terms_text,
    category: row.category,
    imageUrl: row.image_storage_key ? `/api/v1/campaigns/${row.public_id}/image` : null,
    province: { id: row.province_id, name: row.province_name, slug: row.province_slug },
    district: row.district_id
      ? { id: row.district_id, name: row.district_name ?? '', slug: row.district_slug ?? '' }
      : null,
    startsAt: iso(row.starts_at),
    endsAt: iso(row.ends_at),
    status: row.status,
    viewerJoined: Boolean(row.viewer_joined),
    ...(includeCounts
      ? {
          participantCount: Number(row.participant_count ?? 0),
          redeemedCount: Number(row.redeemed_count ?? 0),
          expiredCount: Number(row.expired_count ?? 0),
          rejectionReason: row.rejection_reason,
        }
      : {}),
    createdAt: iso(row.created_at),
    revision: row.revision,
  };
}

function participationDto(row: ParticipationRow): PromoParticipation {
  return {
    publicId: row.public_id,
    campaignPublicId: row.campaign_public_id,
    campaignTitle: row.campaign_title,
    organizationName: row.organization_name,
    organizationSlug: row.organization_slug,
    code: row.code,
    status: row.status,
    termsText: row.terms_text,
    benefitText: row.benefit_text,
    expiresAt: iso(row.expires_at),
    redeemedAt: row.redeemed_at ? iso(row.redeemed_at) : null,
    createdAt: iso(row.created_at),
  };
}

function isPublicCampaign(row: CampaignRow): boolean {
  const now = Date.now();
  return (
    row.status === 'active' &&
    row.organization_status === 'active' &&
    row.profile_status === 'active' &&
    new Date(row.starts_at).getTime() <= now &&
    new Date(row.ends_at).getTime() > now
  );
}

function isHistoricCampaign(row: CampaignRow): boolean {
  return (
    row.status === 'expired' &&
    Boolean(row.approved_at) &&
    row.organization_status === 'active' &&
    row.profile_status === 'active' &&
    new Date(row.ends_at).getTime() <= Date.now()
  );
}

function inViewerScope(row: CampaignRow, scope: ViewerScope): boolean {
  if (row.province_id !== scope.provinceId) return false;
  return row.district_id == null || row.district_id === scope.districtId;
}

function generateCampaignCode(): string {
  const bytes = randomBytes(6);
  let suffix = '';
  for (const byte of bytes) {
    suffix += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return `SPK-${suffix}`;
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function throwCampaign(code: string, message: string, status = 400): never {
  const http =
    status === 404
      ? HttpStatus.NOT_FOUND
      : status === 403
        ? HttpStatus.FORBIDDEN
        : status === 409
          ? HttpStatus.CONFLICT
          : status === 413
            ? HttpStatus.PAYLOAD_TOO_LARGE
            : status === 500
              ? HttpStatus.INTERNAL_SERVER_ERROR
              : HttpStatus.BAD_REQUEST;
  throw new HttpException({ code, message }, http);
}
