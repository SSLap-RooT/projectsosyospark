import { registerMember } from '../auth/test-register-member.js';
import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { FinancialLedgerService, FinanceService } from './finance.service.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p13${randomUUID().slice(0, 8)}`;
const OPEN_AT = '2000-01-01T00:00:00.000Z';
const CLOSE_AT = '2099-01-01T00:00:00.000Z';
const PAYTR_KEY = `paytr-key-${RUN_ID}`;
const PAYTR_SALT = `paytr-salt-${RUN_ID}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };
type OrganizationFixture = { publicId: string; profilePublicId: string; profileId: string };
type AuctionFixture = {
  publicId: string;
  bidPublicId: string;
  obligationPublicId: string;
  obligationId: string;
};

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
    startsAt: '2099-05-01T10:00:00.000Z',
    endsAt: '2099-05-01T12:00:00.000Z',
    registrationDeadline: '2099-05-01T09:00:00.000Z',
    venueName: `Finance Venue ${eventCounter}`,
    addressText: `Finance Address ${eventCounter}`,
    publicParticipantList: true,
    ...overrides,
  };
}

function paytrHash(reference: string, status: string, amountKurus: string) {
  return createHmac('sha256', PAYTR_KEY)
    .update(`${reference}${PAYTR_SALT}${status}${amountKurus}`)
    .digest('base64');
}

describe('API finance integration technical acceptance', () => {
  let created: CreatedApi;
  let finance: FinanceService;
  let ledger: FinancialLedgerService;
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

  async function userWalletAccount(userId: string) {
    return created.db.sql.begin((sql) => ledger.ensureUserWalletAccount(sql, userId));
  }

  async function businessWalletAccount(profileId: string) {
    return created.db.sql.begin((sql) => ledger.ensureBusinessWalletAccount(sql, profileId));
  }

  async function accountBalance(accountId: string) {
    const row = (
      await created.db.sql<{ balance_kurus: string }[]>`
        select coalesce(balance_kurus, 0)::text as balance_kurus
        from wallet_balance_snapshots
        where account_id = ${accountId}
        limit 1
      `
    )[0];
    return BigInt(row?.balance_kurus ?? '0');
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

  async function topUpUserWallet(userId: string, amountKurus: string, key: string = randomUUID()) {
    const platformCash = await platformAccount('platform_cash_eft');
    const wallet = await userWalletAccount(userId);
    return ledger.post({
      transactionType: 'test_user_wallet_topup',
      correlationId: `fixture:${key}`,
      idempotencyActorId: userId,
      idempotencyOperation: 'test.user_wallet_topup',
      idempotencyKey: key,
      descriptionCode: 'test_wallet_topup',
      createdByUserId: userId,
      entries: [
        { accountId: platformCash, direction: 'debit', amountKurus },
        { accountId: wallet, direction: 'credit', amountKurus },
      ],
    });
  }

  async function debitUserWallet(userId: string, amountKurus: string, key: string = randomUUID()) {
    const wallet = await userWalletAccount(userId);
    const revenue = await platformAccount('platform_revenue');
    return ledger.post({
      transactionType: 'test_user_wallet_debit',
      correlationId: `fixture:${key}`,
      idempotencyActorId: userId,
      idempotencyOperation: 'test.user_wallet_debit',
      idempotencyKey: key,
      descriptionCode: 'test_wallet_debit',
      createdByUserId: userId,
      entries: [
        { accountId: wallet, direction: 'debit', amountKurus },
        { accountId: revenue, direction: 'credit', amountKurus },
      ],
    });
  }

  async function creditBusinessWallet(
    profileId: string,
    amountKurus: string,
    key: string = randomUUID(),
  ) {
    const platformCash = await platformAccount('platform_cash_eft');
    const wallet = await businessWalletAccount(profileId);
    return ledger.post({
      transactionType: 'test_business_wallet_topup',
      correlationId: `fixture:${key}`,
      idempotencyActorId: profileId,
      idempotencyOperation: 'test.business_wallet_topup',
      idempotencyKey: key,
      descriptionCode: 'test_business_topup',
      createdByUserId: null,
      entries: [
        { accountId: platformCash, direction: 'debit', amountKurus },
        { accountId: wallet, direction: 'credit', amountKurus },
      ],
    });
  }

  async function activeBusiness(owner: SignedInUser): Promise<OrganizationFixture> {
    orgCounter += 1;
    const response = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: 'business',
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
      set status = 'active', verified = true, max_capacity = 100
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
    const response = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody());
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

  async function createPaymentAuction(
    admin: SignedInUser,
    owner: SignedInUser,
    amountKurus = '10000',
  ): Promise<AuctionFixture & { org: OrganizationFixture }> {
    const org = await activeBusiness(owner);
    const event = await publishedEvent(await signedInAt('eventowner'), admin);
    const createdAuction = await admin.agent
      .post('/api/v1/admin/auctions')
      .set('Origin', ORIGIN)
      .send({
        eventPublicId: event.publicId,
        scope: 'district',
        minimumCapacity: 50,
        opensAt: OPEN_AT,
        closesAt: CLOSE_AT,
        paymentWindowHours: 24,
        requiredAmenitySlugs: ['wifi'],
      });
    expect(createdAuction.status).toBe(201);
    const auctionPublicId = createdAuction.body.auction.publicId as string;
    const opened = await admin.agent
      .post(`/api/v1/admin/auctions/${auctionPublicId}/open`)
      .set('Origin', ORIGIN);
    expect(opened.status).toBe(201);
    const bid = await owner.agent
      .post(`/api/v1/auctions/${auctionPublicId}/bids`)
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        amountKurus,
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
    const obligation = (
      await created.db.sql<{ id: string }[]>`
        select id from auction_payment_obligations
        where public_id = ${selected.body.auction.paymentObligation.publicId}
        limit 1
      `
    )[0];
    expect(obligation).toBeDefined();
    return {
      publicId: auctionPublicId,
      bidPublicId: bid.body.bid.publicId as string,
      obligationPublicId: selected.body.auction.paymentObligation.publicId as string,
      obligationId: obligation?.id ?? '',
      org,
    };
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
    const wallet = await userWalletAccount(user.userId);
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
        { accountId: wallet, direction: 'credit', amountKurus: '12345' },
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
          { accountId: wallet, direction: 'credit', amountKurus: '999' },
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
            { accountId: wallet, direction: 'credit', amountKurus },
          ],
        }),
      ).rejects.toThrow();
      expect(await countTransactions('ledger.acceptance.invalid_amount', invalidKey)).toBe(0);
    }
  });

  it('enforces ledger idempotency, reversal immutability and projection parity', async () => {
    const user = await signedInAt('reverse');
    const platformCash = await platformAccount('platform_cash_eft');
    const wallet = await userWalletAccount(user.userId);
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
        { accountId: wallet, direction: 'credit' as const, amountKurus: '5000' },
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
          { accountId: wallet, direction: 'credit', amountKurus: '5001' },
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
    expect(await accountBalance(wallet)).toBe(await accountLedgerNet(wallet));
  });

  it('keeps user wallets isolated and prevents real concurrent double-spend', async () => {
    const first = await signedInAt('walleta');
    const second = await signedInAt('walletb');
    const [firstA, firstB, secondWallet] = await Promise.all([
      userWalletAccount(first.userId),
      userWalletAccount(first.userId),
      userWalletAccount(second.userId),
    ]);
    expect(firstA).toBe(firstB);
    expect(firstA).not.toBe(secondWallet);

    await topUpUserWallet(first.userId, '5000', `concurrency-topup-${RUN_ID}`);
    await expect(debitUserWallet(first.userId, '6000', `insufficient-${RUN_ID}`)).rejects.toThrow();
    expect(await countTransactions('test.user_wallet_debit', `insufficient-${RUN_ID}`)).toBe(0);
    expect(await accountBalance(firstA)).toBe(5000n);

    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, (_, index) =>
        debitUserWallet(first.userId, '1000', `concurrent-debit-${RUN_ID}-${index}`),
      ),
    );
    const succeeded = attempts.filter((attempt) => attempt.status === 'fulfilled');
    const failed = attempts.filter((attempt) => attempt.status === 'rejected');
    expect(succeeded).toHaveLength(5);
    expect(failed).toHaveLength(5);
    expect(await accountBalance(firstA)).toBe(0n);
    expect(await accountBalance(firstA)).toBe(await accountLedgerNet(firstA));
    expect(await accountBalance(secondWallet)).toBe(0n);

    await expect(
      debitUserWallet(first.userId, '1', `post-empty-debit-${RUN_ID}`),
    ).rejects.toThrow();
    expect(await accountBalance(firstA)).toBeGreaterThanOrEqual(0n);
    expect(await countTransactions('test.user_wallet_debit', `post-empty-debit-${RUN_ID}`)).toBe(0);
  });

  it('rejects new wallet EFT top-ups while preserving historical review flows', async () => {
    const admin = await signedInAt('eftadmin');
    const user = await signedInAt('eftuser');
    await makeSuperAdmin(admin.userId);
    const wallet = await userWalletAccount(user.userId);

    const createdRequest = await user.agent
      .post('/api/v1/wallet/bank-transfer-requests')
      .set('Origin', ORIGIN)
      .send({ amountKurus: '2100' });
    expect(createdRequest.status).toBe(400);
    expect(createdRequest.body.code).toBe('WALLET_BANK_TRANSFER_DISABLED');
    expect(createdRequest.headers['cache-control']).toContain('no-store');
    const historical = (
      await created.db.sql<{ public_id: string }[]>`
        insert into bank_transfer_requests (user_id, amount_kurus, reference_code)
        values (${user.userId}, 2100, ${`SSP-HISTORICAL-${RUN_ID}`})
        returning public_id
      `
    )[0];
    expect(historical).toBeTruthy();
    const publicId = historical!.public_id;

    const unauthorized = await user.agent
      .post(`/api/v1/admin/finance/eft-requests/${publicId}/approve`)
      .set('Origin', ORIGIN);
    expect(unauthorized.status).toBe(403);

    const approvals = await Promise.all(
      Array.from({ length: 10 }, () =>
        admin.agent
          .post(`/api/v1/admin/finance/eft-requests/${publicId}/approve`)
          .set('Origin', ORIGIN),
      ),
    );
    expect(approvals.filter((response) => response.status === 201)).toHaveLength(10);
    const approved = (
      await created.db.sql<{ ledger_transaction_id: string | null; status: string }[]>`
        select ledger_transaction_id, status
        from bank_transfer_requests
        where public_id = ${publicId}
        limit 1
      `
    )[0];
    expect(approved?.status).toBe('approved');
    expect(approved?.ledger_transaction_id).toBeTruthy();
    const eftLedgerCount = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where transaction_type = 'eft_wallet_topup' and correlation_id = ${publicId}
      `
    )[0];
    expect(Number(eftLedgerCount?.count ?? 0)).toBe(1);
    expect(await accountBalance(wallet)).toBe(2100n);

    const rejectApproved = await admin.agent
      .post(`/api/v1/admin/finance/eft-requests/${publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'too late' });
    expect(rejectApproved.status).toBe(400);
    expect(await accountBalance(wallet)).toBe(2100n);

    const rejectedRequest = (
      await created.db.sql<{ public_id: string }[]>`
        insert into bank_transfer_requests (user_id, amount_kurus, reference_code)
        values (${user.userId}, 3100, ${`SSP-REJECT-${RUN_ID}`})
        returning public_id
      `
    )[0];
    expect(rejectedRequest).toBeTruthy();
    const rejectUnauthorized = await user.agent
      .post(`/api/v1/admin/finance/eft-requests/${rejectedRequest!.public_id}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'not allowed' });
    expect(rejectUnauthorized.status).toBe(403);
    const rejected = await admin.agent
      .post(`/api/v1/admin/finance/eft-requests/${rejectedRequest!.public_id}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'acceptance reject' });
    expect(rejected.status).toBe(201);
    const rejectedLedgerCount = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where transaction_type = 'eft_wallet_topup'
          and correlation_id = ${rejectedRequest!.public_id}
      `
    )[0];
    expect(Number(rejectedLedgerCount?.count ?? 0)).toBe(0);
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
    expect(paymentIntent.status).toBe(400);
  });

  it('accepts verified PayTR success once and rejects invalid, duplicate or mismatched callbacks', async () => {
    const admin = await signedInAt('paytradmin');
    const user = await signedInAt('paytruser');
    await makeSuperAdmin(admin.userId);
    await setPaytr(true, admin);
    const wallet = await userWalletAccount(user.userId);

    const invalidIntent = await user.agent
      .post('/api/v1/wallet/payment-intents')
      .set('Origin', ORIGIN)
      .send({
        provider: 'paytr',
        purpose: 'wallet_topup',
        amountKurus: '1200',
        idempotencyKey: `invalid-callback-${RUN_ID}`,
      });
    expect(invalidIntent.status).toBe(201);
    const invalidCallback = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/paytr')
      .send({
        merchant_oid: invalidIntent.body.paymentIntent.providerReference,
        status: 'success',
        total_amount: '1200',
        hash: 'bad-hash',
      });
    expect(invalidCallback.status).toBeGreaterThanOrEqual(400);
    expect(await accountBalance(wallet)).toBe(0n);

    const successIntent = await user.agent
      .post('/api/v1/wallet/payment-intents')
      .set('Origin', ORIGIN)
      .send({
        provider: 'paytr',
        purpose: 'wallet_topup',
        amountKurus: '1400',
        idempotencyKey: `success-callback-${RUN_ID}`,
      });
    expect(successIntent.status).toBe(201);
    const reference = successIntent.body.paymentIntent.providerReference as string;
    const successBody = {
      merchant_oid: reference,
      status: 'success',
      total_amount: '1400',
      currency: 'TL',
      hash: paytrHash(reference, 'success', '1400'),
    };
    const firstSuccess = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/paytr')
      .send(successBody);
    expect(firstSuccess.status).toBe(200);
    const duplicateSuccess = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/paytr')
      .send(successBody);
    expect(duplicateSuccess.status).toBe(200);
    expect(await accountBalance(wallet)).toBe(1400n);
    const successLedgerCount = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where transaction_type = 'provider_wallet_topup' and correlation_id = ${reference}
      `
    )[0];
    expect(Number(successLedgerCount?.count ?? 0)).toBe(1);

    const mismatchIntent = await user.agent
      .post('/api/v1/wallet/payment-intents')
      .set('Origin', ORIGIN)
      .send({
        provider: 'paytr',
        purpose: 'wallet_topup',
        amountKurus: '1500',
        idempotencyKey: `mismatch-callback-${RUN_ID}`,
      });
    expect(mismatchIntent.status).toBe(201);
    const mismatchReference = mismatchIntent.body.paymentIntent.providerReference as string;
    const amountMismatch = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/paytr')
      .send({
        merchant_oid: mismatchReference,
        status: 'success',
        total_amount: '1600',
        currency: 'TL',
        hash: paytrHash(mismatchReference, 'success', '1600'),
      });
    expect(amountMismatch.status).toBeGreaterThanOrEqual(400);
    const referenceMismatch = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/paytr')
      .send({
        merchant_oid: `missing-${RUN_ID}`,
        status: 'success',
        total_amount: '1500',
        currency: 'TL',
        hash: paytrHash(`missing-${RUN_ID}`, 'success', '1500'),
      });
    expect(referenceMismatch.status).toBeGreaterThanOrEqual(400);
    const currencyMismatch = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/paytr')
      .send({
        merchant_oid: mismatchReference,
        status: 'success',
        total_amount: '1500',
        currency: 'USD',
        hash: paytrHash(mismatchReference, 'success', '1500'),
      });
    expect(currencyMismatch.status).toBeGreaterThanOrEqual(400);
    expect(await accountBalance(wallet)).toBe(1400n);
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
    expect(enabled.status).toBe(200);
    const wallet = await userWalletAccount(user.userId);
    const callback = await request(created.app.getHttpServer())
      .post('/api/v1/payments/webhooks/shopier')
      .send({
        order_id: `synthetic-${RUN_ID}`,
        status: 'paid',
        amount: '1000',
        signature: 'invented',
      });
    expect(callback.status).toBeGreaterThanOrEqual(400);
    expect(await accountBalance(wallet)).toBe(0n);
  });

  it('settles auction payments through business wallet and manual EFT without duplicate ledger movement', async () => {
    const admin = await signedInAt('auctionpayadmin');
    await makeSuperAdmin(admin.userId);
    const businessOwner = await signedInAt('auctionpaybiz');
    const businessAuction = await createPaymentAuction(admin, businessOwner, '9000');
    await creditBusinessWallet(
      businessAuction.org.profileId,
      '9000',
      `business-wallet-credit-${RUN_ID}`,
    );
    await ledger.payAuctionFromBusinessBalance(businessAuction.publicId, businessOwner.userId);
    await ledger.payAuctionFromBusinessBalance(businessAuction.publicId, businessOwner.userId);
    const businessPaymentCount = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where transaction_type = 'auction_business_wallet_payment'
          and correlation_id = ${businessAuction.publicId}
      `
    )[0];
    expect(Number(businessPaymentCount?.count ?? 0)).toBe(1);
    const awarded = (
      await created.db.sql<{ status: string }[]>`
        select status from event_auctions where public_id = ${businessAuction.publicId}
      `
    )[0];
    expect(awarded?.status).toBe('awarded');

    const insufficientOwner = await signedInAt('auctioninsuff');
    const insufficientAuction = await createPaymentAuction(admin, insufficientOwner, '9100');
    await expect(
      ledger.payAuctionFromBusinessBalance(insufficientAuction.publicId, insufficientOwner.userId),
    ).rejects.toThrow();
    const failedAuction = (
      await created.db.sql<{ status: string }[]>`
        select status from event_auctions where public_id = ${insufficientAuction.publicId}
      `
    )[0];
    expect(failedAuction?.status).toBe('payment_pending');

    const manualOwner = await signedInAt('auctionmanual');
    const manualAuction = await createPaymentAuction(admin, manualOwner, '9200');
    const confirmed = await admin.agent
      .post(`/api/v1/admin/auctions/${manualAuction.publicId}/payment/confirm-manual`)
      .set('Origin', ORIGIN);
    expect(confirmed.status).toBe(201);
    const confirmedAgain = await admin.agent
      .post(`/api/v1/admin/auctions/${manualAuction.publicId}/payment/confirm-manual`)
      .set('Origin', ORIGIN);
    expect(confirmedAgain.status).toBe(201);
    const manualPaymentCount = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where transaction_type = 'auction_eft_payment'
          and correlation_id = ${manualAuction.publicId}
      `
    )[0];
    expect(Number(manualPaymentCount?.count ?? 0)).toBe(1);

    const defaultOwner = await signedInAt('auctiondefault');
    const defaultAuction = await createPaymentAuction(admin, defaultOwner, '9300');
    const defaulted = await admin.agent
      .post(`/api/v1/admin/auctions/${defaultAuction.publicId}/payment/mark-default`)
      .set('Origin', ORIGIN);
    expect(defaulted.status).toBe(201);
    const defaultLedgerCount = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where correlation_id = ${defaultAuction.publicId}
      `
    )[0];
    expect(Number(defaultLedgerCount?.count ?? 0)).toBe(0);
  });

  it('sets no-store finance responses, hides internal IDs and exposes no transfer or cash-out route', async () => {
    const admin = await signedInAt('securityadmin');
    const user = await signedInAt('securityuser');
    await makeSuperAdmin(admin.userId);
    await topUpUserWallet(user.userId, '1000', `security-topup-${RUN_ID}`);

    const wallet = await user.agent.get('/api/v1/wallet');
    expect(wallet.status).toBe(200);
    expect(wallet.headers['cache-control']).toContain('no-store');
    const transactions = await user.agent.get('/api/v1/wallet/transactions');
    expect(transactions.status).toBe(200);
    expect(transactions.headers['cache-control']).toContain('no-store');
    const providers = await admin.agent.get('/api/v1/admin/finance/providers');
    expect(providers.status).toBe(200);
    expect(providers.headers['cache-control']).toContain('no-store');

    const serializedWallet = JSON.stringify(wallet.body);
    const serializedTransactions = JSON.stringify(transactions.body);
    expect(serializedWallet).not.toContain('accountId');
    expect(serializedWallet).not.toContain('accountPublicId');
    expect(serializedTransactions).not.toContain('accountId');
    expect(serializedTransactions).not.toContain('accountPublicId');
    expect(serializedTransactions).not.toContain(PAYTR_KEY);
    expect(serializedTransactions).not.toContain(PAYTR_SALT);

    const transfer = await user.agent
      .post('/api/v1/wallet/transfer')
      .set('Origin', ORIGIN)
      .send({ amountKurus: '100', toUserId: admin.userId });
    const cashOut = await user.agent
      .post('/api/v1/wallet/cash-out')
      .set('Origin', ORIGIN)
      .send({ amountKurus: '100' });
    expect(transfer.status).toBe(404);
    expect(cashOut.status).toBe(404);
    expect(await finance.wallet(user.userId)).toEqual({
      currency: 'TRY',
      availableBalanceKurus: '1000',
    });
  });
});
