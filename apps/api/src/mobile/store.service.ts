import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { loadMobileEnv, loadPlayStoreEnv, type ApiEnv } from '@sosyospark/config';
import {
  mobileStoreProductSchema,
  prepareMobileStorePurchaseSchema,
  type MobileStoreProduct,
  type PrepareMobileStorePurchase,
  type VerifyMobileStorePurchase,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT, API_ENV } from '../tokens.js';
import { FinancialLedgerService } from '../finance/finance.service.js';
import { PlayProvider, PlayProviderError, type PlayPurchase } from './play-provider.js';
import {
  storeAccountBinding,
  storeTokenHash,
  sealStoreToken,
  openStoreToken,
  unusedGrantMilliseconds,
} from './store-security.js';

// postgres-js transaction helper overloads are not exported by the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;
type Checkout = {
  id: string;
  user_id: string;
  product_key: MobileStoreProduct;
  product_id: string;
  account_binding: string;
  organization_profile_id: string | null;
  plan_id: string | null;
  duration_days: number | null;
  quantity: number | null;
  created_at: Date | string;
};
type StoredPurchase = {
  id: string;
  status: string;
  consumed_at: Date | string | null;
  token_ciphertext: string;
  token_hash: string;
  ledger_transaction_id: string | null;
  subscription_id: string | null;
  entitlement_starts_at: Date | string | null;
  entitlement_ends_at: Date | string | null;
  created_at: Date | string;
  checkout_id: string;
  order_id: string;
};
const products = mobileStoreProductSchema.options.map((key) => ({
  key,
  productId: `sosyospark_${key}`,
}));
function fail(code: string, status = 409): never {
  throw new HttpException({ code, message: code }, status);
}

