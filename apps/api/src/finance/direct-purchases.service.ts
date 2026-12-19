import { HttpException } from '@nestjs/common';
import { rejectAutomaticAdPurchase } from '../ads/manual-ad-policy.js';
import type { ApiEnv } from '@sosyospark/config';
import { participationPackagePrice } from '@sosyospark/contracts';
import { directPurchaseSchema, type DirectPurchase } from '@sosyospark/contracts/finance';
import type { DatabaseClient } from '@sosyospark/database';
import type { FinancialLedgerService } from './finance.service.js';
import type { IyzicoProvider, IyzicoBuyer, IyzicoVerifiedPayment } from './iyzico-provider.js';

// postgres-js transaction overloads are not exported by the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;
type Snapshot = {
  productId?: string;
  priceKurus?: string;
  quantity?: number;
  planId?: string;
  durationDays?: number;
  campaignId?: string;
  packageCode?: string;
};
export type PurchaseRow = {
  id: string;
  public_id: string;
  user_id: string;
  organization_profile_id: string | null;
  amount_kurus: string;
  purpose: string;
  status: string;
  product_snapshot: Snapshot;
  provider_reference: string | null;
  redirect_url: string | null;
  currency: string;
};

function fail(code: string, status = 409): never {
  throw new HttpException({ code, message: code }, status);
}

export class DirectPurchasesService {
  constructor(
    private readonly database: DatabaseClient,
    private readonly env: ApiEnv,
    private readonly ledger: FinancialLedgerService,
    private readonly iyzico: IyzicoProvider,
  ) {}

  async requireBusiness(sql: Query, userId: string, profilePublicId: string) {
    const [profile] = await sql<{ id: string }[]>`
      select p.id from organization_profiles p
      join organizations o on o.id = p.organization_id
      join organization_memberships m on m.organization_id = o.id
        and (m.profile_id is null or m.profile_id = p.id)
      join users u on u.id = m.user_id
      where p.public_id = ${profilePublicId} and o.type = 'business'
        and p.status = 'active' and o.status = 'active' and u.status = 'active'
        and m.user_id = ${userId} and m.status = 'active' and m.role in ('owner','admin')
      limit 1
    `;
    if (!profile) fail('PARTICIPATION_BUSINESS_FORBIDDEN', 403);
    return profile;
  }

  async account(userId: string, profilePublicId: string) {
    return this.database.sql.begin(async (sql) => {
      const profile = await this.requireBusiness(sql, userId, profilePublicId);
      // Reading rights never creates a personal account, or even an empty business account.
      const [account] =
        await sql`select available_credits, reserved_credits from participation_accounts where organization_profile_id = ${profile.id}`;
      const movements = await sql`
        select m.id as "publicId", m.type, m.quantity, m.reason, m.reference,
          a.public_id as "auctionPublicId", p.public_id as "paymentPublicId", m.created_at
        from participation_movements m
        left join event_auctions a on a.id = m.auction_id
        left join payment_intents p on p.id = m.payment_id
        where m.organization_profile_id = ${profile.id}
        order by m.created_at desc, m.id desc limit 100
      `;
      return {
        account: {
          organizationProfilePublicId: profilePublicId,
          availableCredits: account?.available_credits ?? 0,
          reservedCredits: account?.reserved_credits ?? 0,
        },
        movements: movements.map(({ created_at, ...row }) => ({
          ...row,
          createdAt: new Date(created_at).toISOString(),
        })),
      };
    });
  }

