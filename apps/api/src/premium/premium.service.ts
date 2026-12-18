import { loadBenefits, loadEntitlements, premiumBadgeId } from './entitlements.js';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  GrantAdminPremium,
  PurchasePremiumRequest,
  RevokeAdminPremium,
  UpdatePremiumPlan,
  UpdatePremiumSettings,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import { FinancialLedgerService } from '../finance/finance.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

export const STANDARD_DAILY_STORY_LIMIT = 2;
export const PREMIUM_DAILY_STORY_LIMIT = 5;

@Injectable()
export class PremiumService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(FinancialLedgerService) ledger: FinancialLedgerService,
  ) {
    void ledger;
  }

  async plans(includeInactive = false) {
    const rows = await this.database.sql<
      {
        public_id: string;
        code: 'monthly' | 'yearly';
        active: boolean;
        price_kurus: string;
        duration_days: number;
      }[]
    >`
      select public_id, code, active, price_kurus::text, duration_days
      from premium_plans
      where (${includeInactive} or active = true)
      order by case code when 'monthly' then 1 else 2 end
    `;
    return rows.map(planDto);
  }

  async status(userId: string) {
    return {
      ...(await this.entitlements(userId)),
      activeSubscriptionPublicId: await this.activeId(userId),
    };
  }

  async history(userId: string) {
    const rows = await this.database.sql<
      {
        subscription_public_id: string;
        event_type: string;
        created_at: Date | string;
        plan_code: string;
        starts_at: Date | string;
        expires_at: Date | string;
        grant_source: string;
      }[]
    >`
      select ups.public_id as subscription_public_id, h.event_type, h.created_at, p.code as plan_code, ups.starts_at, ups.expires_at, ups.grant_source
      from premium_subscription_history h
      join user_premium_subscriptions ups on ups.id = h.subscription_id
      join premium_plans p on p.id=ups.plan_id
      where ups.user_id = ${userId}
      order by h.created_at desc, (h.event_type='admin_replaced') asc, h.id desc
      limit 100
    `;
    return rows.map((row) => ({
      subscriptionPublicId: row.subscription_public_id,
      eventType: row.event_type,
      planCode: row.plan_code,
      startsAt: iso(row.starts_at),
      expiresAt: iso(row.expires_at),
      source: row.grant_source,
      createdAt: iso(row.created_at),
    }));
  }

  async purchase(userId: string, input: PurchasePremiumRequest): Promise<never> {
    void userId;
    void input;
    throwPremium('DIRECT_IYZICO_PURCHASE_REQUIRED', 'Use direct iyzico checkout', 410);
  }

  async grantByAdmin(actorUserId: string, targetUserId: string, input: GrantAdminPremium) {
    if (typeof actorUserId !== 'string' || actorUserId.trim().length === 0) {
      throwPremium('ADMIN_ONLY', 'Admin only', 403);
    }
    await this.assertSuperAdmin(actorUserId);
    await this.expireUser(targetUserId);
    await this.database.sql.begin(async (sql) => {
      const [target] = await sql<{ id: string }[]>`
        select id from users where id = ${targetUserId} and account_kind = 'member' for update
      `;
      if (!target) throwPremium('PREMIUM_TARGET_NOT_FOUND', 'Premium target not found', 404);
      const [plan] = await sql<{ id: string; public_id: string; duration_days: number }[]>`
        select id, public_id, duration_days from premium_plans
        where public_id = ${input.planPublicId} and active = true
        for update
      `;
      if (!plan) throwPremium('PREMIUM_PLAN_NOT_FOUND', 'Premium plan not found', 404);
      const [active] = await sql<{ id: string; expires_at: Date | string }[]>`
        select id, expires_at from user_premium_subscriptions
        where user_id = ${targetUserId} and status = 'active'
        for update
      `;
      const now = new Date();
      const base = active && new Date(active.expires_at) > now ? new Date(active.expires_at) : now;
      const expiresAt = new Date(base.getTime() + plan.duration_days * 86_400_000);
      if (active) {
        await sql`
          update user_premium_subscriptions set status = 'cancelled', updated_at = now()
          where id = ${active.id}
        `;
        await sql`
          insert into premium_subscription_history (subscription_id, event_type, actor_user_id)
          values (${active.id}, 'admin_replaced', ${actorUserId})
        `;
      }
      const [created] = await sql<{ id: string; public_id: string }[]>`
        insert into user_premium_subscriptions (
          user_id, plan_id, status, starts_at, expires_at, purchase_ledger_transaction_id,
          grant_source, granted_by_user_id, grant_reason
        ) values (
          ${targetUserId}, ${plan.id}, 'active', ${now.toISOString()}, ${expiresAt.toISOString()},
          null, 'admin', ${actorUserId}, ${input.reason}
        )
        returning id, public_id
      `;
      if (!created) throwPremium('PREMIUM_GRANT_FAILED', 'Premium grant failed');
      await sql`
        insert into premium_subscription_history (subscription_id, event_type, actor_user_id)
        values (${created.id}, ${active ? 'admin_extended' : 'admin_granted'}, ${actorUserId})
      `;
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (
          ${actorUserId}, ${active ? 'premium.change' : 'premium.grant'}, 'user', ${targetUserId},
          ${JSON.stringify({ planPublicId: plan.public_id, subscriptionPublicId: created.public_id, reason: input.reason })}::jsonb,
          ${auditScopeColumns(sql, actorUserId)}
        )
      `;
    });
    return this.status(targetUserId);
  }

  async revokeByAdmin(actorUserId: string, targetUserId: string, input: RevokeAdminPremium) {
    await this.assertSuperAdmin(actorUserId);
    await this.database.sql.begin(async (sql) => {
      await sql`select id from users where id = ${targetUserId} for update`;
      const [active] = await sql<{ id: string; public_id: string }[]>`
        select id, public_id from user_premium_subscriptions
        where user_id = ${targetUserId} and status = 'active' and expires_at > now()
        for update
      `;
      if (!active)
        throwPremium('PREMIUM_SUBSCRIPTION_NOT_FOUND', 'Premium subscription not found', 404);
      await sql`
        update user_premium_subscriptions set status = 'cancelled', updated_at = now()
        where id = ${active.id}
      `;
      await sql`
        insert into premium_subscription_history (subscription_id, event_type, actor_user_id)
        values (${active.id}, 'admin_revoked', ${actorUserId})
      `;
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (
          ${actorUserId}, 'premium.revoke', 'user', ${targetUserId},
          ${JSON.stringify({ subscriptionPublicId: active.public_id, reason: input.reason })}::jsonb,
          ${auditScopeColumns(sql, actorUserId)}
        )
      `;
    });
    return this.status(targetUserId);
  }

  async entitlements(userId: string) {
    await this.expireUser(userId);
    return loadEntitlements(this.database.sql, userId);
  }

  async getShowcaseAccessState(userId: string): Promise<'active' | 'grace' | 'expired'> {
    await this.expireUser(userId);
    const [config] = await this.database.sql<
      { showcase_enabled: boolean }[]
    >`select showcase_enabled from premium_entitlement_settings where id = true`;
    if (!config?.showcase_enabled) return 'expired';
    const active = (
      await this.database.sql<{ id: string }[]>`
        select id from user_premium_subscriptions
        where user_id = ${userId} and status = 'active' and expires_at > now()
        limit 1
      `
    )[0];
    if (active) return 'active';

    const latest = (
      await this.database.sql<{ expires_at: Date | string }[]>`
        select expires_at from user_premium_subscriptions
        where user_id = ${userId}
          and status in ('active', 'expired')
        order by expires_at desc
        limit 1
      `
    )[0];

    if (!latest) return 'expired';

    const expiry = new Date(latest.expires_at).getTime();
    const gracePeriodMs = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() < expiry + gracePeriodMs) {
      return 'grace';
    }

    return 'expired';
  }

  async assertCanCreateGroup(userId: string): Promise<void> {
    const entitlements = await this.entitlements(userId);
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from groups
      where creator_user_id = ${userId} and status <> 'archived'
    `;
    if (Number(rows[0]?.count ?? '0') >= entitlements.groupCreationLimit) {
      throwPremium('GROUP_CREATION_LIMIT_REACHED', 'Group creation limit reached', 403);
    }
  }

  async assertPostMediaLimit(userId: string, count: number): Promise<void> {
    const entitlements = await this.entitlements(userId);
    if (count > entitlements.postMediaLimit) {
      throwPremium('POST_MEDIA_LIMIT_EXCEEDED', 'Post media limit exceeded', 400);
    }
  }

  async settingsForAdmin(actorUserId: string) {
    await this.assertSuperAdmin(actorUserId);
    return loadBenefits(this.database.sql);
  }

  async updateSettings(actorUserId: string, input: UpdatePremiumSettings) {
    await this.assertSuperAdmin(actorUserId);
    await this.database.sql.begin(async (sql) => {
      const [before] =
        await sql`select * from premium_entitlement_settings where id = true for update`;
      if (
        !before ||
        (input.standardGroupCreationLimit ?? before.standard_group_creation_limit) >
          (input.premiumGroupCreationLimit ?? before.premium_group_creation_limit) ||
        (input.standardPostMediaLimit ?? before.standard_post_media_limit) >
          (input.premiumPostMediaLimit ?? before.premium_post_media_limit) ||
        (input.standardDailyStoryLimit ?? before.standard_daily_story_limit) >
          (input.premiumDailyStoryLimit ?? before.premium_daily_story_limit) ||
        (input.standardInterestPostDailyLimit ?? before.standard_interest_post_daily_limit) >
          (input.premiumInterestPostDailyLimit ?? before.premium_interest_post_daily_limit)
      )
        throwPremium('INVALID_PREMIUM_LIMITS', 'Premium limits cannot be below standard limits');
      if (input.premiumBadgeEnabled !== undefined) {
        const [badge] =
          await sql`select id,active from badge_definitions where id = ${premiumBadgeId(this.database.sql)} for update`;
        if (!badge && input.premiumBadgeEnabled)
          throwPremium('PREMIUM_BADGE_MISSING', 'Premium badge is missing');
        before.premium_badge_enabled = badge?.active ?? false;
        if (badge && badge.active !== input.premiumBadgeEnabled)
          await sql`update badge_definitions set active = ${input.premiumBadgeEnabled}, updated_at = now() where id = ${badge.id}`;
      }
      await sql`
      update premium_entitlement_settings set
        premium_ad_free = coalesce(${input.premiumAdFree ?? null}, premium_ad_free),
        standard_daily_story_limit = coalesce(${input.standardDailyStoryLimit ?? null}, standard_daily_story_limit),
        premium_daily_story_limit = coalesce(${input.premiumDailyStoryLimit ?? null}, premium_daily_story_limit),
        standard_group_creation_limit = coalesce(${input.standardGroupCreationLimit ?? null}, standard_group_creation_limit),
        premium_group_creation_limit = coalesce(${input.premiumGroupCreationLimit ?? null}, premium_group_creation_limit),
        standard_post_media_limit = coalesce(${input.standardPostMediaLimit ?? null}, standard_post_media_limit),
        premium_post_media_limit = coalesce(${input.premiumPostMediaLimit ?? null}, premium_post_media_limit),
        showcase_enabled = coalesce(${input.showcaseEnabled ?? null}, showcase_enabled),
        standard_interest_post_daily_limit = coalesce(${input.standardInterestPostDailyLimit ?? null}, standard_interest_post_daily_limit),
        premium_interest_post_daily_limit = coalesce(${input.premiumInterestPostDailyLimit ?? null}, premium_interest_post_daily_limit),
        updated_by_user_id = ${actorUserId},
        updated_at = now()
      where id = true
    `;
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, metadata, province_id, district_id)
        values (${actorUserId}, 'premium.settings.update', 'premium_settings',
          ${JSON.stringify({ before, changes: input })}::jsonb,
          ${auditScopeColumns(sql, actorUserId)})
      `;
    });
    return loadBenefits(this.database.sql);
  }

  async updatePlan(actorUserId: string, publicId: string, input: UpdatePremiumPlan) {
    await this.assertSuperAdmin(actorUserId);
    await this.database.sql`
      update premium_plans set
        active = coalesce(${input.active ?? null}, active),
        price_kurus = coalesce(${input.priceKurus ?? null}, price_kurus),
        duration_days = coalesce(${input.durationDays ?? null}, duration_days),
        updated_at = now()
      where public_id = ${publicId}
    `;
    return this.plans(true);
  }

  private async expireUser(userId: string): Promise<void> {
    await this.database.sql.begin((sql) => this.expireUserInTx(sql, userId));
  }

  private async expireUserInTx(sql: Query, userId: string): Promise<void> {
    const rows = await sql<{ id: string }[]>`
      update user_premium_subscriptions
      set status = 'expired', updated_at = now()
      where user_id = ${userId} and status = 'active' and expires_at <= now()
      returning id
    `;
    for (const row of rows) {
      await sql`
        insert into premium_subscription_history (subscription_id, event_type, actor_user_id)
        values (${row.id}, 'expired', null)
      `;
    }
  }

  private async activeId(userId: string): Promise<string | null> {
    const row = (
      await this.database.sql<{ public_id: string }[]>`
        select public_id from user_premium_subscriptions
        where user_id = ${userId} and status = 'active' and expires_at > now()
        limit 1
      `
    )[0];
    return row?.public_id ?? null;
  }

  private async assertSuperAdmin(userId: string): Promise<void> {
    const rows = await this.database.sql<{ id: string }[]>`
      select id from platform_role_assignments
      where user_id = ${userId} and role = 'super_admin' and active = true and revoked_at is null
      limit 1
    `;
    if (rows.length === 0) throwPremium('ADMIN_ONLY', 'Admin only', 403);
  }
}

function planDto(row: {
  public_id: string;
  code: 'monthly' | 'yearly';
  active: boolean;
  price_kurus: string;
  duration_days: number;
}) {
  return {
    publicId: row.public_id,
    code: row.code,
    active: row.active,
    priceKurus: row.price_kurus,
    durationDays: row.duration_days,
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function throwPremium(code: string, message: string, status = HttpStatus.BAD_REQUEST): never {
  throw new HttpException({ code, message }, status);
}