@Injectable()
export class MobileStoreService implements OnModuleInit, OnModuleDestroy {
  private provider: PlayProvider | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private pending: Promise<void> | undefined;
  private lastVoidedCheck = 0;
  private readonly logger = new Logger('MobileStore');
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
  ) {}

  catalog(userId?: string) {
    const env = loadPlayStoreEnv();
    const enabled =
      env.MOBILE_PLAY_ENABLED &&
      (!env.MOBILE_PLAY_TEST_ONLY || (!!userId && env.GOOGLE_PLAY_TEST_USER_IDS.includes(userId)));
    return { enabled, products: enabled ? products : [] };
  }
  private assertAudience(userId: string) {
    if (!this.catalog(userId).enabled) fail('STORE_NOT_ENABLED', 503);
  }
  private google() {
    const configuration = loadPlayStoreEnv();
    if (!configuration.MOBILE_PLAY_ENABLED || !loadMobileEnv().MOBILE_API_ENABLED)
      fail('STORE_NOT_ENABLED', 503);
    return (this.provider ??= new PlayProvider(configuration.GOOGLE_PLAY_SERVICE_ACCOUNT_FILE!));
  }
  async prepare(userId: string, raw: PrepareMobileStorePurchase) {
    this.assertAudience(userId);
    this.google();
    const input = prepareMobileStorePurchaseSchema.parse(raw),
      binding = storeAccountBinding(this.env.FINANCE_ENCRYPTION_KEY, userId);
    const product = products.find((item) => item.key === input.product)!;
    const checkoutId = await this.database.sql.begin(async (sql) => {
      const [user] = await sql<
        { account_kind: string }[]
      >`select account_kind from users where id = ${userId} and status = 'active' for update`;
      if (!user) fail('STORE_ACCOUNT_UNAVAILABLE', 403);
      let profileId: string | null = null,
        planId: string | null = null,
        duration: number | null = null,
        quantity: number | null = null;
      if (input.product.startsWith('premium_')) {
        if (user.account_kind !== 'member') fail('STORE_ACCOUNT_FORBIDDEN', 403);
        const [plan] = await sql<
          { id: string; duration_days: number }[]
        >`select id, duration_days from premium_plans where code = ${input.product.slice('premium_'.length)} and active = true for share`;
        if (!plan) fail('PREMIUM_PLAN_NOT_FOUND', 404);
        planId = plan.id;
        duration = plan.duration_days;
      } else {
        const [profile] = await sql<
          { id: string }[]
        >`select p.id from organization_profiles p join organizations o on o.id = p.organization_id
          join organization_memberships m on m.organization_id = o.id and (m.profile_id is null or m.profile_id = p.id)
          where p.public_id = ${input.organizationProfilePublicId!} and p.status = 'active' and o.status = 'active' and o.type = 'business'
            and m.user_id = ${userId} and m.status = 'active' and m.role in ('owner','admin') limit 1`;
        if (!profile) fail('PARTICIPATION_BUSINESS_FORBIDDEN', 403);
        profileId = profile.id;
        quantity = Number(input.product.slice('participation_'.length));
      }
      const [row] = await sql<
        { id: string }[]
      >`insert into mobile_store_checkouts(user_id, product_key, product_id, account_binding, organization_profile_id, plan_id, duration_days, quantity)
        values (${userId}, ${input.product}, ${product.productId}, ${binding}, ${profileId}, ${planId}, ${duration}, ${quantity}) returning id`;
      return row!.id;
    });
    return { checkoutId, productId: product.productId, accountId: binding };
  }

  async verify(userId: string, input: VerifyMobileStorePurchase) {
    this.assertAudience(userId);
    const google = this.google(),
      receipt = await google.purchase(input.purchaseToken),
      offer = receipt.productLineItem[0]!;
    if (
      offer.productId !== input.productId ||
      receipt.obfuscatedExternalAccountId !==
        storeAccountBinding(this.env.FINANCE_ENCRYPTION_KEY, userId)
    )
      fail('STORE_RECEIPT_ACCOUNT_MISMATCH', 403);
    if (offer.productOfferDetails.refundableQuantity !== 1) fail('STORE_PURCHASE_REFUNDED');
    if (
      receipt.testPurchaseContext &&
      !loadPlayStoreEnv().GOOGLE_PLAY_TEST_USER_IDS.includes(userId)
    )
      fail('STORE_TEST_ACCOUNT_NOT_ALLOWED', 403);
    const hash = storeTokenHash(input.purchaseToken);
    const existing = await this.database.sql<
      { id: string; status: string; user_id: string }[]
    >`select p.id, p.status, c.user_id from mobile_store_purchases p join mobile_store_checkouts c on c.id = p.checkout_id where p.token_hash = ${hash}`;
    if (existing[0]) {
      if (existing[0].user_id !== userId) fail('STORE_RECEIPT_ACCOUNT_MISMATCH', 403);
      if (existing[0].status !== 'completed') fail('STORE_PURCHASE_REFUNDED');
      await this.consume(existing[0].id, input.productId, input.purchaseToken, receipt);
      return { status: 'completed' as const, publicId: existing[0].id };
    }
    if (offer.productOfferDetails.consumptionState === 'CONSUMPTION_STATE_CONSUMED')
      fail('STORE_RECEIPT_ALREADY_CONSUMED');
    const amount = await google.amount(input.purchaseToken, receipt);
    const id = await this.database.sql.begin(async (sql) => {
      await sql`select id from users where id = ${userId} for update`;
      // Same lock as web settlement: account creation and credit recovery cannot deadlock across providers.
      await sql`select pg_advisory_xact_lock(hashtext('direct-purchase-platform-accounts'))`;
      const [checkout] = await sql<
        Checkout[]
      >`select * from mobile_store_checkouts where id = ${receipt.obfuscatedExternalProfileId} and user_id = ${userId}`;
      if (
        !checkout ||
        checkout.product_id !== input.productId ||
        checkout.account_binding !== receipt.obfuscatedExternalAccountId ||
        Date.parse(receipt.purchaseCompletionTime) + 300_000 <
          new Date(checkout.created_at).getTime()
      )
        fail('STORE_CHECKOUT_MISMATCH', 403);
      const [prior] = await sql<
        { id: string; status: string }[]
      >`select id, status from mobile_store_purchases where token_hash = ${hash} or checkout_id = ${checkout.id} for update`;
      if (prior) {
        if (prior.status !== 'completed') fail('STORE_PURCHASE_REFUNDED');
        const [same] =
          await sql`select id from mobile_store_purchases where id = ${prior.id} and token_hash = ${hash}`;
        if (!same) fail('STORE_CHECKOUT_ALREADY_USED');
        return prior.id;
      }
      let ledgerId: string | null = null;
      if (!receipt.testPurchaseContext) {
        const clearing = await this.ledger.ensurePlatformAccount(sql, 'payment_provider_clearing'),
          revenue = await this.ledger.ensurePlatformAccount(sql, 'platform_revenue');
        ledgerId = (
          await this.ledger.postInTransaction(sql, {
            transactionType: checkout.quantity ? 'participation_purchase' : 'premium_purchase',
            correlationId: checkout.id,
            idempotencyActorId: userId,
            idempotencyOperation: 'payment.google_play.purchase',
            idempotencyKey: receipt.orderId,
            descriptionCode: 'verified_google_play_purchase',
            createdByUserId: null,
            entries: [
              { accountId: clearing, direction: 'debit', amountKurus: amount },
              { accountId: revenue, direction: 'credit', amountKurus: amount },
            ],
          })
        ).id;
      }
      const [created] = await sql<
        { id: string }[]
      >`insert into mobile_store_purchases(checkout_id, token_hash, token_ciphertext, order_id, amount_kurus, is_test, ledger_transaction_id)
        values (${checkout.id}, ${hash}, ${sealStoreToken(this.env.FINANCE_ENCRYPTION_KEY, input.purchaseToken)}, ${receipt.orderId}, ${amount}, ${!!receipt.testPurchaseContext}, ${ledgerId}) returning id`;
      if (checkout.quantity && checkout.organization_profile_id) {
        await sql`insert into participation_accounts(organization_profile_id) values (${checkout.organization_profile_id}) on conflict do nothing`;
        await sql`insert into participation_movements(organization_profile_id, quantity, type, reason, store_purchase_id, reference)
          values (${checkout.organization_profile_id}, ${checkout.quantity}, 'PURCHASE', 'verified_google_play_purchase', ${created!.id}, ${`STORE_PURCHASE:${created!.id}`})`;
      } else await this.grantPremium(sql, checkout, created!.id, ledgerId);
      await sql`insert into mobile_store_events(purchase_id,event_type) values (${created!.id},'granted')`;
      return created!.id;
    });
    await this.consume(id, input.productId, input.purchaseToken, receipt);
    return { status: 'completed' as const, publicId: id };
  }

  private async grantPremium(
    sql: Query,
    checkout: Checkout,
    purchaseId: string,
    ledgerId: string | null,
  ) {
    const [active] = await sql<
      { id: string; expires_at: Date | string }[]
    >`select id, expires_at from user_premium_subscriptions where user_id = ${checkout.user_id} and status = 'active' for update`;
    const now = new Date(),
      start = active && new Date(active.expires_at) > now ? new Date(active.expires_at) : now;
    const end = new Date(start.getTime() + checkout.duration_days! * 86400_000);
    if (active)
      await sql`update user_premium_subscriptions set status = 'expired', updated_at = now() where id = ${active.id}`;
    const [subscription] = await sql<
      { id: string }[]
    >`insert into user_premium_subscriptions(user_id, plan_id, status, starts_at, expires_at, purchase_ledger_transaction_id, grant_source, store_purchase_id)
      values (${checkout.user_id}, ${checkout.plan_id!}, 'active', ${start.toISOString()}, ${end.toISOString()}, ${ledgerId}, 'google_play', ${purchaseId}) returning id`;
    await sql`insert into premium_subscription_history(subscription_id,event_type,actor_user_id) values (${subscription!.id}, ${active ? 'extended' : 'purchased'}, ${checkout.user_id})`;
    await sql`update mobile_store_purchases set subscription_id = ${subscription!.id}, entitlement_starts_at = ${start.toISOString()}, entitlement_ends_at = ${end.toISOString()} where id = ${purchaseId}`;
  }
  private async consume(id: string, productId: string, token: string, receipt: PlayPurchase) {
    try {
      const [stored] = await this.database.sql<
        { consumed_at: Date | null; status: string }[]
      >`select consumed_at, status from mobile_store_purchases where id = ${id}`;
      if (!stored || stored.status !== 'completed' || stored.consumed_at) return;
      if (
        receipt.productLineItem[0]!.productOfferDetails.consumptionState !==
        'CONSUMPTION_STATE_CONSUMED'
      )
        await this.google().consume(productId, token);
      await this.database.sql.begin(async (sql) => {
        await sql`update mobile_store_purchases set consumed_at = coalesce(consumed_at,now()), last_checked_at = now() where id = ${id}`;
        await sql`insert into mobile_store_events(purchase_id,event_type) values (${id},'consumed') on conflict do nothing`;
      });
    } catch {
      this.logger.warn('STORE_CONSUME_RETRY_SCHEDULED');
    }
  }

  onModuleInit(): void {
    if (!loadPlayStoreEnv().MOBILE_PLAY_ENABLED || !loadMobileEnv().MOBILE_API_ENABLED) return;
    const tick = () => {
      if (!this.pending)
        this.pending = this.reconcile()
          .catch(() => this.logger.warn('STORE_RECONCILE_RETRY_SCHEDULED'))
          .finally(() => {
            this.pending = undefined;
          });
    };
    this.timer = setInterval(tick, 60_000);
    this.timer.unref();
    tick();
  }
  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.pending;
  }
  private async reconcile() {
    const unconsumed = await this.database.sql<
      (StoredPurchase & { product_id: string })[]
    >`select p.*, c.product_id from mobile_store_purchases p join mobile_store_checkouts c on c.id = p.checkout_id where p.status = 'completed' and p.consumed_at is null order by p.created_at limit 100`;
    for (const stored of unconsumed) {
      const token = openStoreToken(this.env.FINANCE_ENCRYPTION_KEY, stored.token_ciphertext);
      try {
        const receipt = await this.google().purchase(token);
        if (receipt.productLineItem[0]!.productOfferDetails.refundableQuantity === 0)
          await this.refund(stored.token_hash, stored.order_id);
        else await this.consume(stored.id, stored.product_id, token, receipt);
      } catch (error) {
        if (error instanceof PlayProviderError && error.code === 'STORE_PURCHASE_CANCELLED')
          await this.refund(stored.token_hash, stored.order_id);
        else this.logger.warn('STORE_PURCHASE_RECHECK_FAILED');
      }
    }
    if (Date.now() - this.lastVoidedCheck < 15 * 60_000) return;
    // A 29-day overlapping window recovers delayed updates without Pub/Sub or a billing account.
    const end = Date.now(),
      start = end - 29 * 86400_000;
    let token: string | undefined;
    do {
      const page = await this.google().voided(start, end, token);
      for (const row of page.voidedPurchases) {
        const hash = storeTokenHash(row.purchaseToken);
        const [known] = await this.database.sql<
          { id: string }[]
        >`select id from mobile_store_purchases where token_hash = ${hash} and order_id = ${row.orderId} and status = 'completed'`;
        if (!known) continue;
        const state = await this.google().refundState(row.orderId);
        if (state === 'REFUNDED' || state === 'CANCELED') await this.refund(hash, row.orderId);
        else if (state === 'PARTIALLY_REFUNDED') {
          await this.database
            .sql`insert into mobile_store_events(purchase_id,event_type) values (${known.id},'partial_refund') on conflict do nothing`;
          this.logger.warn('STORE_PARTIAL_REFUND_REQUIRES_ACCOUNTING_REVIEW');
        }
      }
      token = page.tokenPagination?.nextPageToken ?? undefined;
    } while (token);
    this.lastVoidedCheck = end;
  }
  private async refund(hash: string, orderId: string) {
    const [identity] = await this.database.sql<
      { user_id: string }[]
    >`select c.user_id from mobile_store_purchases p join mobile_store_checkouts c on c.id = p.checkout_id where p.token_hash = ${hash} and p.order_id = ${orderId}`;
    if (!identity) return;
    await this.database.sql.begin(async (sql) => {
      await sql`select id from users where id = ${identity.user_id} for update`;
      await sql`select pg_advisory_xact_lock(hashtext('direct-purchase-platform-accounts'))`;
      const [stored] = await sql<
        StoredPurchase[]
      >`select * from mobile_store_purchases where token_hash = ${hash} and order_id = ${orderId} for update`;
      if (!stored || stored.status !== 'completed') return;
      const [checkout] = await sql<
        Checkout[]
      >`select * from mobile_store_checkouts where id = ${stored.checkout_id}`;
      if (!checkout) fail('STORE_CHECKOUT_NOT_FOUND');
      let reversalId: string | null = null,
        manual = false;
      if (stored.ledger_transaction_id) {
        const [ledger] = await sql<
          { public_id: string; status: string }[]
        >`select public_id, status from ledger_transactions where id = ${stored.ledger_transaction_id}`;
        if (ledger?.status === 'posted')
          reversalId = (
            await this.ledger.reverseInTransaction(sql, ledger.public_id, {
              actorUserId: null,
              idempotencyKey: `google-play-refund:${stored.id}`,
              reasonCode: 'verified_google_play_refund',
            })
          ).id;
      }
      await sql`update mobile_store_purchases set status = ${checkout.quantity ? 'manual_review' : 'refunded'}, reversal_transaction_id = ${reversalId}, refunded_at = now(), last_checked_at = now() where id = ${stored.id}`;
      if (checkout.organization_profile_id && checkout.quantity) {
        const [account] = await sql<
          { available_credits: number }[]
        >`select available_credits from participation_accounts where organization_profile_id = ${checkout.organization_profile_id} for update`;
        const recovered = Math.min(account?.available_credits ?? 0, checkout.quantity);
        manual = recovered < checkout.quantity;
        if (recovered)
          await sql`insert into participation_movements(organization_profile_id, quantity, type, reason, store_purchase_id, reference) values (${checkout.organization_profile_id}, ${recovered}, 'CONSUME', 'verified_google_play_refund', ${stored.id}, ${`STORE_REFUND:${stored.id}`})`;
        if (!manual)
          await sql`update mobile_store_purchases set status = 'refunded' where id = ${stored.id}`;
      } else if (
        stored.subscription_id &&
        stored.entitlement_starts_at &&
        stored.entitlement_ends_at
      ) {
        const [reset] =
          await sql`select h.id from premium_subscription_history h join user_premium_subscriptions s on s.id = h.subscription_id where s.user_id = ${checkout.user_id} and h.event_type = 'admin_revoked' and h.created_at >= ${new Date(stored.created_at).toISOString()} limit 1`;
        const remove = reset
          ? 0
          : unusedGrantMilliseconds(
              stored.entitlement_starts_at,
              stored.entitlement_ends_at,
              new Date(),
            );
        if (remove > 0) {
          await sql`update user_premium_subscriptions set starts_at = least(starts_at, greatest(now() - interval '1 millisecond', starts_at - (${remove}::bigint * interval '1 millisecond'))), expires_at = greatest(now(), expires_at - (${remove}::bigint * interval '1 millisecond')), updated_at = now() where user_id = ${checkout.user_id} and status = 'active'`;
          await sql`update mobile_store_purchases p set entitlement_starts_at = p.entitlement_starts_at - (${remove}::bigint * interval '1 millisecond'), entitlement_ends_at = p.entitlement_ends_at - (${remove}::bigint * interval '1 millisecond')
            from mobile_store_checkouts c where p.checkout_id = c.id and c.user_id = ${checkout.user_id} and p.status = 'completed' and p.entitlement_starts_at >= ${new Date(stored.entitlement_ends_at).toISOString()}`;
        }
        await sql`update user_premium_subscriptions set status = 'cancelled', updated_at = now() where id = ${stored.subscription_id} and (status <> 'active' or expires_at <= now())`;
        await sql`insert into premium_subscription_history(subscription_id,event_type) values (${stored.subscription_id},'refunded')`;
      }
      if (manual)
        await sql`update mobile_store_purchases set status = 'manual_review' where id = ${stored.id}`;
      await sql`insert into mobile_store_events(purchase_id,event_type) values (${stored.id},'refunded') on conflict do nothing`;
      if (manual)
        await sql`insert into mobile_store_events(purchase_id,event_type) values (${stored.id},'manual_review') on conflict do nothing`;
    });
  }
}