  async create(userId: string, raw: DirectPurchase, buyer: IyzicoBuyer) {
    const input = directPurchaseSchema.parse(raw);
    rejectAutomaticAdPurchase(input.purpose);
    const [web] = await this.database
      .sql`select 1 from payment_provider_configs where provider='shopier' and environment='live' and encrypted_credentials<>''`;
    if (web) fail('SHOPIER_CHECKOUT_REQUIRED');
    const [config] = await this.database
      .sql`select enabled, environment from payment_provider_configs where provider = 'iyzico'`;
    if (!config?.enabled) fail('PAYMENT_PROVIDER_DISABLED', 400);
    const result = await this.database.sql.begin(async (sql) => {
      // Serializes different tabs and same-key initialization without calling the provider twice.
      await sql`select id from users where id = ${userId} for update`;
      const [existing] = await sql<
        PurchaseRow[]
      >`select *, amount_kurus::text from payment_intents where user_id = ${userId} and provider = 'iyzico' and purpose = ${input.purpose} and idempotency_key = ${input.idempotencyKey}`;
      let profileId: string | null = null;
      let snapshot: Snapshot;
      let amount: string;
      if (input.purpose === 'participation_purchase') {
        profileId = (await this.requireBusiness(sql, userId, input.organizationProfilePublicId)).id;
        snapshot = { quantity: input.quantity };
        amount = participationPackagePrice(input.quantity);
      } else if (input.purpose === 'premium_purchase') {
        const [plan] =
          await sql`select id, price_kurus::text, duration_days from premium_plans where public_id = ${input.planPublicId} and active = true for share`;
        if (!plan) fail('PREMIUM_PLAN_NOT_FOUND', 404);
        snapshot = { planId: plan.id, durationDays: plan.duration_days };
        amount = plan.price_kurus;
      } else {
        const [campaign] = await sql`
          select a.id, a.status, a.package_code, p.public_id as profile_public_id
          from ad_campaigns a join organization_profiles p on p.id = a.organization_profile_id
          where a.public_id = ${input.campaignPublicId} for update of a
        `;
        if (!campaign) fail('AD_NOT_FOUND', 404);
        profileId = (await this.requireBusiness(sql, userId, campaign.profile_public_id)).id;
        if (campaign.status !== 'approved' && !existing) fail('AD_NOT_APPROVED');
        const [pack] =
          await sql`select code, duration_days, price_kurus::text from ad_packages where code = ${campaign.package_code} for share`;
        if (!pack?.price_kurus) fail('AD_PACKAGE_PRICE_NOT_CONFIGURED');
        snapshot = {
          campaignId: campaign.id,
          packageCode: pack.code,
          durationDays: pack.duration_days,
        };
        amount = pack.price_kurus;
      }
      if (existing) {
        const old = existing.product_snapshot;
        if (
          existing.organization_profile_id !== profileId ||
          old.quantity !== snapshot.quantity ||
          old.planId !== snapshot.planId ||
          old.campaignId !== snapshot.campaignId
        )
          fail('IDEMPOTENCY_PAYLOAD_MISMATCH');
        return { row: existing, isNew: false };
      }
      if (snapshot.campaignId) {
        const [pending] =
          await sql`select id from payment_intents where purpose = 'ad_purchase' and product_snapshot->>'campaignId' = ${snapshot.campaignId} and status in ('created','pending','succeeded')`;
        if (pending) fail('AD_PAYMENT_ALREADY_EXISTS');
      }
      const [row] = await sql<PurchaseRow[]>`
        insert into payment_intents(user_id, organization_profile_id, provider, purpose, amount_kurus, status, idempotency_key, product_snapshot)
        values (${userId}, ${profileId}, 'iyzico', ${input.purpose}, ${amount}, 'created', ${input.idempotencyKey}, ${JSON.stringify(snapshot)}::jsonb)
        returning *, amount_kurus::text
      `;
      if (!row) fail('PAYMENT_INTENT_CREATE_FAILED');
      return { row, isNew: true };
    });
    if (result.isNew) {
      const checkout = await this.iyzico.initialize({
        intentPublicId: result.row.public_id,
        amountKurus: result.row.amount_kurus,
        basketId: `purchase:${result.row.public_id}`,
        productName:
          input.purpose === 'participation_purchase'
            ? 'Katılım Hakkı Paketi'
            : input.purpose === 'premium_purchase'
              ? 'Premium'
              : 'Reklam Paketi',
        callbackUrl: `${this.env.APP_ORIGIN}/api/v1/payments/callbacks/iyzico`,
        buyer,
        environment: config.environment,
      });
      await this.database
        .sql`update payment_intents set provider_reference = ${checkout.token}, redirect_url = ${checkout.paymentPageUrl}, status = 'pending', updated_at = now() where id = ${result.row.id} and status = 'created'`;
      result.row.redirect_url = checkout.paymentPageUrl;
    }
    if (!result.row.redirect_url) fail('PAYMENT_INITIALIZATION_IN_PROGRESS');
    return {
      publicId: result.row.public_id,
      redirectUrl: result.row.redirect_url,
      amountKurus: result.row.amount_kurus,
    };
  }

  async settle(
    sql: Query,
    verified: IyzicoVerifiedPayment,
  ): Promise<'succeeded' | 'failed' | 'pending' | 'duplicate'> {
    // Match initialization lock order (user -> campaign -> intent). This also
    // serializes concurrent premium extensions for the same person.
    const [identity] = await sql<
      { user_id: string; product_snapshot: Snapshot }[]
    >`select user_id, product_snapshot from payment_intents where provider = 'iyzico' and provider_reference = ${verified.providerReference}`;
    if (!identity) fail('PAYMENT_INTENT_NOT_FOUND', 404);
    await sql`select id from users where id = ${identity.user_id} for update`;
    if (identity.product_snapshot?.campaignId)
      await sql`select id from ad_campaigns where id = ${identity.product_snapshot.campaignId} for update`;
    const [intent] = await sql<
      PurchaseRow[]
    >`select *, amount_kurus::text from payment_intents where provider = 'iyzico' and provider_reference = ${verified.providerReference} for update`;
    if (!intent) fail('PAYMENT_INTENT_NOT_FOUND', 404);
    if (
      intent.public_id !== verified.conversationId ||
      verified.basketId !== `purchase:${intent.public_id}`
    )
      fail('IYZICO_PAYMENT_REFERENCE_MISMATCH', 400);
    if (intent.status === 'succeeded') return 'duplicate';
    if (verified.status === 'pending') return 'pending';
    if (verified.status === 'failed') {
      await sql`update payment_intents set status = 'failed', updated_at = now() where id = ${intent.id}`;
      return 'failed';
    }
    if (
      intent.currency !== 'TRY' ||
      verified.currency !== 'TRY' ||
      intent.amount_kurus !== verified.amountKurus ||
      !verified.paymentId
    )
      fail('PAYMENT_VERIFICATION_MISMATCH', 400);
    return this.fulfill(sql, intent, verified.paymentId, 'iyzico');
  }

