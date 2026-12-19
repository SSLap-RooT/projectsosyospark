import { registerMember } from '../auth/test-register-member.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { FinancialLedgerService, FinanceService } from './finance.service.js';
import { directPurchaseFixture } from './test-direct-purchase.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p13${randomUUID().slice(0, 8)}`;
const OPEN_AT = '2000-01-01T00:00:00.000Z';
const EVENT_START = Date.now() + 86_400_000;
const CLOSE_AT = new Date(EVENT_START - 3_600_000).toISOString();
const PAYTR_KEY = `paytr-key-${RUN_ID}`;
const PAYTR_SALT = `paytr-salt-${RUN_ID}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };
type OrganizationFixture = { publicId: string; profilePublicId: string; profileId: string };

let userCounter = 0;
let eventCounter = 0;
let orgCounter = 0;

function nextUser(prefix: string) {
  userCounter += 1;
  const id = `${prefix}${RUN_ID}${userCounter}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
  return {
    email: `${id.toLowerCase()}@example.com`,
    password: 'ValidPass12',
    username: id.toLowerCase(),
    firstName: 'Phase',
    lastName: 'Thirteen',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function eventBody(overrides: Partial<Record<string, unknown>> = {}) {
  eventCounter += 1;
  return {
    title: `Finance Auction Event ${RUN_ID} ${eventCounter}`,
    description: `Finance Auction Event ${RUN_ID} ${eventCounter} description`,
    categorySlug: 'community',
    organizerType: 'user',
    scope: 'district',
    capacity: 100,
    startsAt: new Date(EVENT_START).toISOString(),
    endsAt: new Date(EVENT_START + 7_200_000).toISOString(),
    registrationDeadline: new Date(EVENT_START).toISOString(),
    venueName: `Finance Venue ${eventCounter}`,
    addressText: `Finance Address ${eventCounter}`,
    publicParticipantList: true,
    ...overrides,
  };
}

describe('API finance integration technical acceptance', () => {
  let created: CreatedApi;
  let finance: FinanceService;
  let ledger: FinancialLedgerService;
  let purchases: ReturnType<typeof directPurchaseFixture>;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '3000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '3000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '3000',
      FINANCE_ENCRYPTION_KEY: `phase-13-finance-integration-${RUN_ID}`,
    });
    created = await createApiApp(env);
    await created.app.init();
    finance = created.app.get(FinanceService);
    ledger = created.app.get(FinancialLedgerService);
    purchases = directPurchaseFixture(created.db);
    await purchases.setup();
    await seedTurkiyeLocations(created.db);
    const rows = await created.db.sql<
      { province_id: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez')
    `;
    const muratpasa = rows.find((row) => row.district_slug === 'muratpasa');
    expect(muratpasa).toBeDefined();
    antalyaProvinceId = muratpasa?.province_id ?? '';
    muratpasaDistrictId = muratpasa?.district_id ?? '';
  });

  afterAll(async () => {
    await purchases.restore();
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function makeSuperAdmin(userId: string) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${userId}, 'super_admin', null, null)
      on conflict do nothing
    `;
  }

  async function platformAccount(
    accountType: Parameters<FinancialLedgerService['ensurePlatformAccount']>[1],
  ) {
    return created.db.sql.begin((sql) => ledger.ensurePlatformAccount(sql, accountType));
  }

  async function accountLedgerNet(accountId: string) {
    const row = (
      await created.db.sql<{ net: string }[]>`
        select coalesce(sum(
          case when direction = 'credit' then amount_kurus else -amount_kurus end
        ), 0)::text as net
        from ledger_entries
        where account_id = ${accountId}
      `
    )[0];
    return BigInt(row?.net ?? '0');
  }

  async function countTransactions(operation: string, key: string) {
    const row = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where idempotency_operation = ${operation} and idempotency_key = ${key}
      `
    )[0];
    return Number(row?.count ?? 0);
  }

  async function entriesForTransaction(publicId: string) {
    return created.db.sql<
      { account_id: string; direction: 'debit' | 'credit'; amount_kurus: string }[]
    >`
      select le.account_id, le.direction, le.amount_kurus::text
      from ledger_entries le
      join ledger_transactions lt on lt.id = le.transaction_id
      where lt.public_id = ${publicId}
      order by le.created_at asc, le.id asc
    `;
  }

  async function activeBusiness(owner: SignedInUser): Promise<OrganizationFixture> {
    orgCounter += 1;
    const response = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: 'business',
        mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
        legalName: `Finance Org ${RUN_ID} ${orgCounter} Legal`,
        registrationNumber: `FIN-${RUN_ID}-${orgCounter}`,
        taxNumber: `77${orgCounter}88`,
        displayName: `Finance Org ${RUN_ID} ${orgCounter}`,
        description: 'Finance fixture organization',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(response.status).toBe(201);
    const publicId = response.body.organization.publicId as string;
    const profilePublicId = response.body.organization.profiles[0].publicId as string;
    await created.db.sql`update organizations set status = 'active' where public_id = ${publicId}`;
    await created.db.sql`
      update organization_profiles
      set status = 'active', verified = true, max_capacity = 100,
          address_text = 'Finance test venue', has_internet = true, facilities_updated_at = now()
      where public_id = ${profilePublicId}
    `;
    await created.db.sql`
      insert into organization_profile_amenities (organization_profile_id, amenity_id)
      select op.id, oa.id
      from organization_profiles op
      join organization_amenities oa on oa.slug = 'wifi'
      where op.public_id = ${profilePublicId}
      on conflict do nothing
    `;
    const profile = (
      await created.db.sql<{ id: string }[]>`
        select id from organization_profiles where public_id = ${profilePublicId} limit 1
      `
    )[0];
    expect(profile).toBeDefined();
    return { publicId, profilePublicId, profileId: profile?.id ?? '' };
  }

  async function publishedEvent(owner: SignedInUser, admin: SignedInUser) {
    const [group] = await created.db.sql<{ id: string; slug: string }[]>`
      insert into groups (slug, name, description, category_id, creator_user_id,
        province_id, district_id, scope, status)
      select ${`finance-group-${randomUUID()}`}, 'Finance organizer group',
        'Group for the finance acceptance fixture.', id, ${owner.userId},
        ${antalyaProvinceId}, ${muratpasaDistrictId}, 'district', 'active'
      from group_categories where active = true order by position, id limit 1
      returning id, slug
    `;
    if (!group) throw new Error('FINANCE_TEST_GROUP_CATEGORY_REQUIRED');
    await created.db.sql`
      insert into group_memberships (group_id, user_id, role, status)
      values (${group.id}, ${owner.userId}, 'owner', 'active')
    `;
    const response = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody({ organizerType: 'group', groupSlug: group.slug }));
    expect(response.status).toBe(201);
    const submit = await owner.agent
      .post(`/api/v1/events/${response.body.event.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submit.status).toBe(201);
    const approve = await admin.agent
      .post(`/api/v1/admin/events/${response.body.event.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approve.status).toBe(201);
    return approve.body.event as { publicId: string };
  }

  async function createPaymentAuction(admin: SignedInUser, owner: SignedInUser) {
    const org = await activeBusiness(owner);
    await purchases.credits(owner.userId, org.profilePublicId, 3);
    const event = await publishedEvent(await signedInAt('eventowner'), admin);
    const createdAuction = await admin.agent
      .post('/api/v1/admin/auctions')
      .set('Origin', ORIGIN)
      .send({
        eventPublicId: event.publicId,
        scope: 'district',
        minimumCapacity: 50,
        requiredParticipationCredits: 3,
        opensAt: OPEN_AT,
        closesAt: CLOSE_AT,
        paymentWindowHours: 24,
        requiredAmenitySlugs: ['wifi'],
      });
    expect(createdAuction.status).toBe(201);
    const auctionPublicId = createdAuction.body.auction.publicId as string;
    const [round] = await created.db.sql<
      { event_id: string; minimum_registration_count: number }[]
    >`
      select event_id, minimum_registration_count from event_auctions
      where public_id = ${auctionPublicId}
    `;
    if (!round) throw new Error('FINANCE_TEST_ROUND_REQUIRED');
    for (let i = 0; i < round.minimum_registration_count; i += 1) {
      const email = `finance-attendee-${randomUUID()}@example.test`;
      const [participant] = await created.db.sql<{ id: string }[]>`
        insert into users (email, normalized_email, status)
        values (${email}, ${email}, 'active') returning id
      `;
      if (!participant) throw new Error('FINANCE_TEST_PARTICIPANT_REQUIRED');
      await created.db.sql`
        insert into event_participations (event_id, user_id, status)
        values (${round.event_id}, ${participant.id}, 'confirmed')
      `;
    }
    const reviewed = await admin.agent
      .post(`/api/v1/admin/event-hosting/rounds/${auctionPublicId}/review`)
      .set('Origin', ORIGIN)
      .send({ decision: 'approve' });
    expect(reviewed.status).toBe(201);
    const opened = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/open`)
      .set('Origin', ORIGIN);
    expect(opened.status).toBe(201);
    const bid = await owner.agent
      .post(`/api/v1/auctions/${auctionPublicId}/bids`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        participantBenefit: 'Complimentary beverage for each participant.',
        facilityCommitments: ['Reserved seating and Wi-Fi'],
        idempotencyKey: randomUUID(),
      });
    expect(bid.status).toBe(201);
    const closed = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/close`)
      .set('Origin', ORIGIN);
    expect(closed.status).toBe(201);
    const selected = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: bid.body.bid.publicId, reason: 'finance acceptance' });
    expect(selected.status, JSON.stringify(selected.body)).toBe(201);
    expect(selected.body.auction.status).toBe('awarded');
    expect(selected.body.auction.paymentObligation).toBeNull();
    return { publicId: auctionPublicId, org, bidPublicId: bid.body.bid.publicId as string };
  }

  async function setPaytr(enabled: boolean, admin: SignedInUser) {
    const response = await admin.agent
      .patch('/api/v1/admin/finance/providers/paytr')
      .set('Origin', ORIGIN)
      .send({
        enabled,
        environment: 'test',
        credentials: {
          merchantId: `paytr-merchant-${RUN_ID}`,
          merchantKey: PAYTR_KEY,
          merchantSalt: PAYTR_SALT,
        },
      });
    expect(response.status).toBe(200);
    return response;
  }

  it('posts balanced double-entry ledger transactions and rejects invalid ledger writes atomically', async () => {
    const user = await signedInAt('ledger');
    const platformCash = await platformAccount('platform_cash_eft');
    const revenue = await platformAccount('platform_revenue');
    const key = `balanced-${RUN_ID}`;

    const posted = await ledger.post({
      transactionType: 'ledger_acceptance_balanced',
      correlationId: `ledger:${RUN_ID}`,
      idempotencyActorId: user.userId,
      idempotencyOperation: 'ledger.acceptance.balanced',
      idempotencyKey: key,
      descriptionCode: 'ledger_acceptance',
      createdByUserId: user.userId,
      entries: [
        { accountId: platformCash, direction: 'debit', amountKurus: '12345' },
        { accountId: revenue, direction: 'credit', amountKurus: '12345' },
      ],
    });
    expect(await entriesForTransaction(posted.publicId)).toHaveLength(2);

    await expect(
      ledger.post({
        transactionType: 'ledger_acceptance_unbalanced',
        correlationId: `ledger-unbalanced:${RUN_ID}`,
        idempotencyActorId: user.userId,
        idempotencyOperation: 'ledger.acceptance.unbalanced',
        idempotencyKey: `unbalanced-${RUN_ID}`,
        descriptionCode: 'ledger_unbalanced',
        createdByUserId: user.userId,
        entries: [
          { accountId: platformCash, direction: 'debit', amountKurus: '1000' },
          { accountId: revenue, direction: 'credit', amountKurus: '999' },
        ],
      }),
    ).rejects.toThrow();
    expect(await countTransactions('ledger.acceptance.unbalanced', `unbalanced-${RUN_ID}`)).toBe(0);

    for (const amountKurus of ['0', '-1']) {
      const invalidKey = `invalid-amount-${amountKurus}-${RUN_ID}`;
      await expect(
        ledger.post({
          transactionType: 'ledger_acceptance_invalid_amount',
          correlationId: `ledger-invalid:${invalidKey}`,
          idempotencyActorId: user.userId,
          idempotencyOperation: 'ledger.acceptance.invalid_amount',
          idempotencyKey: invalidKey,
          descriptionCode: 'ledger_invalid_amount',
          createdByUserId: user.userId,
          entries: [
            { accountId: platformCash, direction: 'debit', amountKurus },
            { accountId: revenue, direction: 'credit', amountKurus },
          ],
        }),
      ).rejects.toThrow();
      expect(await countTransactions('ledger.acceptance.invalid_amount', invalidKey)).toBe(0);
    }
  });

  it('enforces ledger idempotency and reversal immutability without a wallet projection', async () => {
    const user = await signedInAt('reverse');
    const platformCash = await platformAccount('platform_cash_eft');
    const revenue = await platformAccount('platform_revenue');
    const before = await accountLedgerNet(revenue);
    const key = `idem-${RUN_ID}`;
    const payload = {
      transactionType: 'ledger_acceptance_idempotent',
      correlationId: `ledger-idem:${RUN_ID}`,
      idempotencyActorId: user.userId,
      idempotencyOperation: 'ledger.acceptance.idempotent',
      idempotencyKey: key,
      descriptionCode: 'ledger_idempotent',
      createdByUserId: user.userId,
      entries: [
        { accountId: platformCash, direction: 'debit' as const, amountKurus: '5000' },
        { accountId: revenue, direction: 'credit' as const, amountKurus: '5000' },
      ],
    };
    const first = await ledger.post(payload);
    const repeat = await ledger.post(payload);
    expect(repeat.publicId).toBe(first.publicId);
    expect(await countTransactions('ledger.acceptance.idempotent', key)).toBe(1);
    await expect(
      ledger.post({
        ...payload,
        entries: [
          { accountId: platformCash, direction: 'debit', amountKurus: '5001' },
          { accountId: revenue, direction: 'credit', amountKurus: '5001' },
        ],
      }),
    ).rejects.toThrow();
    expect(await countTransactions('ledger.acceptance.idempotent', key)).toBe(1);

    const beforeReverseEntries = await entriesForTransaction(first.publicId);
    const reversed = await ledger.reverse(first.publicId, {
      actorUserId: user.userId,
      idempotencyKey: `reverse-${RUN_ID}`,
      reasonCode: 'acceptance_reversal',
    });
    expect(reversed.publicId).not.toBe(first.publicId);
    expect(await entriesForTransaction(first.publicId)).toEqual(beforeReverseEntries);
    await expect(
      ledger.reverse(first.publicId, {
        actorUserId: user.userId,
        idempotencyKey: `reverse-again-${RUN_ID}`,
        reasonCode: 'acceptance_reversal_again',
      }),
    ).rejects.toThrow();
    expect(await accountLedgerNet(revenue)).toBe(before);
    expect(
      await created.db.sql`select * from wallet_balance_snapshots where account_id = ${revenue}`,
    ).toHaveLength(0);
  });

  it('isolates business credits and settles concurrent payments without a personal wallet', async () => {
    const first = await signedInAt('rightsa');
    const second = await signedInAt('rightsb');
    const org = await activeBusiness(first);
    const other = await activeBusiness(second);
    const payment = await purchases.prepare(first.userId, {
      purpose: 'participation_purchase',
      organizationProfilePublicId: org.profilePublicId,
      quantity: 3,
      idempotencyKey: randomUUID(),
    });
    const settled = await Promise.all(Array.from({ length: 8 }, () => payment.settle()));
    expect(settled.filter((x) => x === 'succeeded')).toHaveLength(1);
    expect(settled.filter((x) => x === 'duplicate')).toHaveLength(7);
    expect(
      (await purchases.service.account(first.userId, org.profilePublicId)).account,
    ).toMatchObject({ availableCredits: 3, reservedCredits: 0 });
    expect(
      (await purchases.service.account(second.userId, other.profilePublicId)).account
        .availableCredits,
    ).toBe(0);
    await expect(
      purchases.service.account(second.userId, org.profilePublicId),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      created.db.sql.begin((sql) => ledger.ensureUserWalletAccount(sql, first.userId)),
    ).rejects.toThrow('TL_WALLET_RETIRED');
    await expect(
      created.db.sql.begin((sql) => ledger.ensureBusinessWalletAccount(sql, org.profileId)),
    ).rejects.toThrow('TL_WALLET_RETIRED');
    expect(
      await created.db
        .sql`select id from ledger_accounts where owner_id in (${first.userId}, ${second.userId}, ${org.profileId})`,
    ).toHaveLength(0);
  });

  it('rejects wallet EFT approval without changing history or creating spendable balance', async () => {
    const admin = await signedInAt('eftadmin');
    const user = await signedInAt('eftuser');
    await makeSuperAdmin(admin.userId);
    expect(
      (
        await user.agent
          .post('/api/v1/wallet/bank-transfer-requests')
          .set('Origin', ORIGIN)
          .send({ amountKurus: '2100' })
      ).status,
    ).toBe(404);
    const [historical] = await created.db.sql<{ public_id: string }[]>`
      insert into bank_transfer_requests(user_id, amount_kurus, reference_code)
      values (${user.userId}, 2100, ${`SSP-${RUN_ID}`}) returning public_id`;
    const id = historical!.public_id;
    expect(
      (
        await user.agent
          .post(`/api/v1/admin/finance/eft-requests/${id}/approve`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(403);
    const approvals = await Promise.all(
      Array.from({ length: 4 }, () =>
        admin.agent.post(`/api/v1/admin/finance/eft-requests/${id}/approve`).set('Origin', ORIGIN),
      ),
    );
    expect(approvals.every((r) => r.status === 410 && r.body.code === 'TL_WALLET_RETIRED')).toBe(
      true,
    );
    const [unchanged] = await created.db
      .sql`select status, ledger_transaction_id from bank_transfer_requests where public_id = ${id}`;
    expect(unchanged).toMatchObject({ status: 'pending', ledger_transaction_id: null });
    expect((await admin.agent.get('/api/v1/admin/finance/eft-requests')).status).toBe(200);
    expect(
      (
        await user.agent
          .post(`/api/v1/admin/finance/eft-requests/${id}/reject`)
          .set('Origin', ORIGIN)
          .send({ reason: 'not allowed' })
      ).status,
    ).toBe(403);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/finance/eft-requests/${id}/reject`)
          .set('Origin', ORIGIN)
          .send({ reason: 'Legacy wallet retired' })
      ).status,
    ).toBe(201);
    expect(
      await created.db.sql`select id from ledger_accounts where owner_id = ${user.userId}`,
    ).toHaveLength(0);
    expect(
      await created.db.sql`select id from ledger_transactions where correlation_id = ${id}`,
    ).toHaveLength(0);
  });

  it('keeps provider credentials masked, encrypted and disabled providers inert', async () => {
    const admin = await signedInAt('provideradmin');
    const user = await signedInAt('provideruser');
    await makeSuperAdmin(admin.userId);

    const disabled = await setPaytr(false, admin);
    const bodyString = JSON.stringify(disabled.body);
    expect(bodyString).not.toContain(PAYTR_KEY);
    expect(bodyString).not.toContain(PAYTR_SALT);
    expect(
      disabled.body.providers.find((item: { provider: string }) => item.provider === 'paytr'),
    ).toEqual(expect.objectContaining({ credentialsMasked: true, enabled: false }));

    const dbConfig = (
      await created.db.sql<{ encrypted_credentials: string }[]>`
        select encrypted_credentials from payment_provider_configs where provider = 'paytr'
      `
    )[0];
    expect(dbConfig?.encrypted_credentials).toBeTruthy();
    expect(dbConfig?.encrypted_credentials).not.toContain(PAYTR_KEY);
    expect(dbConfig?.encrypted_credentials).not.toContain(PAYTR_SALT);

    const paymentIntent = await user.agent
      .post('/api/v1/wallet/payment-intents')
      .set('Origin', ORIGIN)
      .send({
        provider: 'paytr',
        purpose: 'wallet_topup',
        amountKurus: '1100',
        idempotencyKey: `disabled-${RUN_ID}`,
      });
    expect(paymentIntent.status).toBe(404);
    await created.db
      .sql`update payment_provider_configs set enabled = false where provider = 'iyzico'`;
    try {
      const [plan] = await created.db
        .sql`select public_id from premium_plans where active = true limit 1`;
      await expect(
        purchases.prepare(user.userId, {
          purpose: 'premium_purchase',
          planPublicId: plan!.public_id,
          idempotencyKey: randomUUID(),
        }),
      ).rejects.toMatchObject({ status: 400, response: { code: 'PAYMENT_PROVIDER_DISABLED' } });
    } finally {
      await created.db
        .sql`update payment_provider_configs set enabled = true where provider = 'iyzico'`;
    }
  });

  it('accepts verified direct iyzico settlement once and rejects mismatched references and prices', async () => {
    const owner = await signedInAt('verified');
    const org = await activeBusiness(owner);
    const payment = await purchases.prepare(owner.userId, {
      purpose: 'participation_purchase',
      organizationProfilePublicId: org.profilePublicId,
      quantity: 3,
      idempotencyKey: randomUUID(),
    });
    for (const mismatch of [
      { amountKurus: '1' },
      { currency: 'USD' as 'TRY' },
      { conversationId: randomUUID() },
      { basketId: 'wallet-topup:invalid' },
    ]) {
      await expect(
        created.db.sql.begin((sql) =>
          purchases.service.settle(sql, { ...payment.verified, ...mismatch }),
        ),
      ).rejects.toThrow();
    }
    expect(
      (await purchases.service.account(owner.userId, org.profilePublicId)).account.availableCredits,
    ).toBe(0);
    expect(await payment.settle()).toBe('succeeded');
    expect(await payment.settle()).toBe('duplicate');
    expect(
      (await purchases.service.account(owner.userId, org.profilePublicId)).account.availableCredits,
    ).toBe(3);
    const failed = await purchases.prepare(owner.userId, {
      purpose: 'participation_purchase',
      organizationProfilePublicId: org.profilePublicId,
      quantity: 1,
      idempotencyKey: randomUUID(),
    });
    expect(
      await created.db.sql.begin((sql) =>
        purchases.service.settle(sql, { ...failed.verified, status: 'failed' }),
      ),
    ).toBe('failed');
    expect(
      (await purchases.service.account(owner.userId, org.profilePublicId)).account.availableCredits,
    ).toBe(3);
    expect(await countTransactions('payment.iyzico.purchase', payment.verified.paymentId!)).toBe(1);
  });

  it('keeps Shopier webhook verification disabled without synthetic signature logic', async () => {
    const admin = await signedInAt('shopieradmin');
    const user = await signedInAt('shopieruser');
    await makeSuperAdmin(admin.userId);
    const enabled = await admin.agent
      .patch('/api/v1/admin/finance/providers/shopier')
      .set('Origin', ORIGIN)
      .send({
        enabled: true,
        environment: 'test',
        credentials: { webhookSecret: `shopier-secret-${RUN_ID}` },
      });
    expect(enabled.status).toBe(400);
    expect(enabled.body.code).toBe('SHOPIER_SETTINGS_REQUIRED');
    const callback = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/shopier')
      .send({
        order_id: `synthetic-${RUN_ID}`,
        status: 'paid',
        amount: '1000',
        signature: 'invented',
      });
    expect(callback.status).toBeGreaterThanOrEqual(400);
    expect(
      await created.db.sql`select id from ledger_accounts where owner_id = ${user.userId}`,
    ).toHaveLength(0);
  });

  it('consumes auction rights once without business-wallet or manual EFT obligations', async () => {
    const admin = await signedInAt('creditadmin');
    await makeSuperAdmin(admin.userId);
    const owner = await signedInAt('creditowner');
    const auction = await createPaymentAuction(admin, owner);
    const again = await admin.agent
      .post(`/api/v1/admin/auctions/${auction.publicId}/select-winner`)
      .set('Origin', ORIGIN)
      .send({ bidPublicId: auction.bidPublicId, reason: 'Idempotent selection' });
    expect(again.status).toBe(201);
    expect(again.body.auction.status).toBe('awarded');
    expect(again.body.auction.paymentObligation).toBeNull();
    expect(
      (await purchases.service.account(owner.userId, auction.org.profilePublicId)).account,
    ).toMatchObject({ availableCredits: 0, reservedCredits: 0 });
    expect(
      await created.db
        .sql`select id from participation_movements where organization_profile_id = ${auction.org.profileId} and type = 'CONSUME'`,
    ).toHaveLength(1);
    await ledger.payAuctionFromBusinessBalance(auction.publicId, owner.userId);
    await ledger.confirmAuctionManualEft(auction.publicId, admin.userId);
    expect(
      await created.db
        .sql`select id from ledger_transactions where correlation_id = ${auction.publicId}`,
    ).toHaveLength(0);
    expect(
      await created.db
        .sql`select id from auction_payment_obligations where auction_id = (select id from event_auctions where public_id = ${auction.publicId})`,
    ).toHaveLength(0);
  });

  it('sets no-store for business rights and purchase results and exposes no personal wallet or transfers', async () => {
    const admin = await signedInAt('securityadmin');
    const user = await signedInAt('securityuser');
    await makeSuperAdmin(admin.userId);
    const org = await activeBusiness(user);
    const payment = await purchases.credits(user.userId, org.profilePublicId, 1);
    const rights = await user.agent.get(
      `/api/v1/organizations/${org.profilePublicId}/participation-rights`,
    );
    expect(rights.status).toBe(200);
    expect(rights.headers['cache-control']).toContain('no-store');
    expect(rights.body.account).toMatchObject({ availableCredits: 1, reservedCredits: 0 });
    const result = await user.agent.get(`/api/v1/purchases/${payment.purchase.publicId}`);
    expect(result.status).toBe(200);
    expect(result.headers['cache-control']).toContain('no-store');
    expect((await admin.agent.get(`/api/v1/purchases/${payment.purchase.publicId}`)).status).toBe(
      404,
    );
    expect(
      (await admin.agent.get(`/api/v1/organizations/${org.profilePublicId}/participation-rights`))
        .status,
    ).toBe(403);
    const providers = await admin.agent.get('/api/v1/admin/finance/providers');
    expect(providers.status).toBe(200);
    expect(providers.headers['cache-control']).toContain('no-store');
    const serialized = JSON.stringify([rights.body, result.body]);
    for (const hidden of ['accountId', 'accountPublicId', 'password', PAYTR_KEY, PAYTR_SALT])
      expect(serialized).not.toContain(hidden);
    for (const path of ['/wallet', '/wallet/transactions', `/organizations/${org.publicId}/wallet`])
      expect((await user.agent.get('/api/v1' + path)).status).toBe(404);
    for (const action of ['transfer', 'cash-out', 'payment-intents'])
      expect(
        (
          await user.agent
            .post('/api/v1/wallet/' + action)
            .set('Origin', ORIGIN)
            .send({ amountKurus: '100' })
        ).status,
      ).toBe(404);
    await expect(finance.wallet(user.userId)).rejects.toThrow('TL_WALLET_RETIRED');
  });
});
