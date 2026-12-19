import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import type { ApiEnv } from '@sosyospark/config';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import {
  shopierOffer,
  shopierAgreements,
  paymentReview,
  type PaymentSearch,
  type PaymentRequest,
  type PaymentReview,
  shopierProductUrl,
  type ShopierMode,
  shopierSettings,
  shopierTicket,
  type ShopierAction,
  type ShopierCheckout,
  type ShopierSku,
  type UpdatePremiumPlan,
} from '@sosyospark/contracts';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { listPayments, findPayment } from './payment-records.js';
import { FinanceService } from './finance.service.js';
import { DirectPurchasesService, type PurchaseRow } from './direct-purchases.service.js';
import { ShopierClient, shopierError, paidOrder, type PaidOrder } from './shopier-client.js';

type Row = {
  sku: ShopierSku;
  quantity: number | null;
  amount: string;
  product_id: string | null;
  creating: boolean;
  synced_at: Date | string | null;
  active: boolean;
  plan_id: string | null;
  duration_days: number | null;
};
const title = (item: Row) =>
  item.quantity
    ? `${item.quantity} Katılım Hakkı`
    : item.sku === 'monthly'
      ? 'Aylık Premium'
      : 'Yıllık Premium';
const hour = 3600_000;
@Injectable()
export class ShopierService implements OnModuleDestroy, OnModuleInit {
  private readonly logger = new Logger(ShopierService.name);
  private timer?: ReturnType<typeof setInterval>;
  private pending: Promise<void> | undefined;
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: DatabaseClient,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(FinanceService) private readonly finance: FinanceService,
    @Inject(DirectPurchasesService) private readonly direct: DirectPurchasesService,
  ) {}
  private async config(sql: TransactionSql) {
    const [row] =
      await sql`select enabled,encrypted_credentials from payment_provider_configs where provider='shopier' and environment='live'`;
    const credentials = row?.encrypted_credentials
      ? this.finance.decryptCredentials(row.encrypted_credentials)
      : undefined;
    const token = credentials?.shopierToken;
    // Credentials saved before modes were added belong to automatic connections.
    const mode: ShopierMode = credentials?.shopierMode ?? (token ? 'automatic' : 'manual');
    return {
      mode,
      token,
      enabled: Boolean(token && row?.enabled),
      client: token ? new ShopierClient(token) : null,
    };
  }
  private async catalog(sql: TransactionSql) {
    return sql<
      Row[]
    >`select s.*,coalesce(s.price_kurus,p.price_kurus)::text amount, p.id plan_id,p.duration_days,
 (s.quantity is not null or p.active is true) active from shopier_products s left join premium_plans p on p.code::text=s.sku
 order by s.quantity asc nulls last,s.sku`;
  }
  async offers(adminId?: string) {
    if (adminId) await this.finance.assertFinanceAdmin(adminId);
    const settings = await this.db.sql.begin(async (sql) => {
      const { enabled, client, mode } = await this.config(sql);
      const products = await this.catalog(sql);
      const [stats] = adminId
        ? await sql`select count(*)::int as count from payment_intents where provider='shopier' and status='pending' and created_at>=now()-interval '24 hours'`
        : [];
      return shopierSettings.parse({
        mode,
        connected: !!client,
        enabled,
        pending: stats?.count ?? 0,
        offers: products.map((p) => ({
          sku: p.sku,
          title: title(p),
          priceKurus: p.amount,
          available: !!(enabled && p.product_id && p.synced_at && p.active),
          productId: p.product_id,
          creating: p.creating,
          syncedAt: p.synced_at ? new Date(p.synced_at).toISOString() : null,
        })),
      });
    });
    return settings;
  }
  async storefront() {
    return (await this.offers()).offers.map((o) => shopierOffer.parse(o));
  }
  private async lock(sql: TransactionSql) {
    await sql`select pg_advisory_xact_lock(hashtext('shopier-catalog'))`;
  }
  private async validateConnection(client: ShopierClient, mode: ShopierMode, items: Row[]) {
    await client.testOrders();
    if (mode === 'manual') return;
    const linked = items.filter((p) => p.product_id);
    if (!linked.length) await client.testProducts();
    await Promise.all(
      linked.map(async (p) => {
        const remote = await client.get(p.product_id!);
        if (remote.priceData.price !== p.amount) shopierError('PRICE');
        if (p.active && remote.stockStatus !== 'inStock') shopierError('STOCK');
      }),
    );
  }
  async payments(adminId: string, input: PaymentSearch) {
    await this.finance.assertFinanceAdmin(adminId);
    return listPayments(this.db, input);
  }

  async review(adminId: string, input: PaymentRequest): Promise<PaymentReview> {
    await this.finance.assertFinanceAdmin(adminId);
    const result = (
      outcome: PaymentReview['outcome'],
      record: PaymentReview['record'],
      order: PaymentReview['order'],
    ) => paymentReview.parse({ outcome, record, order, checkedAt: new Date().toISOString() });
    if (input.action === 'view') {
      const record = await findPayment(this.db, { ref: input.ref });
      if (!record) shopierError('NOT_FOUND', 404);
      await this.finance.audit(this.db.sql, adminId, 'payment.view', input.ref, {});
      if (record.provider !== 'shopier' || !record.orderId) return result('record', record, null);
      const { client } = await this.db.sql.begin((sql) => this.config(sql));
      const remote = await client?.inspect(record.orderId).catch(() => null);
      return result(remote ? 'record' : 'unavailable', record, remote?.order ?? null);
    }
    const { client } = await this.db.sql.begin((sql) => this.config(sql));
    if (!client) shopierError('CONNECT');
    const test = input.action === 'checkTestOrder';
    const { order, paid } = await client.inspect(input.orderId, test ? input.productId : undefined);
    const outcome = test
      ? 'test'
      : !paid
        ? 'invalid'
        : (await this.apply(paid))
          ? 'verified'
          : 'unmatched';
    await this.finance.audit(
      this.db.sql,
      adminId,
      test
        ? 'shopier.checkTestOrder'
        : outcome === 'verified'
          ? 'shopier.verify'
          : 'shopier.inspect',
      input.orderId,
      test ? { productId: input.productId } : { outcome },
    );
    return result(outcome, await findPayment(this.db, { orderId: input.orderId }), order);
  }
  async change(adminId: string, input: ShopierAction) {
    await this.finance.assertFinanceAdmin(adminId);
    if (input.action === 'checkTestOrder') {
      const { client } = await this.db.sql.begin((sql) => this.config(sql));
      if (!client) shopierError('CONNECT');
      await client.checkTestOrder(input.orderId, input.productId);
      await this.finance.audit(this.db.sql, adminId, 'shopier.checkTestOrder', input.orderId, {
        productId: input.productId,
      });
    } else if (input.action === 'verify') {
      const { client } = await this.db.sql.begin((sql) => this.config(sql));
      if (!client) shopierError('CONNECT');
      const order = await client.order(input.orderId);
      if (!(await this.apply(order))) shopierError('ORDER');
      await this.finance.audit(this.db.sql, adminId, 'shopier.verify', order.id, {});
    } else if (input.action === 'create') {
      // Persist the reservation before POST. If a network reply is lost never duplicate a listing.
      const { client, product } = await this.db.sql.begin(async (sql) => {
        await this.lock(sql);
        const { client, mode } = await this.config(sql);
        if (!client) shopierError('CONNECT');
        if (mode !== 'automatic') shopierError('MODE');
        const product = (await this.catalog(sql)).find((p) => p.sku === input.sku);
        if (!product || product.product_id || product.creating || !product.active)
          shopierError('LINK_REQUIRED');
        await sql`update shopier_products set creating=true,creation_started_at=now() where sku=${product.sku}`;
        await this.finance.audit(sql, adminId, 'shopier.create', product.sku, {});
        return { client, product };
      });
      const productId = await client.create(title(product), product.amount, this.env.APP_ORIGIN);
      await this.changeProduct(adminId, { action: 'link', sku: product.sku, productId }, true);
    } else if (input.action === 'enable' || input.action === 'connect' || input.action === 'mode') {
      await this.db.sql.begin(async (sql) => {
        await this.lock(sql);
        const current = await this.config(sql);
        const items = await this.catalog(sql);
        const mode = input.action === 'enable' ? current.mode : (input.mode ?? current.mode);
        if (input.action === 'enable') {
          if (input.enabled) {
            if (!current.client) shopierError('CONNECT');
            if (!items.some((p) => p.active && p.product_id && p.synced_at))
              shopierError('LINK_REQUIRED');
            await this.validateConnection(current.client, mode, items);
          }
          await sql`update payment_provider_configs set enabled=${input.enabled},updated_at=now(),updated_by_user_id=${adminId} where provider='shopier'`;
        } else {
          if (input.action === 'mode' && current.mode === mode) return;
          const token = input.action === 'connect' ? input.token : current.token;
          if (!token) shopierError('CONNECT');
          if (items.some((p) => p.creating)) shopierError('IN_PROGRESS');
          await this.validateConnection(new ShopierClient(token), mode, items);
          const encrypted = this.finance.encryptCredentials({
            shopierToken: token,
            shopierMode: mode,
          });
          await sql`insert into payment_provider_configs(provider,environment,enabled,encrypted_credentials,credential_version,updated_by_user_id)
 values ('shopier','live',false,${encrypted},1,${adminId}) on conflict(provider) do update set
 enabled=false,environment='live',encrypted_credentials=excluded.encrypted_credentials,credential_version=payment_provider_configs.credential_version+1,updated_by_user_id=${adminId},updated_at=now()`;
          // Do not carry manual attestations across a seller or mode change.
          await sql`update shopier_products set synced_at=case when ${mode === 'automatic'} then now() else null end where product_id is not null`;
        }
        await this.finance.audit(sql, adminId, 'shopier.' + input.action, 'shopier', {
          previousMode: current.mode,
          mode,
          enabled: input.action === 'enable' && input.enabled,
        });
      });
    } else await this.changeProduct(adminId, input);
    return this.offers(adminId);
  }
  private async changeProduct(
    adminId: string,
    input: Extract<ShopierAction, { sku: ShopierSku }>,
    created = false,
  ) {
    await this.db.sql.begin(async (sql) => {
      await this.lock(sql);
      const products = await this.catalog(sql);
      const item = products.find((p) => p.sku === input.sku);
      if (!item) shopierError('PRODUCT');
      if (input.action === 'release') {
        const [released] =
          await sql`update shopier_products set creating=false,creation_started_at=null where sku=${item.sku} and creating and product_id is null and creation_started_at<now()-interval '2 minutes' returning sku`;
        if (!released) shopierError('IN_PROGRESS');
        await this.finance.audit(sql, adminId, 'shopier.release', item.sku, {});
        return;
      }
      const { client, mode } = await this.config(sql);
      if (input.action === 'unlink') {
        if (item.product_id !== input.productId) shopierError('STALE');
        await sql`update shopier_products set product_id=null,synced_at=null where sku=${item.sku}`;
        await this.finance.audit(sql, adminId, 'shopier.unlink', item.sku, {
          productId: item.product_id,
        });
        return;
      }
      if (input.action === 'create') shopierError('MODE');
      if (input.action === 'price') {
        if (!item.quantity) shopierError('PRODUCT');
        if ((input.mode ?? 'automatic') !== mode) shopierError('MODE');
      } else if ((input.action === 'manualLink') !== (mode === 'manual')) shopierError('MODE');
      if (
        input.action === 'manualLink' &&
        (!input.confirmed ||
          input.previousProductId !== item.product_id ||
          input.priceKurus !== item.amount)
      )
        shopierError('STALE');
      const amount = input.action === 'price' ? input.priceKurus : item.amount;
      const id =
        input.action === 'link' || input.action === 'manualLink'
          ? input.productId
          : item.product_id;
      if (input.action !== 'price' && !id) shopierError('LINK_REQUIRED');
      if (id) {
        if (!client) shopierError('CONNECT');
        if (products.some((p) => p.sku !== item.sku && p.product_id === id))
          shopierError('DUPLICATE');
        if (created && (!item.creating || item.product_id)) shopierError('DUPLICATE');
        if (mode === 'automatic') {
          if (input.action === 'link') {
            const remote = await client.get(id);
            if (remote.priceData.price !== amount) shopierError('PRICE');
          } else await client.sync(id, amount);
        }
      }
      if (mode === 'manual' && input.action === 'price' && amount === item.amount) return;
      const approved = !!id && (mode === 'automatic' || input.action === 'manualLink');
      await sql`update shopier_products set product_id=${id},price_kurus=${item.quantity ? amount : null},
 creation_started_at=case when ${id !== null} then null else creation_started_at end,creating=case when ${id !== null} then false else creating end,synced_at=case when ${approved} then now() else null end where sku=${item.sku}`;
      await this.finance.audit(sql, adminId, 'shopier.' + input.action, item.sku, {
        mode,
        previousProductId: item.product_id,
        productId: id,
        previous: item.amount,
        priceKurus: amount,
      });
    });
  }
  async updatePlan(adminId: string, publicId: string, input: UpdatePremiumPlan) {
    await this.finance.assertFinanceAdmin(adminId);
    await this.db.sql.begin(async (sql) => {
      await this.lock(sql);
      const [plan] =
        await sql`select code,price_kurus::text from premium_plans where public_id=${publicId} for update`;
      if (!plan) shopierError('PLAN', 404);
      const product = (await this.catalog(sql)).find((p) => p.sku === plan.code);
      if (input.priceKurus !== undefined && !/^[1-9][0-9]{0,9}$/.test(input.priceKurus))
        shopierError('PRICE');
      if (input.priceKurus && product?.product_id && input.priceKurus !== plan.price_kurus) {
        const { client, mode } = await this.config(sql);
        if (!client) shopierError('CONNECT');
        if (mode === 'automatic') await client.sync(product.product_id, input.priceKurus);
        await sql`update shopier_products set synced_at=case when ${mode === 'automatic'} then now() else null end where sku=${product.sku}`;
      }
      await sql`update premium_plans set active=coalesce(${input.active ?? null},active),
 price_kurus=coalesce(${input.priceKurus ?? null},price_kurus),duration_days=coalesce(${input.durationDays ?? null},duration_days),updated_at=now() where public_id=${publicId}`;
      await this.finance.audit(sql, adminId, 'shopier.plan', publicId, {
        previous: plan.price_kurus,
        ...input,
      });
    });
  }

  async checkout(userId: string, input: ShopierCheckout) {
    const agreements = shopierAgreements.parse(input.agreements);
    return this.db.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock_shared(hashtext('shopier-catalog'))`;
      const { client, enabled, mode } = await this.config(sql);
      if (!enabled || !client) shopierError('DISABLED');
      const [user] =
        await sql`select account_kind from users where id=${userId} and status='active' for update`;
      if (!user) shopierError('ACCOUNT', 403);
      const profileId = input.organizationProfilePublicId
        ? (await this.direct.requireBusiness(sql, userId, input.organizationProfilePublicId)).id
        : null;
      if (!profileId && user.account_kind !== 'member') shopierError('ACCOUNT', 403);
      await sql`select sku from shopier_products where sku=${input.sku} for share`;
      const item = (await this.catalog(sql)).find((p) => p.sku === input.sku);
      if (!item?.product_id || !item.active || !item.synced_at || !!profileId !== !!item.quantity)
        shopierError('DISABLED');
      if (input.expectedPriceKurus !== item.amount) shopierError('PRICE');
      let url = shopierProductUrl(item.product_id);
      if (mode === 'automatic') {
        const remote = await client.get(item.product_id);
        if (remote.priceData.price !== item.amount) shopierError('PRICE');
        if (remote.stockStatus !== 'inStock') shopierError('STOCK');
        url = remote.url;
      }
      const [prior] = await sql`select public_id,provider_reference,created_at from payment_intents
 where provider='shopier' and status='pending' and user_id=${userId} and organization_profile_id is not distinct from ${profileId}::uuid
 and product_snapshot->>'productId'=${item.product_id} and product_snapshot->>'sku'=${item.sku} and amount_kurus=${item.amount}
 and product_snapshot->'agreements'->>'version'=${agreements.version}
 and created_at>=now()-interval '1 hour' order by created_at desc limit 1`;
      if (prior)
        return shopierTicket.parse({
          publicId: prior.public_id,
          code: prior.provider_reference,
          url,
          expiresAt: new Date(new Date(prior.created_at).getTime() + hour).toISOString(),
        });

      const code = 'SS-' + randomBytes(12).toString('hex').toUpperCase();
      const snapshot = {
        agreements: { ...agreements, acceptedAt: new Date().toISOString() },
        mode,
        sku: item.sku,
        priceKurus: item.amount,
        productId: item.product_id,
        ...(item.quantity
          ? { quantity: item.quantity }
          : { planId: item.plan_id, durationDays: item.duration_days }),
      };
      const [intent] =
        await sql`insert into payment_intents(user_id,organization_profile_id,provider,purpose,amount_kurus,status,idempotency_key,provider_reference,product_snapshot,redirect_url)
 values(${userId},${profileId},'shopier',${item.quantity ? 'participation_purchase' : 'premium_purchase'},${item.amount},'pending',${randomUUID()},${code},${JSON.stringify(snapshot)}::jsonb,${url}) returning public_id,created_at`;
      return shopierTicket.parse({
        publicId: intent!.public_id,
        code,
        url,
        expiresAt: new Date(new Date(intent!.created_at).getTime() + hour).toISOString(),
      });
    });
  }

  private async apply(order: PaidOrder) {
    return this.db.sql.begin(async (sql) => {
      const [identity] =
        await sql`select user_id from payment_intents where provider='shopier' and provider_reference=${order.note}`;
      if (!identity) return false;
      await sql`select id from users where id=${identity.user_id} for update`;
      const [intent] = await sql<
        (PurchaseRow & { created_at: Date | string; provider_payment_id: string | null })[]
      >`select *,amount_kurus::text from payment_intents where provider='shopier' and provider_reference=${order.note} for update`;
      if (!intent) return false;
      if (intent.status === 'succeeded') return intent.provider_payment_id === order.id;
      const elapsed = Date.parse(order.dateCreated) - new Date(intent.created_at).getTime();
      if (
        intent.status !== 'pending' ||
        elapsed < -1000 ||
        elapsed > hour ||
        Date.parse(order.dateCreated) > Date.now() + 60000 ||
        intent.currency !== 'TRY' ||
        intent.amount_kurus !== order.totals.total ||
        intent.product_snapshot?.priceKurus !== intent.amount_kurus ||
        intent.product_snapshot?.productId !== order.lineItems[0]!.productId ||
        !['participation_purchase', 'premium_purchase'].includes(intent.purpose)
      )
        return false;
      await sql`select pg_advisory_xact_lock(hashtext(${'shopier-order:' + order.id}))`;
      const [prior] =
        await sql`select id from payment_intents where provider='shopier' and provider_payment_id=${order.id}`;
      if (prior) return false;
      await this.direct.fulfill(sql, intent, order.id, 'shopier');
      return true;
    });
  }

  // Read only paid orders from the seller API. No client callback or unsigned webhook can grant rights.
  async reconcile() {
    const scan = await this.db.sql.begin(async (sql) => {
      const pending =
        await sql`select provider_reference,created_at from payment_intents where provider='shopier' and status='pending' and created_at>=now()-interval '24 hours' order by created_at`;
      const [first] = pending;
      if (!first) return null;
      const { client } = await this.config(sql);
      return client
        ? {
            client,
            codes: new Set(pending.map((row) => row.provider_reference)),
            start: new Date(new Date(first.created_at).getTime() - 1500),
          }
        : null;
    });
    if (!scan) return;
    const end = new Date();
    for (let page = 1; page <= 100; page++) {
      const orders = await scan.client.list(scan.start, end, page);
      for (const raw of orders) {
        const order = paidOrder.safeParse(raw);
        if (!order.success || !scan.codes.has(order.data.note)) continue;
        try {
          const confirmed = await scan.client.order(order.data.id);
          if (confirmed.note === order.data.note && (await this.apply(confirmed)))
            scan.codes.delete(confirmed.note);
        } catch {
          this.logger.warn('SHOPIER_SETTLEMENT_RETRY');
        }
        if (!scan.codes.size) return;
      }
      if (orders.length < 50) break;
    }
  }
  onModuleInit() {
    if (this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => {
      if (!this.pending)
        this.pending = this.reconcile()
          .catch(() => this.logger.warn('SHOPIER_SCAN_RETRY'))
          .finally(() => {
            this.pending = undefined;
          });
    }, 30000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.pending;
  }
}
