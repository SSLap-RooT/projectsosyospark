import { checkoutTermsVersion, shopierCheckout } from '@sosyospark/contracts';
import { ShopierService } from './shopier.service.js';

import { NotificationsService } from '../notifications/notifications.service.js';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { createDatabaseClient, seedTurkiyeLocations } from '@sosyospark/database';
import { FinancialLedgerService, FinanceService } from './finance.service.js';
import { DirectPurchasesService } from './direct-purchases.service.js';
import { EventHostingService } from '../event-hosting/event-hosting.service.js';
import { AuctionsService } from '../auctions/auctions.service.js';
import { PremiumService } from '../premium/premium.service.js';
import { AdsService } from '../ads/ads.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import type { IyzicoBuyer, IyzicoVerifiedPayment } from './iyzico-provider.js';
import { MobileStoreService } from '../mobile/store.service.js';
import { PlayProvider, type PlayPurchase } from '../mobile/play-provider.js';
import { storeTokenHash } from '../mobile/store-security.js';
import { adminUserManagementResponseSchema } from '@sosyospark/contracts';
import { AdminUsersService } from '../moderation/admin-users.service.js';
import { BoostsService } from '../organizations/boosts.service.js';

// Explicit opt-in: never run this transition fixture against the application DB.
const url = process.env.PARTICIPATION_TEST_DATABASE_URL;
if (!url || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname))
  throw new Error('ISOLATED_PARTICIPATION_TEST_DATABASE_REQUIRED');
const db = createDatabaseClient({ connectionString: url, max: 10 });
const ledger = new FinancialLedgerService(db);
const notifications = new NotificationsService(db, {
  emit() {},
} as unknown as ConstructorParameters<typeof NotificationsService>[1]);
const hosting = new EventHostingService(db, ledger, notifications);
const auctions = new AuctionsService(db, ledger, hosting);
const initialized: { intentPublicId: string; amountKurus: string }[] = [];
const iyzico = {
  initialize: vi.fn(async (input: { intentPublicId: string; amountKurus: string }) => {
    initialized.push(input);
    return {
      token: `test:${input.intentPublicId}`,
      paymentPageUrl: `https://sandbox-cpp.iyzipay.com/pay/${input.intentPublicId}`,
    };
  }),
};
const env = { APP_ORIGIN: 'http://127.0.0.1:3000' };
const purchases = new DirectPurchasesService(db, env as never, ledger, iyzico as never);
const buyer = {
  id: randomUUID(),
  name: 'Test',
  surname: 'Buyer',
  identityNumber: '11111111111',
  email: 'test@example.test',
  gsmNumber: '+905551112233',
  registrationAddress: 'Test billing address',
  city: 'Antalya',
  country: 'Turkey',
  ip: '127.0.0.1',
  registrationDate: '2026-01-01 00:00:00',
} satisfies IyzicoBuyer;
const supplement = {
  identityNumber: buyer.identityNumber,
  gsmNumber: buyer.gsmNumber,
  registrationAddress: buyer.registrationAddress,
};
type Profile = { id: string; publicId: string; owner: string; organizationId: string };
let base: {
  provinceId: string;
  districtId: string;
  provinceSlug: string;
  districtSlug: string;
  categoryId: string;
};
let admin: ViewerScope;

function scope(userId: string): ViewerScope {
  return {
    ...base,
    userId,
    platformRole: 'standard_user',
    adminProvinceId: null,
    adminDistrictId: null,
    locationChangedAt: new Date(),
    nextLocationChangeAt: new Date(),
  };
}
async function user() {
  const email = `${randomUUID()}@example.test`;
  const [row] =
    await db.sql`insert into users(email, normalized_email, status) values (${email}, ${email}, 'active') returning id`;
  return row!.id as string;
}
async function business(): Promise<Profile> {
  const owner = await user();
  const [organization] =
    await db.sql`insert into organizations(type, legal_name, status, owner_user_id, approved_at) values ('business', 'Rights test', 'active', ${owner}, now()) returning id`;
  const [profile] =
    await db.sql`insert into organization_profiles(organization_id, slug, display_name, description, province_id, district_id, address_text, status, approved_at, verified, max_capacity, has_internet, facilities_updated_at)
    values (${organization!.id}, ${randomUUID()}, 'Rights venue', 'Rights test venue', ${base.provinceId}, ${base.districtId}, 'Test address', 'active', now(), true, 80, true, now()) returning id, public_id`;
  await db.sql`insert into organization_memberships(organization_id, user_id, role, status, approved_at) values (${organization!.id}, ${owner}, 'owner', 'active', now())`;
  return { id: profile!.id, publicId: profile!.public_id, organizationId: organization!.id, owner };
}
async function buy(profile: Profile, quantity: 1 | 3 | 5 | 10, settle = true) {
  const intent = await purchases.create(
    profile.owner,
    {
      purpose: 'participation_purchase',
      organizationProfilePublicId: profile.publicId,
      quantity,
      idempotencyKey: randomUUID(),
      iyzicoBuyer: supplement,
    },
    buyer,
  );
  const verified: IyzicoVerifiedPayment = {
    providerEventId: randomUUID(),
    providerReference: `test:${intent.publicId}`,
    paymentId: randomUUID(),
    status: 'succeeded',
    amountKurus: String(quantity * 10000),
    currency: 'TRY',
    conversationId: intent.publicId,
    basketId: `purchase:${intent.publicId}`,
  };
  if (settle) await db.sql.begin((sql) => purchases.settle(sql, verified));
  return { intent, verified };
}
async function round(credits = 3) {
  const starts = new Date(Date.now() + 86400000 * 100);
  const [event] =
    await db.sql`insert into events(slug, title, description, category_id, organizer_type, organizer_user_id, province_id, district_id, scope, status, hosting_mode, is_free, capacity, starts_at, ends_at, registration_deadline)
    values (${randomUUID()}, 'Rights event', 'Rights event description', ${base.categoryId}, 'platform_admin', ${admin.userId}, ${base.provinceId}, ${base.districtId}, 'district', 'published', 'sealed_hosting_bid', true, 30,
      ${starts.toISOString()}, ${new Date(starts.getTime() + 3600000).toISOString()}, ${new Date(starts.getTime() - 3600000).toISOString()}) returning id, public_id`;
  const result = await hosting.createRound(admin, {
    eventPublicId: event!.public_id,
    mode: 'sealed_hosting_bid',
    opensAt: new Date(Date.now() - 10000).toISOString(),
    closesAt: new Date(Date.now() + 3600000).toISOString(),
    minimumCapacity: 30,
    requiredParticipationCredits: credits,
  });
  // Registration threshold is an unrelated fixture policy; keep eligibility checks active.
  await db.sql`update event_hosting_settings set sealed_bid_min_registrations = 0`;
  await db.sql`update event_auctions set minimum_registration_count = 0 where public_id = ${result.publicId}`;
  await hosting.reviewRound(admin, result.publicId, { decision: 'approve' });
  await hosting.openRound(admin, result.publicId, {});
  return result;
}
async function participate(profile: Profile, publicId: string) {
  return hosting.submitBid(scope(profile.owner), publicId, {
    businessProfilePublicId: profile.publicId,
    committedCapacity: 30,
    participantBenefit: 'Free refreshments',
    facilityCommitments: ['Internet'],
    idempotencyKey: randomUUID(),
  });
}
async function balance(profile: Profile) {
  return (await purchases.account(profile.owner, profile.publicId)).account;
}

