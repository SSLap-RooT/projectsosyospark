import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  GrantAdminPremium,
  PurchasePremiumRequest,
  RevokeAdminPremium,
  UpdatePremiumPlan,
  UpdatePremiumSettings,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { FinancialLedgerService } from '../finance/finance.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

@Injectable()
export class PremiumService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
  ) {}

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
      { subscription_public_id: string; event_type: string; created_at: Date | string }[]
    >`
      select ups.public_id as subscription_public_id, h.event_type, h.created_at
      from premium_subscription_history h
      join user_premium_subscriptions ups on ups.id = h.subscription_id
      where ups.user_id = ${userId}
      order by h.created_at desc
      limit 100
    `;
    return rows.map((row) => ({
      subscriptionPublicId: row.subscription_public_id,
      eventType: row.event_type,
      createdAt: iso(row.created_at),
    }));
  }

  async purchase(userId: string, input: PurchasePremiumRequest) {
    await this.expireUser(userId);
    const subscription = await this.database.sql.begin(async (sql) => {
      await sql`select id from users where id = ${userId} for update`;
      const plan = (
        await sql<
          {
            id: string;
            public_id: string;
            code: 'monthly' | 'yearly';
            price_kurus: string;
            duration_days: number;
          }[]
        >`
          select id, public_id, code, price_kurus::text, duration_days
          from premium_plans
          where public_id = ${input.planPublicId} and active = true
          for update
        `
      )[0];
      if (!plan) throwPremium('PREMIUM_PLAN_NOT_FOUND', 'Premium plan not found', 404);
      const wallet = await this.ledger.ensureUserWalletAccount(sql, userId);
      const revenue = await this.ledger.ensurePlatformAccount(sql, 'platform_revenue');
      const ledgerTx = await this.ledger.postInTransaction(sql, {
        transactionType: 'premium_purchase',
        correlationId: plan.public_id,
        idempotencyActorId: userId,
        idempotencyOperation: 'premium.purchase',
        idempotencyKey: input.idempotencyKey,
        descriptionCode: 'premium_purchase',
        createdByUserId: userId,
        entries: [
          { accountId: wallet, direction: 'debit', amountKurus: plan.price_kurus },
          { accountId: revenue, direction: 'credit', amountKurus: plan.price_kurus },
        ],
      });
      const existing = (
        await sql<
          {
            id: string;
            public_id: string;
            status: 'active' | 'expired' | 'cancelled';
            starts_at: Date | string;
            expires_at: Date | string;
            purchase_ledger_transaction_id: string;
            plan_code: 'monthly' | 'yearly';
          }[]
        >`
          select ups.id, ups.public_id, ups.status, ups.starts_at, ups.expires_at,
            ups.purchase_ledger_transaction_id, pp.code as plan_code
          from user_premium_subscriptions ups
          join premium_plans pp on pp.id = ups.plan_id
          where ups.purchase_ledger_transaction_id = ${ledgerTx.id}
          limit 1
        `
      )[0];
      if (existing) return subscriptionDto(existing);
      const active = (
        await sql<{ id: string; expires_at: Date | string; status: 'active' }[]>`
          select id, expires_at, status
          from user_premium_subscriptions
          where user_id = ${userId} and status = 'active'
          for update
        `
      )[0];
      const base =
        active && new Date(active.expires_at) > new Date()
          ? new Date(active.expires_at)
          : new Date();
      const startsAt = active ? new Date(active.expires_at) : new Date();
      const expiresAt = new Date(base.getTime() + plan.duration_days * 24 * 60 * 60 * 1000);
      if (active) {
        await sql`update user_premium_subscriptions set status = 'expired', updated_at = now() where id = ${active.id}`;
      }
      const row = (
        await sql<
          {
            id: string;
            public_id: string;
            status: 'active' | 'expired' | 'cancelled';
            starts_at: Date | string;
            expires_at: Date | string;
            purchase_ledger_transaction_id: string;
            plan_code: 'monthly' | 'yearly';
          }[]
        >`
          insert into user_premium_subscriptions (
            user_id, plan_id, status, starts_at, expires_at, purchase_ledger_transaction_id
          )
          values (${userId}, ${plan.id}, 'active', ${startsAt.toISOString()}, ${expiresAt.toISOString()}, ${ledgerTx.id})
          returning id, public_id, status, starts_at, expires_at, purchase_ledger_transaction_id,
            ${plan.code}::premium_plan_code as plan_code
        `
      )[0];
      if (!row) throwPremium('PREMIUM_PURCHASE_FAILED', 'Premium purchase failed');
      await sql`
        insert into premium_subscription_history (subscription_id, event_type, actor_user_id)
        values (${row.id}, ${active ? 'extended' : 'purchased'}, ${userId})
      `;
      return subscriptionDto(row);
    });
    return { subscription, status: await this.entitlements(userId) };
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
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata)
        values (
          ${actorUserId}, ${active ? 'premium.change' : 'premium.grant'}, 'user', ${targetUserId},
          ${JSON.stringify({ planPublicId: plan.public_id, subscriptionPublicId: created.public_id, reason: input.reason })}::jsonb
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
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata)
        values (
          ${actorUserId}, 'premium.revoke', 'user', ${targetUserId},
          ${JSON.stringify({ subscriptionPublicId: active.public_id, reason: input.reason })}::jsonb
        )
      `;
    });
    return this.status(targetUserId);
  }

  async entitlements(userId: string) {
    await this.expireUser(userId);
    const settings = await this.settingsRow();
    const active = (
      await this.database.sql<{ expires_at: Date | string }[]>`
        select expires_at from user_premium_subscriptions
        where user_id = ${userId} and status = 'active' and expires_at > now()
        order by expires_at desc
        limit 1
      `
    )[0];
    const isPremium = Boolean(active);
    return {
      isPremium,
      premiumExpiresAt: active ? iso(active.expires_at) : null,
      groupCreationLimit: isPremium
        ? settings.premium_group_creation_limit
        : settings.standard_group_creation_limit,
      postMediaLimit: isPremium
        ? settings.premium_post_media_limit
        : settings.standard_post_media_limit,
      standardGroupCreationLimit: settings.standard_group_creation_limit,
      premiumGroupCreationLimit: settings.premium_group_creation_limit,
      standardPostMediaLimit: settings.standard_post_media_limit,
      premiumPostMediaLimit: settings.premium_post_media_limit,
      showcaseEnabled: settings.showcase_enabled,
    };
  }

  async getShowcaseAccessState(userId: string): Promise<'active' | 'grace' | 'expired'> {
    await this.expireUser(userId);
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
          and starts_at <= now()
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

  async settings() {
    const settings = await this.settingsRow();
    return {
      standardGroupCreationLimit: settings.standard_group_creation_limit,
      premiumGroupCreationLimit: settings.premium_group_creation_limit,
      standardPostMediaLimit: settings.standard_post_media_limit,
      premiumPostMediaLimit: settings.premium_post_media_limit,
      showcaseEnabled: settings.showcase_enabled,
    };
  }

  async updateSettings(actorUserId: string, input: UpdatePremiumSettings) {
    await this.assertSuperAdmin(actorUserId);
    await this.database.sql`
      update premium_entitlement_settings set
        standard_group_creation_limit = coalesce(${input.standardGroupCreationLimit ?? null}, standard_group_creation_limit),
        premium_group_creation_limit = coalesce(${input.premiumGroupCreationLimit ?? null}, premium_group_creation_limit),
        standard_post_media_limit = coalesce(${input.standardPostMediaLimit ?? null}, standard_post_media_limit),
        premium_post_media_limit = coalesce(${input.premiumPostMediaLimit ?? null}, premium_post_media_limit),
        showcase_enabled = coalesce(${input.showcaseEnabled ?? null}, showcase_enabled),
        updated_by_user_id = ${actorUserId},
        updated_at = now()
      where id = true
    `;
    return this.settings();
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

  private async settingsRow() {
    return (
      await this.database.sql<
        {
          standard_group_creation_limit: number;
          premium_group_creation_limit: number;
          standard_post_media_limit: number;
          premium_post_media_limit: number;
          showcase_enabled: boolean;
        }[]
      >`
        select standard_group_creation_limit, premium_group_creation_limit,
          standard_post_media_limit, premium_post_media_limit,
          showcase_enabled
        from premium_entitlement_settings where id = true
      `
    )[0]!;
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

function subscriptionDto(row: {
  public_id: string;
  status: 'active' | 'expired' | 'cancelled';
  starts_at: Date | string;
  expires_at: Date | string;
  plan_code: 'monthly' | 'yearly';
}) {
  return {
    publicId: row.public_id,
    status: row.status,
    startsAt: iso(row.starts_at),
    expiresAt: iso(row.expires_at),
    planCode: row.plan_code,
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function throwPremium(code: string, message: string, status = HttpStatus.BAD_REQUEST): never {
  throw new HttpException({ code, message }, status);
}
