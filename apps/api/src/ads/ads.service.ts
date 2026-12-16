import { acceptsAds } from '../premium/entitlements.js';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type {
  ActivateAdCampaign,
  CreateAdCampaign,
  UpdateAdCampaign,
  UpdateAdPricingRule,
} from '@sosyospark/contracts';
import type { DatabaseClient, PublicationNotification } from '@sosyospark/database';
import { FinancialLedgerService } from '../finance/finance.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { createAdBannerDerivatives, type AdBannerVariant } from '../posts/image-derivatives.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { rejectAutomaticAdPurchase } from './manual-ad-policy.js';
import { manualAdAudience } from './manual-ad-audience.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

@Injectable()
export class AdsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async pricing(includeInactive = false) {
    const rows = await this.database.sql<
      {
        public_id: string;
        scope: 'province' | 'district';
        duration_days: number;
        price_kurus: string;
        active: boolean;
      }[]
    >`
      select code as public_id, 'district' as scope, duration_days, price_kurus::text, (price_kurus is not null) as active
      from ad_packages
      where (${includeInactive} or price_kurus is not null)
      order by duration_days asc
    `;
    return rows.map(ruleDto);
  }

  async create(userId: string, input: CreateAdCampaign) {
    rejectAutomaticAdPurchase('ad_purchase');
    return {
      campaign: await this.database.sql.begin((sql) => this.createInTx(sql, userId, input)),
    };
  }

  async totals(userId: string) {
    return this.database.sql<{ profile: string; active: number; scheduled: number }[]>`
 select op.public_id as profile,
 (count(*) filter(where ac.status='active' and ac.starts_at<=now() and ac.ends_at>now()) +
 (select count(*) from manual_ads a where a.organization_profile_id=op.id and a.active and op.status='active'
 and exists(select 1 from organizations o where o.id=op.organization_id and o.status='active' and o.type='business')
 and exists(select 1 from organization_memberships m where m.organization_id=op.organization_id and (m.profile_id is null or m.profile_id=op.id) and m.user_id=${userId} and m.status='active' and m.role in ('owner','admin'))))::int as active,
 count(*) filter(where ac.status='scheduled' and ac.ends_at>now() or (ac.status='active' and ac.starts_at>now()))::int as scheduled
 from organization_profiles op left join ad_campaigns ac on ac.organization_profile_id=op.id
 where exists (select 1 from organization_memberships om where om.organization_id=op.organization_id and (om.profile_id is null or om.profile_id=op.id) and om.user_id=${userId} and om.status='active')
 group by op.id,op.public_id`;
  }
  async mine(userId: string) {
    const rows = await this.database.sql<AdRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      join organization_profiles viewer_op on viewer_op.id = ac.organization_profile_id
      join organization_memberships om on om.organization_id = viewer_op.organization_id
        and (om.profile_id is null or om.profile_id = viewer_op.id)
        and om.user_id = ${userId} and om.status = 'active'
      order by ac.created_at desc
      limit 100
    `;
    return rows.map(campaignDto);
  }

  async get(userId: string, publicId: string) {
    const rows = await this.database.sql<AdRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      join organization_profiles viewer_op on viewer_op.id = ac.organization_profile_id
      join organization_memberships om on om.organization_id = viewer_op.organization_id
        and (om.profile_id is null or om.profile_id = viewer_op.id)
        and om.user_id = ${userId} and om.status = 'active'
      where ac.public_id = ${publicId}
      limit 1
    `;
    if (!rows[0]) throwAd('AD_NOT_FOUND', 'Ad not found', 404);
    return campaignDto(rows[0]);
  }

  async update(userId: string, publicId: string, input: UpdateAdCampaign) {
    const campaign = await this.requireManageable(userId, publicId, ['draft', 'rejected']);
    await this.database.sql`
      update ad_campaigns set
        title = coalesce(${input.title ?? null}, title),
        body = coalesce(${input.body ?? null}, body),
        starts_at = coalesce(${input.startsAt ?? null}, starts_at),
        ends_at = case when ${input.startsAt ?? null}::timestamptz is null then ends_at
          else (${input.startsAt ?? null}::timestamptz + (ends_at - starts_at)) end,
        updated_at = now()
      where id = ${campaign.id}
    `;
    return this.get(userId, publicId);
  }

  async submit(userId: string, publicId: string) {
    rejectAutomaticAdPurchase('ad_purchase');
    const campaign = await this.requireManageable(userId, publicId, ['draft', 'rejected']);
    await this.transition(campaign.id, campaign.status, 'pending_approval', userId, null);
    return this.get(userId, publicId);
  }

  async activate(userId: string, publicId: string, input: ActivateAdCampaign): Promise<never> {
    void userId;
    void publicId;
    void input;
    throwAd('MANUAL_AD_CONTACT_REQUIRED', 'Contact support to advertise', 410);
  }

  async cancel(userId: string, publicId: string) {
    const draftKeys: string[] = [];
    await this.database.sql.begin(async (sql) => {
      const campaign = await this.requireManageableInTx(sql, userId, publicId, [
        'draft',
        'pending_approval',
        'approved',
        'scheduled',
        'active',
        'cancelled',
      ]);
      if (campaign.status === 'cancelled') return;
      const [direct] = await sql`select id from payment_intents where purpose = 'ad_purchase'
        and product_snapshot->>'campaignId' = ${campaign.id} and status in ('created','pending','succeeded')`;
      if (direct)
        throwAd(
          'AD_PURCHASE_NOT_CANCELLABLE',
          'Satın alınan reklam iptal edilemez; para iadesi yoktur.',
          409,
        );
      if (campaign.status === 'draft') draftKeys.push(...storageKeys(campaign));
      if (campaign.status === 'active' || new Date(campaign.starts_at) <= new Date()) {
        await this.transitionInTx(
          sql,
          campaign.id,
          campaign.status,
          'cancelled',
          userId,
          'cancelled_after_start_no_refund',
        );
        return;
      }
      if (campaign.payment_ledger_transaction_public_id) {
        await this.refundAdPaymentInTx(sql, {
          actorUserId: userId,
          campaignPublicId: publicId,
          sourceTransactionPublicId: campaign.payment_ledger_transaction_public_id,
        });
      }
      if (draftKeys.length > 0) {
        await sql`
          update ad_campaigns
          set image_storage_key = null, image_mobile_storage_key = null, updated_at = now()
          where id = ${campaign.id}
        `;
      }
      await this.transitionInTx(
        sql,
        campaign.id,
        campaign.status,
        'cancelled',
        userId,
        'cancelled_before_start',
      );
    });
    for (const key of draftKeys) await this.deleteBestEffort(key);
    return { ok: true };
  }

  async uploadImage(userId: string, publicId: string, body: Buffer, declaredMimeType?: string) {
    if (body.length === 0) throwAd('AD_IMAGE_EMPTY', 'Ad image is empty', 400);
    if (body.length > this.env.POST_MEDIA_MAX_BYTES) {
      throwAd('PAYLOAD_TOO_LARGE', 'Ad image is too large', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    let derivatives: Awaited<ReturnType<typeof createAdBannerDerivatives>>;
    try {
      derivatives = await createAdBannerDerivatives(body);
    } catch (error) {
      throwAd(
        error instanceof Error ? error.message : 'AD_IMAGE_INVALID',
        'Unsupported or invalid image',
        400,
      );
    }
    if (declaredMimeType?.toLowerCase() !== derivatives.source.mimeType) {
      throwAd('AD_IMAGE_MIME_MISMATCH', 'Declared media type does not match file signature', 400);
    }
    const desktopKey = this.storage.createAdImageKey(publicId, 'webp', 'desktop');
    const mobileKey = this.storage.createAdImageKey(publicId, 'webp', 'mobile');
    let oldKeys: string[] = [];
    try {
      const campaign = await this.requireManageable(userId, publicId, [
        'draft',
        'rejected',
        'pending_approval',
        'approved',
        'scheduled',
      ]);
      oldKeys = storageKeys(campaign);
      await this.storage.putObject({
        key: desktopKey,
        body: derivatives.desktop,
        mimeType: 'image/webp',
      });
      await this.storage.putObject({
        key: mobileKey,
        body: derivatives.mobile,
        mimeType: 'image/webp',
      });
      await this.database.sql`
        update ad_campaigns
        set image_storage_key = ${desktopKey},
            image_mobile_storage_key = ${mobileKey},
            updated_at = now()
        where id = ${campaign.id}
      `;
    } catch (error) {
      await this.deleteBestEffort(desktopKey);
      await this.deleteBestEffort(mobileKey);
      throw error;
    }
    for (const key of oldKeys) {
      if (key !== desktopKey && key !== mobileKey) await this.deleteBestEffort(key);
    }
    return this.get(userId, publicId);
  }

  async removeImage(userId: string, publicId: string) {
    let oldKeys: string[] = [];
    await this.database.sql.begin(async (sql) => {
      const campaign = await this.requireManageableInTx(sql, userId, publicId, [
        'draft',
        'rejected',
        'pending_approval',
        'approved',
        'scheduled',
      ]);
      oldKeys = storageKeys(campaign);
      await sql`
        update ad_campaigns
        set image_storage_key = null, image_mobile_storage_key = null, updated_at = now()
        where id = ${campaign.id}
      `;
    });
    for (const key of oldKeys) await this.deleteBestEffort(key);
    return this.get(userId, publicId);
  }

  async pending(scope: ViewerScope) {
    const rows = await this.database.sql<AdRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      where ac.status = 'pending_approval'
        and (
          ${scope.platformRole} = 'super_admin'
          or (${scope.platformRole} = 'province_admin' and ac.province_id = ${scope.adminProvinceId})
          or (${scope.platformRole} = 'district_admin' and ac.province_id = ${scope.adminProvinceId} and ac.district_id = ${scope.adminDistrictId})
        )
      order by ac.created_at asc
      limit 100
    `;
    return rows.map(campaignDto);
  }

  async approve(scope: ViewerScope, publicId: string) {
    const campaign = await this.requireReviewable(scope, publicId, ['pending_approval']);
    await this.transition(campaign.id, campaign.status, 'approved', scope.userId, null, {
      reviewedBy: scope.userId,
    });
    return campaignDto((await this.byPublicId(publicId))!);
  }

  async reject(scope: ViewerScope, publicId: string, reason: string) {
    reason = reason.trim();
    if (!reason) throwAd('REASON_REQUIRED', 'A rejection reason is required', 400);
    const campaign = await this.requireReviewable(scope, publicId, ['pending_approval']);
    await this.transition(campaign.id, campaign.status, 'rejected', scope.userId, reason, {
      reviewedBy: scope.userId,
      rejectionReason: reason,
    });
    return campaignDto((await this.byPublicId(publicId))!);
  }

  async suspend(scope: ViewerScope, publicId: string) {
    const campaign = await this.requireReviewable(scope, publicId, ['scheduled', 'active']);
    await this.transition(campaign.id, campaign.status, 'suspended', scope.userId, 'admin_suspend');
    return campaignDto((await this.byPublicId(publicId))!);
  }

  async sponsoredForScope(scope: ViewerScope) {
    const ads = await this.placementForScope(scope, 1);
    return ads[0] ?? null;
  }

  async placementForScope(scope: ViewerScope, limit = 2) {
    const rows = await this.database.sql<
      {
        public_id: string;
        title: string;
        body: string;
        target_scope: 'province' | 'district' | 'custom';
        target_provinces: string[] | null;
        target_url: string | null;
        image_storage_key: string | null;
        image_mobile_storage_key: string | null;
        organization_name: string | null;
        organization_slug: string | null;
      }[]
    >`
      select * from (
        select a.public_id, a.title, a.body, a.target_scope, a.target_provinces, a.target_url,
          a.image_storage_key, a.image_mobile_storage_key,
          op.display_name as organization_name, op.slug as organization_slug,
          row_number() over (partition by (a.target_scope = 'district') order by random()) as slot_rank
        from manual_ads a
        left join organization_profiles op on op.id = a.organization_profile_id
        left join organizations o on o.id = op.organization_id
        where a.active
          and (op.id is null or (op.status = 'active' and o.status = 'active' and o.type = 'business'))
          and ${manualAdAudience(this.database.sql, scope)}
      ) eligible where slot_rank = 1
      order by (target_scope = 'district')
      limit ${Math.max(0, Math.min(2, limit))}
    `;
    return rows.map((row) => ({
      type: 'sponsored' as const,
      managed: true,
      publicId: row.public_id,
      title: row.title,
      body: row.body,
      labelKey: 'sponsored' as const,
      targetScope: row.target_scope,
      targetUrl: row.target_url,
      imageUrl: row.image_storage_key ? `/api/v1/manual-ads/${row.public_id}/image` : null,
      imageMobileUrl: row.image_storage_key
        ? `/api/v1/manual-ads/${row.public_id}/image?variant=mobile`
        : null,
      organizationName: row.organization_name ?? row.title,
      organizationSlug: row.organization_slug ?? '',
      ctaLabel: 'İncele',
      ctaPath:
        row.target_url ?? (row.organization_slug ? `/isletmeler/${row.organization_slug}` : ''),
    }));
  }

  async recordImpression(scope: ViewerScope, publicId: string) {
    return this.recordDelivery(scope, publicId, 'impression');
  }

  async recordClick(scope: ViewerScope, publicId: string) {
    return this.recordDelivery(scope, publicId, 'click');
  }

  async publicImage(scope: ViewerScope, publicId: string, variant: AdBannerVariant = 'desktop') {
    await this.refreshActiveStates();
    const row = (
      await this.database.sql<
        {
          image_storage_key: string | null;
          image_mobile_storage_key: string | null;
          organization_profile_id: string;
          province_id: string;
          district_id: string | null;
          target_scope: string;
          status: string;
        }[]
      >`
        select image_storage_key, image_mobile_storage_key, organization_profile_id,
          province_id, district_id, target_scope, status
        from ad_campaigns
        where public_id = ${publicId}
        limit 1
      `
    )[0];
    const key =
      variant === 'mobile'
        ? (row?.image_mobile_storage_key ?? row?.image_storage_key)
        : row?.image_storage_key;
    if (!row || !key) throwAd('AD_IMAGE_NOT_FOUND', 'Ad image not found', 404);
    const inScope =
      row.status === 'active' &&
      row.province_id === scope.provinceId &&
      (row.target_scope !== 'district' || row.district_id === scope.districtId);
    if (!inScope) {
      const manager = (
        await this.database.sql<{ ok: boolean }[]>`
          select exists (
            select 1
            from organization_profiles op
            join organization_memberships om on om.organization_id = op.organization_id
              and (om.profile_id is null or om.profile_id = op.id)
              and om.user_id = ${scope.userId} and om.status = 'active'
              and om.role in ('owner', 'admin')
            where op.id = ${row.organization_profile_id}
          ) as ok
        `
      )[0];
      if (!manager?.ok) throwAd('AD_IMAGE_NOT_FOUND', 'Ad image not found', 404);
    }
    return this.storage.getObject(key);
  }

  private async recordDelivery(scope: ViewerScope, publicId: string, kind: 'impression' | 'click') {
    await this.refreshActiveStates();
    const rows =
      kind === 'impression'
        ? await this.database.sql<{ public_id: string }[]>`
            update ad_campaigns
            set impressions = impressions + 1
            where public_id = ${publicId} and ${acceptsAds(this.database.sql, scope.userId)}
              and status = 'active'
              and starts_at <= now() and ends_at > now()
              and province_id = ${scope.provinceId}
              and (target_scope = 'province' or district_id = ${scope.districtId})
            returning public_id
          `
        : await this.database.sql<{ public_id: string }[]>`
            update ad_campaigns
            set clicks = clicks + 1
            where public_id = ${publicId} and ${acceptsAds(this.database.sql, scope.userId)}
              and status = 'active'
              and starts_at <= now() and ends_at > now()
              and province_id = ${scope.provinceId}
              and (target_scope = 'province' or district_id = ${scope.districtId})
            returning public_id
          `;
    if (!rows[0]) throwAd('AD_NOT_FOUND', 'Ad not found', 404);
    return { ok: true as const };
  }

  async updatePricing(actorUserId: string, publicId: string, input: UpdateAdPricingRule) {
    await this.assertSuperAdmin(actorUserId);
    if (
      !['weekly', 'monthly'].includes(publicId) ||
      !input.priceKurus ||
      !/^[1-9][0-9]*$/.test(input.priceKurus)
    )
      throwAd('AD_PACKAGE_PRICE_INVALID', 'Pozitif paket fiyatı gerekli.', 400);
    await this.database.sql`
      update ad_packages
      set price_kurus = coalesce(${input.priceKurus ?? null}, price_kurus),
          updated_by_user_id = ${actorUserId}, updated_at = now()
      where code = ${publicId}
    `;
    return this.pricing(true);
  }

  async assertSuperAdminForRead(userId: string): Promise<void> {
    await this.assertSuperAdmin(userId);
  }

  private async createInTx(sql: Query, userId: string, input: CreateAdCampaign) {
    const profile = await this.requireBusinessManagerInTx(
      sql,
      userId,
      input.organizationProfilePublicId,
    );
    if (
      profile.status !== 'active' ||
      profile.organization_status !== 'active' ||
      profile.type !== 'business'
    ) {
      throwAd('BUSINESS_PROFILE_NOT_ACTIVE', 'Business profile is not active', 403);
    }
    if (input.provinceId !== profile.province_id)
      throwAd('AD_TARGET_OUT_OF_SCOPE', 'Target is out of business scope', 403);
    if (input.targetScope === 'district' && input.districtId !== profile.district_id) {
      throwAd('AD_TARGET_OUT_OF_SCOPE', 'Target is out of business scope', 403);
    }
    if (input.targetScope === 'province' && input.districtId)
      throwAd('AD_TARGET_INVALID', 'Province ad cannot include district');
    const rule = (
      await sql<
        { id: string; scope: 'province' | 'district'; duration_days: number; price_kurus: string }[]
      >`
        select code as id, ${input.targetScope} as scope, duration_days, price_kurus::text
        from ad_packages
        where code = ${input.pricingRulePublicId} and price_kurus is not null
        limit 1
      `
    )[0];
    if (!rule || rule.scope !== input.targetScope)
      throwAd('AD_PRICING_NOT_FOUND', 'Pricing rule not found', 400);
    const startsAt = new Date(input.startsAt);
    if (startsAt.getTime() < Date.now() - 60_000)
      throwAd('AD_START_IN_PAST', 'Start date is in the past', 400);
    const endsAt = new Date(startsAt.getTime() + rule.duration_days * 24 * 60 * 60 * 1000);
    const row = (
      await sql<AdRow[]>`
        insert into ad_campaigns (
          organization_profile_id, created_by_user_id, title, body, target_scope,
          province_id, district_id, starts_at, ends_at, price_kurus, package_code, package_duration_days
        )
        values (
          ${profile.id}, ${userId}, ${input.title}, ${input.body}, ${input.targetScope},
          ${input.provinceId}, ${input.targetScope === 'district' ? (input.districtId ?? null) : null},
          ${startsAt.toISOString()}, ${endsAt.toISOString()}, ${rule.price_kurus}, ${rule.id}, ${rule.duration_days}
        )
        returning id, public_id, organization_profile_id, ${input.organizationProfilePublicId}::uuid as organization_profile_public_id,
          title, body, target_scope, province_id, district_id, starts_at, ends_at, status,
          price_kurus::text, null::uuid as payment_ledger_transaction_public_id,
          image_storage_key, image_mobile_storage_key, rejection_reason, created_at
      `
    )[0];
    if (!row) throwAd('AD_CREATE_FAILED', 'Ad campaign could not be created');
    await sql`
      insert into ad_status_history (campaign_id, from_status, to_status, actor_user_id)
      values (${row.id}, null, 'draft', ${userId})
    `;
    return campaignDto(row);
  }

  private async requireBusinessManagerInTx(sql: Query, userId: string, profilePublicId: string) {
    const row = (
      await sql<
        {
          id: string;
          public_id: string;
          province_id: string;
          district_id: string;
          status: string;
          organization_status: string;
          type: string;
          role: string;
        }[]
      >`
        select op.id, op.public_id, op.province_id, op.district_id, op.status,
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
    if (!row || !['owner', 'admin'].includes(row.role))
      throwAd('BUSINESS_MANAGER_ONLY', 'Business owner/admin only', 403);
    return row;
  }

  private async requireManageable(userId: string, publicId: string, statuses: string[]) {
    return this.database.sql.begin((sql) =>
      this.requireManageableInTx(sql, userId, publicId, statuses),
    );
  }

  private async requireManageableInTx(
    sql: Query,
    userId: string,
    publicId: string,
    statuses: string[],
  ) {
    const rows = await sql<AdRow[]>`
      ${sql.unsafe(CAMPAIGN_SELECT)}
      join organization_profiles viewer_op on viewer_op.id = ac.organization_profile_id
      join organization_memberships om on om.organization_id = viewer_op.organization_id
        and (om.profile_id is null or om.profile_id = viewer_op.id)
        and om.user_id = ${userId} and om.status = 'active' and om.role in ('owner', 'admin')
      where ac.public_id = ${publicId}
      for update of ac
    `;
    const row = rows[0];
    if (!row) throwAd('AD_NOT_FOUND', 'Ad not found', 404);
    if (!statuses.includes(row.status)) throwAd('AD_STATUS_INVALID', 'Ad status is invalid', 400);
    return row;
  }

  private async refundAdPaymentInTx(
    sql: Query,
    input: {
      actorUserId: string;
      campaignPublicId: string;
      sourceTransactionPublicId: string;
    },
  ): Promise<void> {
    const source = (
      await sql<{ id: string; public_id: string }[]>`
        select id, public_id
        from ledger_transactions
        where public_id = ${input.sourceTransactionPublicId}
        for update
      `
    )[0];
    if (!source) throwAd('AD_PAYMENT_NOT_FOUND', 'Ad payment transaction not found', 404);
    const entries: Array<{
      account_id: string;
      direction: 'debit' | 'credit';
      amount_kurus: string;
    }> = await sql`
      select account_id, direction, amount_kurus::text
      from ledger_entries
      where transaction_id = ${source.id}
      order by created_at asc, id asc
    `;
    await this.ledger.postInTransaction(sql, {
      transactionType: 'ad_campaign_refund',
      correlationId: input.campaignPublicId,
      idempotencyActorId: input.actorUserId,
      idempotencyOperation: 'ads.cancel_refund',
      idempotencyKey: input.campaignPublicId,
      descriptionCode: 'ad_cancel_before_start_refund',
      createdByUserId: input.actorUserId,
      entries: entries.map((entry) => ({
        accountId: entry.account_id,
        direction: entry.direction === 'debit' ? 'credit' : 'debit',
        amountKurus: entry.amount_kurus,
      })),
    });
  }

  private async requireReviewable(scope: ViewerScope, publicId: string, statuses: string[]) {
    if (scope.platformRole !== 'super_admin')
      throwAd('AD_ADMIN_SCOPE_DENIED', 'Super admin required', 403);
    const row = await this.byPublicId(publicId);
    if (!row) throwAd('AD_NOT_FOUND', 'Ad not found', 404);
    if (!statuses.includes(row.status)) throwAd('AD_STATUS_INVALID', 'Ad status is invalid', 400);
    const allowed =
      scope.platformRole === 'super_admin' ||
      (scope.platformRole === 'province_admin' && scope.adminProvinceId === row.province_id) ||
      (scope.platformRole === 'district_admin' &&
        scope.adminProvinceId === row.province_id &&
        scope.adminDistrictId === row.district_id);
    if (!allowed) throwAd('AD_ADMIN_SCOPE_DENIED', 'Admin scope denied', 403);
    return row;
  }

  private async byPublicId(publicId: string) {
    const rows = await this.database.sql<AdRow[]>`
      ${this.database.sql.unsafe(CAMPAIGN_SELECT)}
      where ac.public_id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  private async transition(
    id: string,
    from: string,
    to: string,
    actorUserId: string,
    reason: string | null,
    extra?: { reviewedBy?: string; rejectionReason?: string },
  ) {
    const notices = await this.database.sql.begin((sql) =>
      this.transitionInTx(sql, id, from, to, actorUserId, reason, extra),
    );
    this.notifications.announceCommitted(notices);
  }

  private async transitionInTx(
    sql: Query,
    id: string,
    from: string,
    to: string,
    actorUserId: string,
    reason: string | null,
    extra?: { reviewedBy?: string; rejectionReason?: string },
  ): Promise<PublicationNotification[]> {
    const changed = await sql`
      update ad_campaigns set status = ${to},
        reviewed_by_user_id = coalesce(${extra?.reviewedBy ?? null}, reviewed_by_user_id),
        reviewed_at = case when ${extra?.reviewedBy ?? null}::uuid is null then reviewed_at else now() end,
        rejection_reason = ${extra?.rejectionReason ?? null},
        updated_at = now()
      where id = ${id} and status = ${from}
      returning id
    `;
    if (!changed.length) throwAd('AD_CHANGED', 'Ad changed; refresh and try again', 409);
    const [history] = await sql`
      insert into ad_status_history (campaign_id, from_status, to_status, actor_user_id, reason)
      values (${id}, ${from}, ${to}, ${actorUserId}, ${reason})
      returning id
    `;
    if (from !== 'pending_approval' || !['approved', 'rejected'].includes(to)) return [];
    const [campaign] = await sql`
      select ac.public_id, ac.title, ac.created_by_user_id, ac.organization_profile_id,
        o.id as organization_id, o.public_id as organization_public_id, o.owner_user_id
      from ad_campaigns ac
      join organization_profiles op on op.id = ac.organization_profile_id
      join organizations o on o.id = op.organization_id
      where ac.id = ${id}
    `;
    const managers: { user_id: string }[] = await sql`
      select user_id from organization_memberships
      where organization_id = ${campaign.organization_id} and status = 'active'
        and role in ('owner', 'admin')
        and (profile_id is null or profile_id = ${campaign.organization_profile_id})
    `;
    return this.notifications.createDecisionInTransaction(sql, {
      recipientUserIds: [
        campaign.owner_user_id,
        campaign.created_by_user_id,
        ...managers.map((row) => row.user_id),
      ],
      actorUserId,
      type: 'ad_approval',
      entityType: 'ad_campaign',
      entityPublicId: campaign.public_id,
      decision: to,
      reason,
      title: campaign.title,
      targetPath: `/kuruluslarim/${campaign.organization_public_id}/reklamlar`,
      dedupeKey: `ad.review:${history.id}`,
    });
  }

  private async refreshActiveStates(): Promise<void> {
    await this.database.sql`
      update ad_campaigns set status = 'active', updated_at = now()
      where status = 'scheduled' and starts_at <= now() and ends_at > now()
    `;
    await this.database.sql`
      update ad_campaigns set status = 'completed', updated_at = now()
      where status in ('scheduled', 'active') and ends_at <= now()
    `;
  }

  private async deleteBestEffort(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch {
      // Cleanup is best-effort; DB state must remain authoritative.
    }
  }

  private async assertSuperAdmin(userId: string): Promise<void> {
    const rows = await this.database.sql<{ id: string }[]>`
      select id from platform_role_assignments
      where user_id = ${userId} and role = 'super_admin' and active = true and revoked_at is null
      limit 1
    `;
    if (rows.length === 0) throwAd('ADMIN_ONLY', 'Admin only', 403);
  }
}

interface AdRow {
  id: string;
  public_id: string;
  organization_profile_id: string;
  organization_profile_public_id: string;
  title: string;
  body: string;
  target_scope: 'province' | 'district';
  province_id: string;
  district_id: string | null;
  starts_at: Date | string;
  ends_at: Date | string;
  status: string;
  price_kurus: string;
  payment_ledger_transaction_public_id: string | null;
  image_storage_key: string | null;
  image_mobile_storage_key: string | null;
  rejection_reason: string | null;
  created_at: Date | string;
}

const CAMPAIGN_SELECT = `
  select ac.id, ac.public_id, ac.organization_profile_id, op.public_id as organization_profile_public_id,
    ac.title, ac.body, ac.target_scope, ac.province_id, ac.district_id, ac.starts_at, ac.ends_at,
    ac.status, ac.price_kurus::text, lt.public_id as payment_ledger_transaction_public_id,
    ac.image_storage_key, ac.image_mobile_storage_key, ac.rejection_reason, ac.created_at
  from ad_campaigns ac
  join organization_profiles op on op.id = ac.organization_profile_id
  left join ledger_transactions lt on lt.id = ac.payment_ledger_transaction_id
`;

function ruleDto(row: {
  public_id: string;
  scope: 'province' | 'district';
  duration_days: number;
  price_kurus: string;
  active: boolean;
}) {
  return {
    publicId: row.public_id,
    scope: row.scope,
    durationDays: row.duration_days,
    priceKurus: row.price_kurus,
    active: row.active,
  };
}

function campaignDto(row: AdRow) {
  return {
    purchased: Boolean(row.payment_ledger_transaction_public_id),
    publicId: row.public_id,
    organizationProfilePublicId: row.organization_profile_public_id,
    title: row.title,
    body: row.body,
    targetScope: row.target_scope,
    provinceId: row.province_id,
    districtId: row.district_id,
    startsAt: iso(row.starts_at),
    endsAt: iso(row.ends_at),
    status: row.status,
    priceKurus: row.price_kurus,
    imageUrl: row.image_storage_key ? `/api/v1/ads/${row.public_id}/image` : null,
    imageMobileUrl: row.image_storage_key
      ? `/api/v1/ads/${row.public_id}/image?variant=mobile`
      : null,
    rejectionReason: row.rejection_reason,
    createdAt: iso(row.created_at),
  };
}

function storageKeys(row: {
  image_storage_key: string | null;
  image_mobile_storage_key: string | null;
}): string[] {
  return [row.image_storage_key, row.image_mobile_storage_key].filter((key): key is string =>
    Boolean(key),
  );
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function throwAd(code: string, message: string, status = HttpStatus.BAD_REQUEST): never {
  throw new HttpException({ code, message }, status);
}