beforeAll(async () => {
  await seedTurkiyeLocations(db);
  const [row] =
    await db.sql`select p.id as "provinceId", d.id as "districtId", p.slug as "provinceSlug", d.slug as "districtSlug", c.id as "categoryId"
    from provinces p join districts d on d.province_id = p.id cross join event_categories c where c.active = true limit 1`;
  base = row as typeof base;
  const adminId = await user();
  await db.sql`insert into platform_role_assignments(user_id, role, active) values (${adminId}, 'super_admin', true)`;
  admin = { ...scope(adminId), platformRole: 'super_admin' };
  await db.sql`insert into payment_provider_configs(provider, enabled, environment) values ('iyzico', true, 'test') on conflict (provider) do update set enabled = true`;
});
afterAll(async () => db.close());

describe('Google Play and existing web purchases share authoritative entitlements', () => {
  const receipts = new Map<string, PlayPurchase>();
  const store = new MobileStoreService(
    db,
    { FINANCE_ENCRYPTION_KEY: 'a'.repeat(64) } as never,
    ledger,
  );
  let consume: MockInstance<PlayProvider['consume']>;
  beforeAll(() => {
    vi.stubEnv('MOBILE_API_ENABLED', 'true');
    vi.stubEnv('MOBILE_PLAY_ENABLED', 'true');
    vi.stubEnv('MOBILE_PLAY_TEST_ONLY', 'false');
    vi.stubEnv('GOOGLE_PLAY_SERVICE_ACCOUNT_FILE', '/not-read-by-mocked-provider.json');
    vi.spyOn(PlayProvider.prototype, 'purchase').mockImplementation(async (token) => {
      const receipt = receipts.get(token);
      if (!receipt) throw new Error('UNKNOWN_TEST_RECEIPT');
      return receipt;
    });
    vi.spyOn(PlayProvider.prototype, 'amount').mockResolvedValue('10000');
    consume = vi.spyOn(PlayProvider.prototype, 'consume').mockResolvedValue(undefined);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });
  async function receiptFor(
    owner: string,
    product: 'premium_monthly' | 'participation_3',
    profile?: Profile,
  ) {
    const checkout = await store.prepare(owner, {
      product,
      ...(profile ? { organizationProfilePublicId: profile.publicId } : {}),
    });
    const token = `test-receipt-${randomUUID()}`;
    const receipt: PlayPurchase = {
      orderId: `GPA.${randomUUID()}`,
      regionCode: 'TR',
      purchaseCompletionTime: new Date().toISOString(),
      obfuscatedExternalAccountId: checkout.accountId,
      obfuscatedExternalProfileId: checkout.checkoutId,
      purchaseStateContext: { purchaseState: 'PURCHASED' },
      productLineItem: [
        {
          productId: checkout.productId,
          productOfferDetails: {
            purchaseOptionId: 'buy',
            quantity: 1,
            refundableQuantity: 1,
            consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
          },
        },
      ],
    };
    receipts.set(token, receipt);
    return { input: { productId: checkout.productId, purchaseToken: token }, receipt };
  }
  async function refund(token: string, order: string) {
    await (store as unknown as { refund: (hash: string, order: string) => Promise<void> }).refund(
      storeTokenHash(token),
      order,
    );
  }
  it('grants Premium exactly once under parallel verification and rejects another account', async () => {
    const owner = await user(),
      { input } = await receiptFor(owner, 'premium_monthly');
    const result = await Promise.all(Array.from({ length: 4 }, () => store.verify(owner, input)));
    expect(new Set(result.map((item) => item.publicId)).size).toBe(1);
    const rows = await db.sql`select * from user_premium_subscriptions where user_id = ${owner}`;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.grant_source).toBe('google_play');
    const username = `store_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    await db.sql`insert into user_profiles(user_id,username,normalized_username,first_name,last_name,birth_date) values (${owner},${username},${username},'Store','Fixture','1990-01-15')`;
    const adminUsers = new AdminUsersService(
      db,
      { adminUser: async () => ({ user: { activeSanctions: [] } }) } as never,
      {} as never,
      {} as never,
      { listForUser: async () => [] } as never,
      {} as never,
    );
    const management = adminUserManagementResponseSchema.parse(
      await adminUsers.detail(admin, owner),
    );
    expect(management.user.membership?.source).toBe('purchase');

    expect(new Date(rows[0]!.expires_at).getTime() - new Date(rows[0]!.starts_at).getTime()).toBe(
      30 * 86400000,
    );
    const [evidence] =
      await db.sql`select token_ciphertext, ledger_transaction_id from mobile_store_purchases where id = ${result[0]!.publicId}`;
    expect(evidence!.token_ciphertext).not.toContain(input.purchaseToken);
    expect(evidence!.ledger_transaction_id).not.toBeNull();
    await expect(store.verify(await user(), input)).rejects.toThrow(
      'STORE_RECEIPT_ACCOUNT_MISMATCH',
    );
  });
  it('refunds unused rights once without changing existing web purchases', async () => {
    const profile = await business(),
      { input, receipt } = await receiptFor(profile.owner, 'participation_3', profile);
    await buy(profile, 1);
    await store.verify(profile.owner, input);
    expect((await balance(profile)).availableCredits).toBe(4);
    await refund(input.purchaseToken, receipt.orderId);
    await refund(input.purchaseToken, receipt.orderId);
    expect((await balance(profile)).availableCredits).toBe(1);
    const [evidence] =
      await db.sql`select status, reversal_transaction_id from mobile_store_purchases where token_hash = ${storeTokenHash(input.purchaseToken)}`;
    expect(evidence!.status).toBe('refunded');
    expect(evidence!.reversal_transaction_id).not.toBeNull();
    expect(
      await db.sql`select id from participation_movements where store_purchase_id in (select id from mobile_store_purchases where token_hash = ${storeTokenHash(input.purchaseToken)}) and type = 'CONSUME'`,
    ).toHaveLength(1);
  });
  it('preserves reserved rights on chargeback and recovers debt from the next web purchase', async () => {
    const profile = await business(),
      { input, receipt } = await receiptFor(profile.owner, 'participation_3', profile);
    await store.verify(profile.owner, input);
    await participate(profile, (await round()).publicId);
    expect((await balance(profile)).reservedCredits).toBe(3);
    await refund(input.purchaseToken, receipt.orderId);
    const [debt] =
      await db.sql`select status from mobile_store_purchases where token_hash = ${storeTokenHash(input.purchaseToken)}`;
    expect(debt!.status).toBe('manual_review');
    await buy(profile, 3);
    expect((await balance(profile)).availableCredits).toBe(0);
    expect((await balance(profile)).reservedCredits).toBe(3);
    const [recovered] =
      await db.sql`select status from mobile_store_purchases where token_hash = ${storeTokenHash(input.purchaseToken)}`;
    expect(recovered!.status).toBe('refunded');
  });
  it('keeps a later web Premium purchase when the earlier Play purchase is refunded', async () => {
    const owner = await user(),
      { input, receipt } = await receiptFor(owner, 'premium_monthly');
    await store.verify(owner, input);
    const [plan] =
      await db.sql`select public_id, price_kurus::text from premium_plans where code = 'monthly'`;
    const intent = await purchases.create(
      owner,
      {
        purpose: 'premium_purchase',
        planPublicId: plan!.public_id,
        idempotencyKey: randomUUID(),
        iyzicoBuyer: supplement,
      },
      buyer,
    );
    await db.sql.begin((sql) =>
      purchases.settle(sql, {
        providerReference: `test:${intent.publicId}`,
        conversationId: intent.publicId,
        basketId: `purchase:${intent.publicId}`,
        paymentId: randomUUID(),
        status: 'succeeded',
        amountKurus: plan!.price_kurus,
        currency: 'TRY',
      } as IyzicoVerifiedPayment),
    );
    await refund(input.purchaseToken, receipt.orderId);
    const [active] =
      await db.sql`select grant_source, expires_at from user_premium_subscriptions where user_id = ${owner} and status = 'active'`;
    expect(active!.grant_source).toBe('purchase');
    expect(new Date(active!.expires_at).getTime() - Date.now()).toBeGreaterThan(29.99 * 86400000);
    expect(new Date(active!.expires_at).getTime() - Date.now()).toBeLessThan(30.01 * 86400000);
  });
  it('recovers refunded rights when an auction releases their reservation', async () => {
    const profile = await business(),
      { input, receipt } = await receiptFor(profile.owner, 'participation_3', profile);
    await store.verify(profile.owner, input);
    const auction = await round(),
      bid = await participate(profile, auction.publicId);
    await refund(input.purchaseToken, receipt.orderId);
    await hosting.withdrawBid(scope(profile.owner), auction.publicId, bid.publicId);
    expect((await balance(profile)).availableCredits).toBe(0);
    expect((await balance(profile)).reservedCredits).toBe(0);
    const [stored] =
      await db.sql`select status from mobile_store_purchases where token_hash = ${storeTokenHash(input.purchaseToken)}`;
    expect(stored!.status).toBe('refunded');
  });
  it('commits a verified grant even if Google consumption temporarily fails', async () => {
    consume.mockRejectedValueOnce(new Error('temporary Google outage'));
    const owner = await user(),
      { input } = await receiptFor(owner, 'premium_monthly');
    const result = await store.verify(owner, input);
    const [first] =
      await db.sql`select consumed_at from mobile_store_purchases where id = ${result.publicId}`;
    expect(first!.consumed_at).toBeNull();
    await store.verify(owner, input);
    const [retried] =
      await db.sql`select consumed_at from mobile_store_purchases where id = ${result.publicId}`;
    expect(retried!.consumed_at).not.toBeNull();
    expect(
      await db.sql`select id from user_premium_subscriptions where user_id = ${owner}`,
    ).toHaveLength(1);
  });
});

describe('Participation rights: real PostgreSQL transactions', () => {
  it('records one atomic boost debit and preserves the balance on a retry or insufficient funds', async () => {
    const profile = await business();
    await buy(profile, 10);
    const [organization] =
      await db.sql`select public_id from organizations where id = ${profile.organizationId}`;
    const createPost = async () => {
      const [post] =
        await db.sql`insert into posts(author_user_id,organization_id,province_id,district_id,scope,body)
        values (${profile.owner},${profile.organizationId},${base.provinceId},${base.districtId},'district','Boost fixture') returning id,public_id`;
      return post!;
    };
    const boosts = new BoostsService(
      db,
      { manage: async () => ({ type: 'business', profiles: [{ viewerRole: 'owner' }] }) } as never,
      { assertMutationAllowed: async () => {} } as never,
    );
    const post = await createPost();
    const attempts = await Promise.allSettled([
      boosts.boost(organization!.public_id, profile.owner, post.public_id, '1_day'),
      boosts.boost(organization!.public_id, profile.owner, post.public_id, '1_day'),
    ]);
    if (attempts.every((result) => result.status === 'rejected')) {
      throw new AggregateError(
        attempts.flatMap((result) => (result.status === 'rejected' ? [result.reason] : [])),
        'Both boost attempts failed',
      );
    }
    expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const status = await boosts.status(organization!.public_id, profile.owner, post.public_id);
    expect(status).toMatchObject({ active: true, participationCost: 10, packageType: '1_day' });
    expect(Date.parse(status!.endsAt) - Date.parse(status!.startsAt)).toBe(86400000);
    expect((await balance(profile)).availableCredits).toBe(0);
    const movements =
      await db.sql`select quantity,boost_id from participation_movements where organization_profile_id = ${profile.id} and type = 'CONSUME'`;
    expect(movements).toHaveLength(1);
    expect(movements[0]!.quantity).toBe(10);
    expect(movements[0]!.boost_id).not.toBeNull();
    const second = await createPost();
    await expect(
      boosts.boost(organization!.public_id, profile.owner, second.public_id, '1_day'),
    ).rejects.toThrow('Not enough participation credits');
    expect(await db.sql`select id from boosted_posts where post_id = ${second.id}`).toHaveLength(0);
    expect((await balance(profile)).availableCredits).toBe(0);
  });
  it('has no personal credit account and rejects unauthorized business access', async () => {
    const profile = await business();
    const outsider = await user();
    await expect(purchases.account(outsider, profile.publicId)).rejects.toThrow();
    await expect(
      purchases.create(
        outsider,
        {
          purpose: 'participation_purchase',
          organizationProfilePublicId: profile.publicId,
          quantity: 1,
          idempotencyKey: randomUUID(),
          iyzicoBuyer: supplement,
        },
        buyer,
      ),
    ).rejects.toThrow();
    expect(
      (
        await db.sql`select * from participation_accounts where organization_profile_id = ${outsider}`
      ).length,
    ).toBe(0);
  });
  it.each([1, 3, 5, 10] as const)(
    'purchases %s rights at backend price, once under parallel settlement',
    async (quantity) => {
      const profile = await business();
      const { verified } = await buy(profile, quantity);
      await Promise.all(
        Array.from({ length: 5 }, () => db.sql.begin((sql) => purchases.settle(sql, verified))),
      );
      expect((await balance(profile)).availableCredits).toBe(quantity);
      expect(initialized.at(-1)?.amountKurus).toBe(String(quantity * 10000));
      const manager = await user();
      await db.sql`insert into organization_memberships(organization_id, user_id, role, status, approved_at) values (${profile.organizationId}, ${manager}, 'admin', 'active', now())`;
      expect((await purchases.account(manager, profile.publicId)).account.availableCredits).toBe(
        quantity,
      );
      expect(
        (
          await db.sql`select id from participation_movements where organization_profile_id = ${profile.id} and type = 'PURCHASE'`
        ).length,
      ).toBe(1);
    },
  );
  it('rejects invalid amounts, packages and unverified credit creation', async () => {
    const profile = await business();
    await expect(
      purchases.create(
        profile.owner,
        {
          purpose: 'participation_purchase',
          organizationProfilePublicId: profile.publicId,
          quantity: 2,
          idempotencyKey: randomUUID(),
          iyzicoBuyer: supplement,
        } as never,
        buyer,
      ),
    ).rejects.toThrow();
    const intent = await purchases.create(
      profile.owner,
      {
        purpose: 'participation_purchase',
        organizationProfilePublicId: profile.publicId,
        quantity: 1,
        idempotencyKey: randomUUID(),
        iyzicoBuyer: supplement,
      },
      buyer,
    );
    await expect(
      db.sql.begin((sql) =>
        purchases.settle(sql, {
          providerReference: `test:${intent.publicId}`,
          conversationId: intent.publicId,
          basketId: `purchase:${intent.publicId}`,
          paymentId: randomUUID(),
          status: 'succeeded',
          amountKurus: '1',
          currency: 'TRY',
        } as never),
      ),
    ).rejects.toThrow();
    expect((await balance(profile)).availableCredits).toBe(0);
  });
  it('reserves once, locks required credits and consumes winner/releases losers once', async () => {
    const a = await business();
    const b = await business();
    await buy(a, 5);
    await buy(b, 5);
    const auction = await round(3);
    const bids = await Promise.all(
      Array.from({ length: 3 }, () => participate(a, auction.publicId)),
    );
    const loser = await participate(b, auction.publicId);
    expect(new Set(bids.map((bid) => bid.publicId)).size).toBe(1);
    expect(await balance(a)).toMatchObject({ availableCredits: 2, reservedCredits: 3 });
    await expect(
      auctions.update(admin, auction.publicId, { requiredParticipationCredits: 4 }),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        code: 'AUCTION_REQUIRED_CREDITS_LOCKED',
        message: 'İlk işletme katıldıktan sonra Katılım Hakkı değiştirilemez.',
      },
    });
    await expect(
      db.sql`update event_auctions set required_participation_credits = 4 where public_id = ${auction.publicId}`,
    ).rejects.toThrow('AUCTION_REQUIRED_CREDITS_LOCKED');
    expect(await hosting.getRound(admin, auction.publicId, true)).toMatchObject({
      requiredParticipationCredits: 3,
      participationLocked: true,
    });
    await hosting.closeRound(admin, auction.publicId);
    await Promise.all(
      Array.from({ length: 3 }, () =>
        hosting.selectHost(admin, auction.publicId, bids[0]!.publicId, 'Manual selection'),
      ),
    );
    expect(await balance(a)).toMatchObject({ availableCredits: 2, reservedCredits: 0 });
    expect(await balance(b)).toMatchObject({ availableCredits: 5, reservedCredits: 0 });
    await expect(
      hosting.selectHost(admin, auction.publicId, loser.publicId, 'Different winner'),
    ).rejects.toThrow();
    const detail = await hosting.getRound(admin, auction.publicId, true);
    expect(detail.status).toBe('awarded');
    expect(
      (
        await db.sql`select id from auction_payment_obligations where auction_id = (select id from event_auctions where public_id = ${auction.publicId})`
      ).length,
    ).toBe(0);
  });
  it('prevents spending the same credits concurrently across auctions', async () => {
    const profile = await business();
    await buy(profile, 3);
    const a = await round();
    const b = await round();
    const results = await Promise.allSettled([
      participate(profile, a.publicId),
      participate(profile, b.publicId),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await balance(profile)).toMatchObject({ availableCredits: 0, reservedCredits: 3 });
    await expect(
      db.sql`update participation_accounts set available_credits = -1 where organization_profile_id = ${profile.id}`,
    ).rejects.toThrow();
    await expect(
      db.sql`update participation_accounts set reserved_credits = -1 where organization_profile_id = ${profile.id}`,
    ).rejects.toThrow();
  });
  it('releases on allowed withdrawal, disqualification and cancellation without double release', async () => {
    for (const action of ['withdraw', 'disqualify', 'cancel']) {
      const profile = await business();
      await buy(profile, 3);
      const auction = await round();
      const bid = await participate(profile, auction.publicId);
      if (action === 'withdraw')
        await hosting.withdrawBid(scope(profile.owner), auction.publicId, bid.publicId);
      if (action === 'disqualify') {
        await auctions.disqualify(admin, auction.publicId, bid.publicId, {
          reason: 'False declaration',
          penalty: true,
        });
        await auctions.disqualify(admin, auction.publicId, bid.publicId, {
          reason: 'False declaration',
          penalty: true,
        });
      }
      if (action === 'cancel') {
        await hosting.cancelRound(admin, auction.publicId, 'Admin cancellation');
        await hosting.cancelRound(admin, auction.publicId, 'Admin cancellation retry');
      }
      const [reservation] =
        await db.sql`select id from participation_reservations where bid_id = (select id from auction_bids where public_id = ${bid.publicId})`;
      await db.sql`select participation_resolve(${reservation!.id}, 'RELEASE', 'retry')`;
      expect(await balance(profile)).toMatchObject({ availableCredits: 3, reservedCredits: 0 });
      expect(
        (
          await db.sql`select id from participation_movements where reservation_id = ${reservation!.id} and type = 'RELEASE'`
        ).length,
      ).toBe(1);
    }
  });
  it('blocks old wallet purchase services', async () => {
    const profile = await business();
    const finance = new FinanceService(db, env as never, ledger, iyzico as never);
    await expect(
      finance.createPaymentIntent(profile.owner, { purpose: 'wallet_topup' } as never),
    ).rejects.toThrow();
    await expect(
      new PremiumService(db, ledger).purchase(profile.owner, {} as never),
    ).rejects.toThrow();
    await expect(
      new AdsService(db, ledger, {} as never, env as never, notifications).activate(
        profile.owner,
        randomUUID(),
        {} as never,
      ),
    ).rejects.toThrow();
  });
  it('protects paid snapshots, rights history and canonical ad durations', async () => {
    const profile = await business();
    const { intent } = await buy(profile, 3);
    await expect(
      db.sql`update payment_intents set amount_kurus = 10000 where public_id = ${intent.publicId}`,
    ).rejects.toThrow('PURCHASE_SNAPSHOT_IMMUTABLE');
    await expect(
      db.sql`update participation_movements set quantity = 10 where organization_profile_id = ${profile.id}`,
    ).rejects.toThrow('PARTICIPATION_HISTORY_IMMUTABLE');
    await expect(
      db.sql`update ad_packages set duration_days = 31 where code = 'monthly'`,
    ).rejects.toThrow();
    const auction = await round(3);
    await auctions.update(admin, auction.publicId, { requiredParticipationCredits: 1 });
    const bid = await participate(profile, auction.publicId);
    expect(await balance(profile)).toMatchObject({ availableCredits: 2, reservedCredits: 1 });
    await hosting.closeRound(admin, auction.publicId);
    await expect(
      hosting.withdrawBid(scope(profile.owner), auction.publicId, bid.publicId),
    ).rejects.toThrow();
    await hosting.cancelRound(admin, auction.publicId, 'End fixture');
    const [reservation] =
      await db.sql`select r.id from participation_reservations r join auction_bids b on b.id = r.bid_id where b.public_id = ${bid.publicId}`;
    await expect(
      db.sql`update participation_reservations set state = 'RESERVED' where id = ${reservation!.id}`,
    ).rejects.toThrow('PARTICIPATION_RESERVATION_IMMUTABLE');
    const rows = await db.sql`select a.organization_profile_id from participation_accounts a
      where a.available_credits <> coalesce((select sum(case when m.type in ('PURCHASE','RELEASE') then m.quantity when m.type = 'RESERVE' or (m.type = 'CONSUME' and m.reservation_id is null) then -m.quantity else 0 end) from participation_movements m where m.organization_profile_id = a.organization_profile_id),0)
      or a.reserved_credits <> coalesce((select sum(case when m.type = 'RESERVE' then m.quantity when m.type in ('RELEASE','CONSUME') and m.reservation_id is not null then -m.quantity else 0 end) from participation_movements m where m.organization_profile_id = a.organization_profile_id),0)`;
    expect(rows).toHaveLength(0);
  });
  it('verified callback and duplicate webhook settle the business purchase only once', async () => {
    const profile = await business();
    const { intent, verified } = await buy(profile, 3, false);
    const provider = {
      ...iyzico,
      retrieve: vi.fn(async () => verified),
      verifyWebhookSignatureV3: vi.fn((_body: unknown, signature?: string) => {
        if (signature !== 'valid') throw new Error('INVALID_WEBHOOK_SIGNATURE');
      }),
      webhookReference: () => ({
        eventId: `event:${intent.publicId}`,
        token: verified.providerReference,
        conversationId: intent.publicId,
      }),
    };
    const finance = new FinanceService(db, env as never, ledger, provider as never);
    await finance.handleIyzicoCallback(verified.providerReference);
    await finance.handleIyzicoWebhook({}, 'valid');
    await finance.handleIyzicoWebhook({}, 'valid');
    await expect(finance.handleIyzicoWebhook({}, 'invalid')).rejects.toThrow();
    expect(await balance(profile)).toMatchObject({ availableCredits: 3, reservedCredits: 0 });
    expect(
      await db.sql`select id from participation_movements where organization_profile_id = ${profile.id} and type = 'PURCHASE'`,
    ).toHaveLength(1);
  });
  it('transition preflight preserves historical amounts and fails closed on every live legacy state', async () => {
    const migration = readFileSync(
      new URL(
        '../../../../packages/database/drizzle/0060_participation_accounts.sql',
        import.meta.url,
      ),
      'utf8',
    );
    const preflight = migration.slice(0, migration.indexOf('ALTER TABLE event_auctions'));
    for (const status of [
      'draft',
      'open',
      'closed',
      'winner_selected',
      'payment_pending',
      'payment_defaulted',
    ]) {
      await expect(
        db.sql.begin(async (sql) => {
          await sql`create temporary table event_auctions(mode text, status text, amount_kurus bigint) on commit drop`;
          await sql`insert into event_auctions values ('sealed_hosting_bid', ${status}, 12345)`;
          await sql.unsafe(preflight);
        }),
      ).rejects.toThrow('ACTIVE_LEGACY_AUCTION_TRANSITION_BLOCKED');
    }
    await db.sql.begin(async (sql) => {
      await sql`create temporary table event_auctions(mode text, status text, amount_kurus bigint) on commit drop`;
      await sql`insert into event_auctions values ('sealed_hosting_bid', 'awarded', 12345), ('sealed_hosting_bid', 'cancelled', 67890)`;
      await sql.unsafe(preflight);
      expect(
        (await sql`select amount_kurus::text from event_auctions order by amount_kurus`).map(
          (r) => r.amount_kurus,
        ),
      ).toEqual(['12345', '67890']);
    });
    expect(migration).not.toMatch(/(?:DELETE FROM|TRUNCATE)\s+(?:ledger_|payment_|auction_)/i);
  });
  it('activates premium directly without a personal balance and extends only once per payment', async () => {
    const owner = await user();
    const [plan] =
      await db.sql`select public_id, price_kurus::text from premium_plans where code = 'monthly'`;
    const intent = await purchases.create(
      owner,
      {
        purpose: 'premium_purchase',
        planPublicId: plan!.public_id,
        idempotencyKey: randomUUID(),
        iyzicoBuyer: supplement,
      },
      buyer,
    );
    const verified = {
      providerReference: `test:${intent.publicId}`,
      conversationId: intent.publicId,
      basketId: `purchase:${intent.publicId}`,
      paymentId: randomUUID(),
      status: 'succeeded',
      amountKurus: plan!.price_kurus,
      currency: 'TRY',
    } as IyzicoVerifiedPayment;
    await Promise.all(
      Array.from({ length: 4 }, () => db.sql.begin((sql) => purchases.settle(sql, verified))),
    );
    const subscriptions =
      await db.sql`select id, starts_at, expires_at from user_premium_subscriptions where user_id = ${owner}`;
    expect(subscriptions).toHaveLength(1);
    expect(
      new Date(subscriptions[0]!.expires_at).getTime() -
        new Date(subscriptions[0]!.starts_at).getTime(),
    ).toBe(30 * 86400000);
    expect((await db.sql`select id from ledger_accounts where owner_id = ${owner}`).length).toBe(0);
  });
  it.each(['weekly', 'monthly'] as const)(
    'rejects automatic %s ads without spending participation rights',
    async (code) => {
      const profile = await business();
      await buy(profile, 3);
      const ads = new AdsService(db, ledger, {} as never, env as never, notifications);
      await expect(
        ads.create(profile.owner, {
          organizationProfilePublicId: profile.publicId,
          title: 'Test advertisement',
          body: 'Test campaign content',
          pricingRulePublicId: code,
          targetScope: 'district',
          provinceId: base.provinceId,
          districtId: base.districtId,
          startsAt: new Date(Date.now() + 3600000).toISOString(),
        }),
      ).rejects.toMatchObject({ status: 410 });
      const calls = iyzico.initialize.mock.calls.length;
      await expect(
        purchases.create(
          profile.owner,
          {
            purpose: 'ad_purchase',
            campaignPublicId: randomUUID(),
            idempotencyKey: randomUUID(),
            iyzicoBuyer: supplement,
          },
          buyer,
        ),
      ).rejects.toMatchObject({ status: 410 });
      expect(iyzico.initialize.mock.calls.length).toBe(calls);
      expect(await balance(profile)).toMatchObject({ availableCredits: 3, reservedCredits: 0 });
    },
  );
  it('does not refund a consumed winner; reopening requires fresh participation', async () => {
    const a = await business();
    const b = await business();
    await buy(a, 5);
    await buy(b, 5);
    const auction = await round(3);
    const winner = await participate(a, auction.publicId);
    const loser = await participate(b, auction.publicId);
    await hosting.closeRound(admin, auction.publicId);
    const assignment = await hosting.selectHost(
      admin,
      auction.publicId,
      winner.publicId,
      'Select winner',
    );
    await hosting.withdrawSelectedHost(scope(a.owner), assignment.publicId, 'Cannot host');
    expect(await balance(a)).toMatchObject({ availableCredits: 2, reservedCredits: 0 });
    expect(await balance(b)).toMatchObject({ availableCredits: 5, reservedCredits: 0 });
    await expect(
      hosting.selectHost(admin, auction.publicId, loser.publicId, 'No new reservation'),
    ).rejects.toThrow();
    const reopening = await hosting.requestReopenRound(admin, auction.publicId, {
      closesAt: new Date(Date.now() + 7200000).toISOString(),
      reason: 'Selected host withdrew; request fresh participation.',
    });
    expect(reopening).toMatchObject({ status: 'draft', approvalStatus: 'pending_approval' });
    await expect(hosting.openRound(admin, auction.publicId, {})).rejects.toMatchObject({
      response: { code: 'EVENT_HOSTING_APPROVAL_REQUIRED' },
    });
    expect(await balance(a)).toMatchObject({ availableCredits: 2, reservedCredits: 0 });
    expect(await balance(b)).toMatchObject({ availableCredits: 5, reservedCredits: 0 });
    await hosting.reviewRound(admin, auction.publicId, { decision: 'approve' });
    await hosting.openRound(admin, auction.publicId, {});
    const fresh = await participate(b, auction.publicId);
    expect(await balance(b)).toMatchObject({ availableCredits: 2, reservedCredits: 3 });
    await hosting.closeRound(admin, auction.publicId);
    await hosting.selectHost(admin, auction.publicId, fresh.publicId, 'New participation');
    expect(await balance(b)).toMatchObject({ availableCredits: 2, reservedCredits: 0 });
  });
});

it('synchronizes Shopier prices and settles only verified matching orders exactly once even after a price change', async () => {
  const config = { ...env, FINANCE_ENCRYPTION_KEY: randomUUID() } as never;
  const finance = new FinanceService(db, config, ledger, iyzico as never);
  const service = new ShopierService(db, config, finance, purchases);
  const actor = admin.userId;
  const token = randomUUID();
  const businessProfile = await business();
  const member = await user();
  let price = '300.00';
  let rejected = false;
  const orders: unknown[] = [];
  const mock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const target = new URL(String(url));
    expect(target.origin).toBe('https://api.shopier.com');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer ' + token);
    const path = target.pathname;
    if (path.startsWith('/v1/orders/'))
      return Response.json(
        orders
          .slice()
          .reverse()
          .find((o) => (o as { id: string }).id === path.split('/').pop()),
      );
    if (path === '/v1/orders') return Response.json(orders);
    if (path === '/v1/products' && init?.method === 'GET') return Response.json([]);
    if (path === '/v1/products') {
      const body = JSON.parse(String(init?.body));
      if (rejected) return Response.json({}, { status: 422 });
      expect(body.type).toBe('digital');
      expect(body.priceData.price).toBe('300.00');
      return Response.json({ id: '101' });
    }
    if (init?.method === 'PUT') {
      if (rejected) return Response.json({}, { status: 422 });
      price = JSON.parse(String(init.body)).priceData.price;
    }
    const id = path.split('/').pop();
    return Response.json({
      id,
      url: 'https://www.shopier.com/' + id,
      type: 'digital',
      priceData: { currency: 'TRY', price: id === '101' ? price : '99.00' },
      stockStatus: 'inStock',
    });
  });
  try {
    await expect(service.change(member, { action: 'connect', token })).rejects.toThrow();
    const settings = await service.change(actor, { action: 'connect', token, mode: 'automatic' });
    expect(JSON.stringify(settings)).not.toContain(token);
    expect(settings.offers).toHaveLength(6);
    expect(settings.enabled).toBe(false);
    expect(
      (
        await db.sql`select encrypted_credentials from payment_provider_configs where provider='shopier'`
      )[0]!.encrypted_credentials,
    ).not.toContain(token);
    rejected = true;
    await expect(service.change(actor, { action: 'create', sku: 'rights-3' })).rejects.toThrow();
    rejected = false;
    await expect(service.change(actor, { action: 'create', sku: 'rights-3' })).rejects.toThrow();
    await expect(service.change(actor, { action: 'release', sku: 'rights-3' })).rejects.toThrow();
    await db.sql`update shopier_products set creation_started_at=now()-interval '3 minutes' where sku='rights-3'`;
    await service.change(actor, { action: 'release', sku: 'rights-3' });
    await service.change(actor, { action: 'create', sku: 'rights-3' });
    await service.change(actor, { action: 'link', sku: 'monthly', productId: '102' });
    await service.change(actor, { action: 'enable', enabled: true });
    rejected = true;
    await expect(
      service.change(actor, { action: 'price', sku: 'rights-3', priceKurus: '24680' }),
    ).rejects.toThrow();
    expect((await service.storefront()).find((p) => p.sku === 'rights-3')!.priceKurus).toBe(
      '30000',
    );
    rejected = false;
    await service.change(actor, { action: 'price', sku: 'rights-3', priceKurus: '24680' });
    expect(price).toBe('246.80');
    const input = {
      sku: 'rights-3' as const,
      agreements: { distanceSale: true, delivery: true, version: checkoutTermsVersion } as const,
      expectedPriceKurus: '24680',
      organizationProfilePublicId: businessProfile.publicId,
    };
    expect(shopierCheckout.safeParse({ ...input, agreements: undefined }).success).toBe(false);
    expect(
      shopierCheckout.safeParse({ ...input, agreements: { ...input.agreements, delivery: false } })
        .success,
    ).toBe(false);
    await expect(service.checkout(member, input)).rejects.toThrow();
    await expect(
      service.checkout(businessProfile.owner, { ...input, expectedPriceKurus: '1' }),
    ).rejects.toThrow();
    const ticket = await service.checkout(businessProfile.owner, input);
    expect(await service.checkout(businessProfile.owner, input)).toEqual(ticket);
    await service.change(actor, { action: 'price', sku: 'rights-3', priceKurus: '24900' });
    const order = {
      id: '1010',
      shippingInfo: {
        firstName: 'Örnek',
        email: 'example@example.org',
        address: 'excluded',
        nationalId: 'excluded',
      },
      billingInfo: { lastName: 'Alıcı', phone: '123', taxNumber: 'excluded' },
      paymentToken: 'excluded',
      note: ticket.code,
      dateCreated: new Date().toISOString(),
      currency: 'TRY',
      paymentStatus: 'paid',
      totals: { total: '246.80', subtotal: '246.80' },
      lineItems: [{ productId: '101', type: 'digital', quantity: 1, price: '246.80' }],
    };
    orders.push(
      { ...order, paymentStatus: 'unpaid' },
      { ...order, note: 'bad' },
      { ...order, refunds: [{ status: 'succeeded' }] },
      { ...order, dateCreated: '2022-01-01T00:00:00Z' },
      { ...order, lineItems: [{ ...order.lineItems[0], productId: '102' }] },
    );
    await service.reconcile();
    expect((await balance(businessProfile)).availableCredits).toBe(0);
    const search = { search: '1010', provider: 'shopier' as const, page: 1 };
    const verify = { action: 'verify' as const, orderId: '1010' };
    await expect(service.payments(member, search)).rejects.toThrow();
    await expect(service.review(member, verify)).rejects.toThrow();
    expect(await service.review(actor, verify)).toMatchObject({
      outcome: 'unmatched',
      record: null,
    });
    expect((await service.payments(actor, search)).items).toHaveLength(0);
    orders.push(order);
    await Promise.all([service.reconcile(), service.reconcile()]);
    expect((await balance(businessProfile)).availableCredits).toBe(3);
    const results = await service.payments(actor, search);
    expect(results.items).toHaveLength(1);
    expect(results.items[0]).toMatchObject({ ref: ticket.publicId, amountKurus: '24680' });
    expect(JSON.stringify(results)).not.toContain(ticket.code);
    expect(JSON.stringify(results)).not.toContain('email');
    const detail = await service.review(actor, { action: 'view', ref: ticket.publicId });
    expect(detail).toMatchObject({
      record: {
        organizationId: businessProfile.publicId,
        version: checkoutTermsVersion,
        acceptedAt: expect.any(String),
      },
      order: {
        shippingInfo: { firstName: 'Örnek' },
        billingInfo: { lastName: 'Alıcı' },
        note: ticket.code,
      },
    });
    expect(JSON.stringify(detail)).not.toContain('excluded');
    expect(await service.review(actor, verify)).toMatchObject({ outcome: 'verified' });
    expect((await balance(businessProfile)).availableCredits).toBe(3);
    const premium = await service.checkout(member, {
      sku: 'monthly',
      agreements: { distanceSale: true, delivery: true, version: checkoutTermsVersion } as const,
      expectedPriceKurus: '9900',
    });
    const purchase = {
      ...order,
      note: premium.code,
      dateCreated: new Date().toISOString(),
      totals: { total: '99', subtotal: '99.00' },
      lineItems: [{ ...order.lineItems[0], productId: '102', price: '99.00' }],
    };
    orders.push(purchase);
    await service.reconcile();
    expect(
      await db.sql`select id from user_premium_subscriptions where user_id=${member}`,
    ).toHaveLength(0);
    orders.push({ ...purchase, id: '1011' });
    await service.change(actor, { action: 'enable', enabled: false });
    await service.reconcile();
    expect(
      await db.sql`select id from user_premium_subscriptions where user_id=${member} and status='active'`,
    ).toHaveLength(1);
    await service.change(actor, { action: 'verify', orderId: '1011' });
    expect(
      await db.sql`select id from ledger_transactions where idempotency_operation='payment.shopier.purchase' and idempotency_actor_id in (${member},${businessProfile.owner})`,
    ).toHaveLength(2);
  } finally {
    mock.mockRestore();
    await db.sql`update payment_provider_configs set enabled=false,environment='test',encrypted_credentials='' where provider='shopier'`;
    await db.sql`update shopier_products set product_id=null,synced_at=null,creating=false,price_kurus=quantity::bigint*10000 where sku in ('rights-3','monthly')`;
  }
});
it('supports manual Shopier sales when products are forbidden, with price approval and fail-closed mode switches', async () => {
  const config = { ...env, FINANCE_ENCRYPTION_KEY: randomUUID() } as never;
  const service = new ShopierService(
    db,
    config,
    new FinanceService(db, config, ledger, iyzico as never),
    purchases,
  );
  const actor = admin.userId;
  const profile = await business();
  const member = await user();
  const token = randomUUID();
  const input = {
    sku: 'rights-1' as const,
    agreements: { distanceSale: true, delivery: true, version: checkoutTermsVersion } as const,
    expectedPriceKurus: '10000',
    organizationProfilePublicId: profile.publicId,
  };
  const link = {
    action: 'manualLink',
    sku: 'rights-1',
    productId: '405',
    confirmed: true,
    previousProductId: null,
    priceKurus: '10000',
  } as const;
  const [plan] =
    await db.sql`select public_id,price_kurus::text from premium_plans where code='monthly'`;
  const original = plan!.price_kurus;
  let canReadProduct = false,
    canReadOrders = false,
    productCalls = 0,
    detail = true;
  const orders: {
    id: string;
    note: string;
    dateCreated: string;
    currency: string;
    paymentStatus: string;
    totals: { total: string; subtotal: string };
    lineItems: { productId: string; type: string; quantity: number; price: string }[];
  }[] = [];
  const mock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname;
    expect(init?.method).toBe('GET');
    if (path === '/v1/orders')
      return canReadOrders ? Response.json(orders) : Response.json({}, { status: 403 });
    if (path.startsWith('/v1/orders/'))
      return detail
        ? Response.json(orders.find((o) => o.id === path.split('/').pop()))
        : Response.json({}, { status: 403 });
    productCalls++;
    if (!canReadProduct) return Response.json({}, { status: 403 });
    const id = path.split('/').pop();
    return Response.json({
      id,
      url: 'https://www.shopier.com/' + id,
      type: 'digital',
      stockStatus: 'inStock',
      priceData: { currency: 'TRY', price: '105.00' },
    });
  });
  try {
    const connect = { action: 'connect', mode: 'manual', token } as const;
    await expect(service.change(actor, connect)).rejects.toThrow('SHOPIER_ORDERS_ACCESS');
    canReadOrders = true;
    const ready = await service.change(actor, connect);
    expect(ready).toMatchObject({ mode: 'manual', connected: true, enabled: false });
    expect(JSON.stringify(ready)).not.toContain(token);
    await expect(service.change(member, link)).rejects.toThrow();
    await expect(service.change(actor, { ...link, priceKurus: '1' })).rejects.toThrow(
      'SHOPIER_STALE',
    );
    await service.change(actor, link);
    await expect(
      service.change(actor, { ...link, sku: 'rights-3', priceKurus: '30000' }),
    ).rejects.toThrow('SHOPIER_DUPLICATE');
    await expect(service.change(actor, { action: 'create', sku: 'rights-3' })).rejects.toThrow(
      'SHOPIER_MODE',
    );
    await expect(service.change(actor, { action: 'sync', sku: link.sku })).rejects.toThrow(
      'SHOPIER_MODE',
    );
    await service.change(actor, { action: 'enable', enabled: true });
    const ticket = await service.checkout(profile.owner, input);
    expect(ticket.url).toBe('https://www.shopier.com/405');
    const order = {
      id: '4311',
      note: ticket.code,
      dateCreated: new Date().toISOString(),
      currency: 'TRY',
      paymentStatus: 'paid',
      totals: { total: '100.00', subtotal: '100' },
      lineItems: [{ productId: '405', type: 'digital', quantity: 1, price: '100.00' }],
    };
    orders.push({
      ...order,
      id: '4312',
      totals: { total: '1', subtotal: '1' },
      lineItems: [{ ...order.lineItems[0]!, price: '1' }],
    });
    await service.reconcile();
    expect((await balance(profile)).availableCredits).toBe(0);
    orders[0]!.note = 'SS-TEST';
    await service.change(actor, { action: 'checkTestOrder', orderId: '4312', productId: '405' });
    expect(
      await service.review(actor, { action: 'checkTestOrder', orderId: '4312', productId: '405' }),
    ).toMatchObject({
      outcome: 'test',
      record: { test: true, email: null },
      order: { note: 'SS-TEST' },
    });
    expect(
      (await service.payments(actor, { search: '4312', provider: 'shopier', page: 1 })).items,
    ).toHaveLength(1);
    await expect(
      service.change(actor, { action: 'checkTestOrder', orderId: '4312', productId: '406' }),
    ).rejects.toThrow('SHOPIER_TEST_ORDER');
    await expect(service.change(actor, { action: 'verify', orderId: '4312' })).rejects.toThrow(
      'SHOPIER_ORDER',
    );
    orders.push(order);
    detail = false;
    await service.reconcile();
    expect((await balance(profile)).availableCredits).toBe(0);
    await service.change(actor, {
      action: 'price',
      mode: 'manual',
      sku: 'rights-1',
      priceKurus: '10500',
    });
    await expect(
      service.checkout(profile.owner, { ...input, expectedPriceKurus: '10500' }),
    ).rejects.toThrow('SHOPIER_DISABLED');
    detail = true;
    await Promise.all([service.reconcile(), service.reconcile()]);
    expect((await balance(profile)).availableCredits).toBe(1);
    await service.change(actor, {
      ...link,
      previousProductId: link.productId,
      priceKurus: '10500',
    });
    await service.change(actor, {
      ...link,
      sku: 'monthly',
      productId: '406',
      priceKurus: original,
    });
    const premium = await service.checkout(member, {
      sku: 'monthly',
      agreements: { distanceSale: true, delivery: true, version: checkoutTermsVersion } as const,
      expectedPriceKurus: original,
    });
    expect(premium.url).toBe('https://www.shopier.com/406');
    await service.updatePlan(actor, plan!.public_id, { priceKurus: '10500' });
    await expect(
      service.checkout(member, {
        sku: 'monthly',
        agreements: { distanceSale: true, delivery: true, version: checkoutTermsVersion } as const,
        expectedPriceKurus: '10500',
      }),
    ).rejects.toThrow('SHOPIER_DISABLED');
    await service.change(actor, { action: 'unlink', sku: 'monthly', productId: '406' });
    expect(productCalls).toBe(0);
    await expect(service.change(actor, { action: 'mode', mode: 'automatic' })).rejects.toThrow(
      'SHOPIER_PRODUCTS_ACCESS',
    );
    expect(await service.offers(actor)).toMatchObject({ mode: 'manual', enabled: true });
    canReadProduct = true;
    expect(await service.change(actor, { action: 'mode', mode: 'automatic' })).toMatchObject({
      mode: 'automatic',
      enabled: false,
    });
    await service.change(actor, { action: 'enable', enabled: true });
    await service.checkout(profile.owner, { ...input, expectedPriceKurus: '10500' });
    const changed = await service.change(actor, { action: 'mode', mode: 'manual' });
    expect(changed.enabled).toBe(false);
    expect(changed.offers.find((p) => p.sku === 'rights-1')).toMatchObject({
      productId: '405',
      syncedAt: null,
    });
    await expect(service.change(actor, { action: 'enable', enabled: true })).rejects.toThrow(
      'SHOPIER_LINK_REQUIRED',
    );
  } finally {
    mock.mockRestore();
    await db.sql`update payment_provider_configs set enabled=false,environment='test',encrypted_credentials='' where provider='shopier'`;
    await db.sql`update shopier_products set product_id=null,synced_at=null,creating=false,price_kurus=quantity::bigint*10000 where sku in ('rights-1','monthly')`;
    await db.sql`update premium_plans set price_kurus=${original} where code='monthly'`;
  }
});