  // The caller has locked the intent and independently verified the provider payment.
  async fulfill(
    sql: Query,
    intent: PurchaseRow,
    paymentId: string,
    provider: 'shopier' | 'iyzico',
  ): Promise<'succeeded'> {
    const product = intent.product_snapshot;
    if (
      !product ||
      !['participation_purchase', 'premium_purchase', 'ad_purchase'].includes(intent.purpose)
    )
      fail('DIRECT_PURCHASE_REQUIRED');
    await sql`select pg_advisory_xact_lock(hashtext('direct-purchase-platform-accounts'))`;
    const cash = await this.ledger.ensurePlatformAccount(sql, 'payment_provider_clearing');
    const revenue = await this.ledger.ensurePlatformAccount(sql, 'platform_revenue');
    const ledger = await this.ledger.postInTransaction(sql, {
      transactionType: intent.purpose,
      correlationId: intent.public_id,
      idempotencyActorId: intent.user_id,
      idempotencyOperation: `payment.${provider}.purchase`,
      idempotencyKey: paymentId,
      descriptionCode: intent.purpose,
      createdByUserId: null,
      entries: [
        { accountId: cash, direction: 'debit', amountKurus: intent.amount_kurus },
        { accountId: revenue, direction: 'credit', amountKurus: intent.amount_kurus },
      ],
    });
    await sql`update payment_intents set status = 'succeeded', provider_payment_id = ${paymentId}, ledger_transaction_id = ${ledger.id}, updated_at = now() where id = ${intent.id}`;
    if (intent.purpose === 'participation_purchase') {
      if (
        !intent.organization_profile_id ||
        (provider === 'shopier'
          ? product.priceKurus
          : participationPackagePrice(product.quantity)) !== intent.amount_kurus
      )
        fail('PARTICIPATION_PAYMENT_INVALID');
      await sql`insert into participation_accounts(organization_profile_id) values (${intent.organization_profile_id}) on conflict do nothing`;
      await sql`insert into participation_movements(organization_profile_id, quantity, type, reason, payment_id, reference)
        values (${intent.organization_profile_id}, ${product.quantity!}, 'PURCHASE', ${`verified_${provider}_purchase`}, ${intent.id}, ${`PURCHASE:${intent.public_id}`})`;
    } else if (intent.purpose === 'premium_purchase') {
      await sql`select id from users where id = ${intent.user_id} for update`;
      const [active] =
        await sql`select id, expires_at from user_premium_subscriptions where user_id = ${intent.user_id} and status = 'active' for update`;
      const base =
        active && new Date(active.expires_at) > new Date()
          ? new Date(active.expires_at)
          : new Date();
      if (active)
        await sql`update user_premium_subscriptions set status = 'expired', updated_at = now() where id = ${active.id}`;
      const end = new Date(base.getTime() + product.durationDays! * 86400000);
      const [subscription] =
        await sql`insert into user_premium_subscriptions(user_id, plan_id, status, starts_at, expires_at, purchase_ledger_transaction_id)
        values (${intent.user_id}, ${product.planId!}, 'active', ${base.toISOString()}, ${end.toISOString()}, ${ledger.id}) returning id`;
      await sql`insert into premium_subscription_history(subscription_id, event_type, actor_user_id) values (${subscription.id}, ${active ? 'extended' : 'purchased'}, ${intent.user_id})`;
    } else {
      const [campaign] =
        await sql`select id, status, starts_at from ad_campaigns where id = ${product.campaignId!} for update`;
      if (!campaign || campaign.status !== 'approved') fail('AD_NOT_APPROVED');
      const status = new Date(campaign.starts_at) <= new Date() ? 'active' : 'scheduled';
      await sql`update ad_campaigns set status = ${status}, price_kurus = ${intent.amount_kurus}, payment_ledger_transaction_id = ${ledger.id}, purchase_payment_id = ${intent.id}, updated_at = now() where id = ${campaign.id}`;
      await sql`insert into ad_status_history(campaign_id, from_status, to_status, actor_user_id, reason) values (${campaign.id}, 'approved', ${status}, ${intent.user_id}, 'iyzico_paid')`;
    }
    return 'succeeded';
  }
}
