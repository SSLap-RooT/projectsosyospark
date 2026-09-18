import { registerMember } from './auth/test-register-member.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import sharp from 'sharp';
import { createApiApp, type CreatedApi } from './create-app.js';
import { FinancialLedgerService } from './finance/finance.service.js';
import { grantEventPosting } from './posts/test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p14${randomUUID().slice(0, 8)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string; eventPublicId?: string };
type OrganizationFixture = {
  publicId: string;
  profilePublicId: string;
  profileId: string;
  organizationId: string;
};
type Campaign = {
  publicId: string;
  status: string;
  priceKurus: string;
  imageUrl: string | null;
  imageMobileUrl: string | null;
};

let userCounter = 0;
let orgCounter = 0;
let groupCounter = 0;

function nextUser(prefix: string) {
  userCounter += 1;
  const id = `${prefix}${RUN_ID}${userCounter}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
  return {
    email: `${id.toLowerCase()}@example.com`,
    password: 'ValidPass12',
    username: id.toLowerCase(),
    firstName: 'Phase',
    lastName: 'Fourteen',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function pngImage(): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function bannerImage(format: 'png' | 'jpeg' | 'webp'): Promise<Buffer> {
  const pipeline = sharp({
    create: { width: 800, height: 450, channels: 3, background: { r: 196, g: 122, b: 42 } },
  });
  if (format === 'png') return pipeline.png().toBuffer();
  if (format === 'jpeg') return pipeline.jpeg({ quality: 80 }).toBuffer();
  return pipeline.webp({ quality: 80 }).toBuffer();
}

function jpegImageWithExif(): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    Buffer.from([0xff, 0xe1, 0x00, 0x08]),
    Buffer.from('Exif'),
    Buffer.from([0x00, 0x00]),
    Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]),
    Buffer.from([0x00, 0xff, 0xd9]),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  return Buffer.concat([length, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
}

describe('API Phase 14 premium and ads integration', () => {
  let created: CreatedApi;
  let ledger: FinancialLedgerService;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let kepezDistrictId: string;
  let izmirProvinceId: string;
  let konakDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      NODE_ENV: 'test',
      APP_ORIGIN: ORIGIN,
      CORS_ORIGIN: ORIGIN,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '5000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '5000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '5000',
      POST_MEDIA_MAX_BYTES: '524288',
    });
    created = await createApiApp(env);
    await created.app.init();
    ledger = created.app.get(FinancialLedgerService);
    await seedTurkiyeLocations(created.db);
    await resetPhase14Settings();

    const rows = await created.db.sql<
      { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez'))
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id;
        if (row.district_slug === 'muratpasa') muratpasaDistrictId = row.district_id;
        if (row.district_slug === 'kepez') kepezDistrictId = row.district_id;
      }
      if (row.province_slug === 'izmir') {
        izmirProvinceId = row.province_id;
        konakDistrictId = row.district_id;
      }
    }
  });

  afterAll(async () => {
    await resetPhase14Settings();
    await created.app.close();
    await created.db.close();
  });

  async function resetPhase14Settings() {
    if (!created) return;
    await created.db.sql`
      update premium_entitlement_settings
      set standard_group_creation_limit = 3,
          premium_group_creation_limit = 10,
          standard_post_media_limit = 4,
          premium_post_media_limit = 4,
          updated_at = now()
      where id = true
    `;
    await created.db.sql`
      update premium_plans
      set active = true,
          price_kurus = case code when 'monthly' then 9900 else 99900 end,
          duration_days = case code when 'monthly' then 30 else 365 end,
          updated_at = now()
    `;
    await created.db.sql`
      update ad_pricing_rules
      set active = true,
          price_kurus = case scope when 'province' then 24900 else 9900 end,
          updated_at = now()
    `;
  }

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status, JSON.stringify(register.body)).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    const granted = await grantEventPosting(created.db, {
      userId: register.body.user.id as string,
      provinceId,
      districtId,
    });
    return {
      agent,
      userId: register.body.user.id as string,
      username: body.username,
      eventPublicId: granted.eventPublicId,
    };
  }

  async function makePlatformRole(params: {
    userId: string;
    role: 'super_admin' | 'province_admin' | 'district_admin';
    provinceId?: string | null;
    districtId?: string | null;
  }) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${params.userId}, ${params.role}, ${params.provinceId ?? null}, ${params.districtId ?? null})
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

  async function topUpUserWallet(userId: string, amountKurus: string, key: string = randomUUID()) {
    const platformCash = await platformAccount('platform_cash_eft');
    const wallet = await userWalletAccount(userId);
    return ledger.post({
      transactionType: 'test_phase14_user_topup',
      correlationId: `phase14-user-topup:${key}`,
      idempotencyActorId: userId,
      idempotencyOperation: 'test.phase14.user_topup',
      idempotencyKey: key,
      descriptionCode: 'test_phase14_user_topup',
      createdByUserId: userId,
      entries: [
        { accountId: platformCash, direction: 'debit', amountKurus },
        { accountId: wallet, direction: 'credit', amountKurus },
      ],
    });
  }

  async function topUpBusinessWallet(
    profileId: string,
    amountKurus: string,
    key: string = randomUUID(),
  ) {
    const platformCash = await platformAccount('platform_cash_eft');
    const wallet = await businessWalletAccount(profileId);
    return ledger.post({
      transactionType: 'test_phase14_business_topup',
      correlationId: `phase14-business-topup:${key}`,
      idempotencyActorId: profileId,
      idempotencyOperation: 'test.phase14.business_topup',
      idempotencyKey: key,
      descriptionCode: 'test_phase14_business_topup',
      createdByUserId: null,
      entries: [
        { accountId: platformCash, direction: 'debit', amountKurus },
        { accountId: wallet, direction: 'credit', amountKurus },
      ],
    });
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
        select coalesce(sum(case when direction = 'credit' then amount_kurus else -amount_kurus end), 0)::text as net
        from ledger_entries
        where account_id = ${accountId}
      `
    )[0];
    return BigInt(row?.net ?? '0');
  }

  async function ledgerCount(operation: string, keyOrCorrelation: string) {
    const row = (
      await created.db.sql<{ count: string }[]>`
        select count(*)::text as count
        from ledger_transactions
        where idempotency_operation = ${operation}
          and (idempotency_key = ${keyOrCorrelation} or correlation_id = ${keyOrCorrelation})
      `
    )[0];
    return Number(row?.count ?? '0');
  }

  async function plan(code: 'monthly' | 'yearly') {
    const response = await request(created.app.getHttpServer()).get('/api/v1/premium/plans');
    expect(response.status).toBe(200);
    const found = response.body.plans.find((item: { code: string }) => item.code === code);
    expect(found).toBeDefined();
    return found as { publicId: string; priceKurus: string; durationDays: number };
  }

  async function createGroup(owner: SignedInUser, scope: 'province' | 'district' = 'district') {
    groupCounter += 1;
    return owner.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: `Phase 14 Group ${RUN_ID} ${groupCounter}`,
        description: 'Phase 14 group limit test',
        categorySlug: 'local-life',
        scope,
      });
  }

  async function uploadPostImage(agent: Agent) {
    const response = await agent
      .post('/api/v1/posts/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(response.status).toBe(201);
    return response.body.mediaToken as string;
  }

  async function activeBusiness(owner: SignedInUser): Promise<OrganizationFixture> {
    orgCounter += 1;
    const response = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: 'business',
        legalName: `Phase 14 Org ${RUN_ID} ${orgCounter} Legal`,
        registrationNumber: `P14-${RUN_ID}-${orgCounter}`,
        taxNumber: `88${orgCounter}99`,
        displayName: `Phase 14 Org ${RUN_ID} ${orgCounter}`,
        description: 'Phase 14 organization fixture',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(response.status).toBe(201);
    const publicId = response.body.organization.publicId as string;
    const profilePublicId = response.body.organization.profiles[0].publicId as string;
    const row = (
      await created.db.sql<{ id: string; organization_id: string }[]>`
        select id, organization_id from organization_profiles where public_id = ${profilePublicId} limit 1
      `
    )[0];
    expect(row).toBeDefined();
    await created.db.sql`update organizations set status = 'active' where public_id = ${publicId}`;
    await created.db
      .sql`update organization_profiles set status = 'active' where public_id = ${profilePublicId}`;
    return {
      publicId,
      profilePublicId,
      profileId: row?.id ?? '',
      organizationId: row?.organization_id ?? '',
    };
  }

  async function createAd(
    owner: SignedInUser,
    org: OrganizationFixture,
    params: Partial<{
      scope: 'province' | 'district';
      districtId: string | null;
      startsAt: string;
      extra: Record<string, unknown>;
    }> = {},
  ) {
    const pricing = await owner.agent.get('/api/v1/ads/pricing');
    expect(pricing.status).toBe(200);
    const scope = params.scope ?? 'district';
    const rule = pricing.body.pricing.find((item: { scope: string }) => item.scope === scope);
    expect(rule).toBeDefined();
    const response = await owner.agent
      .post('/api/v1/ads')
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profilePublicId,
        title: `Phase 14 Ad ${randomUUID().slice(0, 8)}`,
        body: 'Sponsorlu Phase 14 kampanyası',
        pricingRulePublicId: rule.publicId,
        targetScope: scope,
        provinceId: antalyaProvinceId,
        districtId: scope === 'district' ? (params.districtId ?? muratpasaDistrictId) : null,
        startsAt: params.startsAt ?? new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        ...(params.extra ?? {}),
      });
    return { response, rule: rule as { publicId: string; priceKurus: string } };
  }

  async function approveAd(admin: SignedInUser, publicId: string) {
    const submitted = await request(created.app.getHttpServer());
    void submitted;
    const response = await admin.agent
      .post(`/api/v1/admin/ads/${publicId}/approve`)
      .set('Origin', ORIGIN);
    return response;
  }

  async function submitAd(owner: SignedInUser, publicId: string) {
    const response = await owner.agent.post(`/api/v1/ads/${publicId}/submit`).set('Origin', ORIGIN);
    expect(response.status).toBe(201);
    return response.body.campaign as Campaign;
  }

  async function campaignStorageKeys(publicId: string) {
    const row = (
      await created.db.sql<
        { image_storage_key: string | null; image_mobile_storage_key: string | null }[]
      >`
        select image_storage_key, image_mobile_storage_key
        from ad_campaigns where public_id = ${publicId} limit 1
      `
    )[0];
    return {
      desktop: row?.image_storage_key ?? null,
      mobile: row?.image_mobile_storage_key ?? null,
    };
  }

  it('covers premium wallet purchase, entitlement, limits, expiry and concurrency', async () => {
    await created.db.sql`
      update premium_entitlement_settings
      set standard_group_creation_limit = 1,
          premium_group_creation_limit = 3,
          standard_post_media_limit = 1,
          premium_post_media_limit = 3,
          updated_at = now()
      where id = true
    `;
    const monthly = await plan('monthly');
    const yearly = await plan('yearly');

    const standard = await signedInAt('std');
    const standardStatus = await standard.agent.get('/api/v1/premium/status');
    expect(standardStatus.status).toBe(200);
    expect(standardStatus.body.status.isPremium).toBe(false);
    expect(standardStatus.body.status.groupCreationLimit).toBe(1);
    expect(standardStatus.body.status.postMediaLimit).toBe(1);

    const insufficient = await standard.agent
      .post('/api/v1/premium/purchase')
      .set('Origin', ORIGIN)
      .send({ planPublicId: monthly.publicId, idempotencyKey: `insufficient-${RUN_ID}` });
    expect(insufficient.status).toBe(400);
    expect(await ledgerCount('premium.purchase', `insufficient-${RUN_ID}`)).toBe(0);

    await topUpUserWallet(standard.userId, '500000', `premium-topup-${RUN_ID}`);
    const wallet = await userWalletAccount(standard.userId);
    const monthlyPurchase = await standard.agent
      .post('/api/v1/premium/purchase')
      .set('Origin', ORIGIN)
      .send({ planPublicId: monthly.publicId, idempotencyKey: `monthly-${RUN_ID}` });
    expect(monthlyPurchase.status).toBe(201);
    expect(monthlyPurchase.body.status.isPremium).toBe(true);
    const firstExpiresAt = new Date(monthlyPurchase.body.subscription.expiresAt).getTime();

    const repeat = await standard.agent
      .post('/api/v1/premium/purchase')
      .set('Origin', ORIGIN)
      .send({ planPublicId: monthly.publicId, idempotencyKey: `monthly-${RUN_ID}` });
    expect(repeat.status).toBe(201);
    expect(repeat.body.subscription.publicId).toBe(monthlyPurchase.body.subscription.publicId);
    expect(await ledgerCount('premium.purchase', `monthly-${RUN_ID}`)).toBe(1);

    const extended = await standard.agent
      .post('/api/v1/premium/purchase')
      .set('Origin', ORIGIN)
      .send({ planPublicId: monthly.publicId, idempotencyKey: `extension-${RUN_ID}` });
    expect(extended.status).toBe(201);
    expect(new Date(extended.body.subscription.expiresAt).getTime()).toBeGreaterThan(
      firstExpiresAt,
    );

    const concurrentKey = `parallel-premium-${RUN_ID}`;
    const attempts = await Promise.all(
      Array.from({ length: 8 }, () =>
        standard.agent
          .post('/api/v1/premium/purchase')
          .set('Origin', ORIGIN)
          .send({ planPublicId: monthly.publicId, idempotencyKey: concurrentKey }),
      ),
    );
    expect(attempts.every((response) => response.status === 201)).toBe(true);
    expect(await ledgerCount('premium.purchase', concurrentKey)).toBe(1);

    const yearlyUser = await signedInAt('yearly');
    await topUpUserWallet(yearlyUser.userId, '200000', `yearly-topup-${RUN_ID}`);
    const yearlyPurchase = await yearlyUser.agent
      .post('/api/v1/premium/purchase')
      .set('Origin', ORIGIN)
      .send({ planPublicId: yearly.publicId, idempotencyKey: `yearly-${RUN_ID}` });
    expect(yearlyPurchase.status).toBe(201);
    expect(yearlyPurchase.body.subscription.planCode).toBe('yearly');

    const firstGroup = await createGroup(standard);
    expect(firstGroup.status).toBe(201);
    const secondGroup = await createGroup(standard);
    expect(secondGroup.status).toBe(201);

    const limitUser = await signedInAt('limit');
    expect((await createGroup(limitUser)).status).toBe(201);
    expect((await createGroup(limitUser)).status).toBe(403);
    await topUpUserWallet(limitUser.userId, '50000', `limit-premium-topup-${RUN_ID}`);
    expect(
      (
        await limitUser.agent
          .post('/api/v1/premium/purchase')
          .set('Origin', ORIGIN)
          .send({ planPublicId: monthly.publicId, idempotencyKey: `limit-premium-${RUN_ID}` })
      ).status,
    ).toBe(201);
    expect((await createGroup(limitUser)).status).toBe(201);

    const mediaUser = await signedInAt('media');
    const standardTokens = await Promise.all([
      uploadPostImage(mediaUser.agent),
      uploadPostImage(mediaUser.agent),
    ]);
    const standardMediaPost = await mediaUser.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        body: 'cannot bypass',
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: mediaUser.eventPublicId,
        showInFeed: true,
        mediaTokens: standardTokens,
        premium: true,
      });
    expect(standardMediaPost.status).toBe(400);
    await topUpUserWallet(mediaUser.userId, '50000', `media-premium-topup-${RUN_ID}`);
    expect(
      (
        await mediaUser.agent
          .post('/api/v1/premium/purchase')
          .set('Origin', ORIGIN)
          .send({ planPublicId: monthly.publicId, idempotencyKey: `media-premium-${RUN_ID}` })
      ).status,
    ).toBe(201);
    const premiumTokens = await Promise.all([
      uploadPostImage(mediaUser.agent),
      uploadPostImage(mediaUser.agent),
    ]);
    const premiumMediaPost = await mediaUser.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        body: 'premium media ok',
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: mediaUser.eventPublicId,
        showInFeed: true,
        mediaTokens: premiumTokens,
      });
    expect(premiumMediaPost.status).toBe(201);

    await created.db.sql`
      update user_premium_subscriptions
      set starts_at = now() - interval '2 minutes',
          expires_at = now() - interval '1 minute'
      where user_id = ${mediaUser.userId} and status = 'active'
    `;
    const expired = await mediaUser.agent.get('/api/v1/premium/status');
    expect(expired.status).toBe(200);
    expect(expired.body.status.isPremium).toBe(false);
    expect(expired.body.status.postMediaLimit).toBe(1);

    expect(await accountBalance(wallet)).toBe(await accountLedgerNet(wallet));
  });

  it('covers ads creation, approval, activation, targeting, refund, image cleanup and concurrency', async () => {
    const owner = await signedInAt('adowner');
    const adminUser = await signedInAt('adadmin');
    const wrongDistrictAdmin = await signedInAt('wrongadmin', antalyaProvinceId, kepezDistrictId);
    const otherDistrictViewer = await signedInAt('kepezviewer', antalyaProvinceId, kepezDistrictId);
    const otherProvinceViewer = await signedInAt('izmirviewer', izmirProvinceId, konakDistrictId);
    await makePlatformRole({
      userId: adminUser.userId,
      role: 'province_admin',
      provinceId: antalyaProvinceId,
    });
    await makePlatformRole({
      userId: wrongDistrictAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: kepezDistrictId,
    });
    const org = await activeBusiness(owner);

    const staff = await signedInAt('staff');
    await created.db.sql`
      insert into organization_memberships (
        organization_id, profile_id, user_id, role, status, approved_by_user_id, approved_at
      )
      values (${org.organizationId}, ${org.profileId}, ${staff.userId}, 'staff', 'active', ${owner.userId}, now())
    `;

    const { response: ownerCreate, rule } = await createAd(owner, org);
    expect(ownerCreate.status).toBe(201);
    expect(ownerCreate.body.campaign.priceKurus).toBe(rule.priceKurus);
    expect(ownerCreate.body.campaign).not.toHaveProperty('imageStorageKey');

    await created.db.sql`
      update ad_pricing_rules set price_kurus = price_kurus + 10000 where public_id = ${rule.publicId}
    `;
    const unchanged = await owner.agent.get(`/api/v1/ads/${ownerCreate.body.campaign.publicId}`);
    expect(unchanged.status).toBe(200);
    expect(unchanged.body.campaign.priceKurus).toBe(rule.priceKurus);

    const clientPrice = await createAd(owner, org, { extra: { priceKurus: '1' } });
    expect(clientPrice.response.status).toBe(400);

    const staffCreate = await createAd(staff, org);
    expect(staffCreate.response.status).toBe(403);

    const pngBanner = await bannerImage('png');
    const jpegBanner = await bannerImage('jpeg');
    const webpBanner = await bannerImage('webp');
    const imageUpload = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngBanner);
    expect(imageUpload.status).toBe(201);
    expect(imageUpload.body.campaign.imageUrl).toBe(
      `/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`,
    );
    expect(imageUpload.body.campaign.imageMobileUrl).toBe(
      `/api/v1/ads/${ownerCreate.body.campaign.publicId}/image?variant=mobile`,
    );
    expect(imageUpload.body.campaign).not.toHaveProperty('imageStorageKey');
    const firstKeys = await campaignStorageKeys(ownerCreate.body.campaign.publicId);
    expect(firstKeys.desktop).toMatch(/^ads\/.+-desktop\.webp$/);
    expect(firstKeys.mobile).toMatch(/^ads\/.+-mobile\.webp$/);
    const mismatch = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(jpegImageWithExif());
    expect(mismatch.status).toBe(400);
    const jpegUpload = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/jpeg')
      .send(jpegBanner);
    expect(jpegUpload.status).toBe(201);
    const jpegKeys = await campaignStorageKeys(ownerCreate.body.campaign.publicId);
    expect(jpegKeys.desktop).toMatch(/-desktop\.webp$/);
    expect(jpegKeys.desktop).not.toBe(firstKeys.desktop);
    const webpUpload = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/webp')
      .send(webpBanner);
    expect(webpUpload.status).toBe(201);
    const webpKeys = await campaignStorageKeys(ownerCreate.body.campaign.publicId);
    expect(webpKeys.desktop).toMatch(/-desktop\.webp$/);
    expect(webpKeys.mobile).toMatch(/-mobile\.webp$/);
    const desktopImage = await owner.agent.get(
      `/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`,
    );
    expect(desktopImage.status).toBe(200);
    expect(String(desktopImage.headers['content-type'])).toMatch(/image\/webp/i);
    const mobileImage = await owner.agent.get(
      `/api/v1/ads/${ownerCreate.body.campaign.publicId}/image?variant=mobile`,
    );
    expect(mobileImage.status).toBe(200);
    expect(String(mobileImage.headers['content-type'])).toMatch(/image\/webp/i);
    const invalid = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('not-an-image'));
    expect(invalid.status).toBe(400);
    const oversized = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(600_000, 1));
    expect(oversized.status).toBe(413);
    const unauthorizedImage = await staff.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngBanner);
    expect(unauthorizedImage.status).toBe(404);
    const otherBusiness = await signedInAt('otherbiz');
    const otherOrg = await activeBusiness(otherBusiness);
    const otherAttempt = await otherBusiness.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngBanner);
    expect(otherAttempt.status).toBe(404);
    expect(otherOrg.publicId).toBeTruthy();
    const removed = await owner.agent
      .delete(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/image`)
      .set('Origin', ORIGIN);
    expect(removed.status).toBe(200);
    expect(removed.body.campaign.imageUrl).toBeNull();
    expect((await campaignStorageKeys(ownerCreate.body.campaign.publicId)).desktop).toBeNull();

    const pending = await submitAd(owner, ownerCreate.body.campaign.publicId);
    expect(pending.status).toBe('pending_approval');
    const wrongApprove = await approveAd(wrongDistrictAdmin, ownerCreate.body.campaign.publicId);
    expect(wrongApprove.status).toBe(403);
    const approved = await approveAd(adminUser, ownerCreate.body.campaign.publicId);
    expect(approved.status).toBe(201);

    const rejectedFixture = await createAd(owner, org);
    expect(rejectedFixture.response.status).toBe(201);
    await submitAd(owner, rejectedFixture.response.body.campaign.publicId);
    const rejected = await adminUser.agent
      .post(`/api/v1/admin/ads/${rejectedFixture.response.body.campaign.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'not suitable' });
    expect(rejected.status).toBe(201);
    expect(await ledgerCount('ads.activate', rejectedFixture.response.body.campaign.publicId)).toBe(
      0,
    );

    const insufficientActivation = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/activate`)
      .set('Origin', ORIGIN)
      .send({ idempotencyKey: `ad-insufficient-${RUN_ID}` });
    expect(insufficientActivation.status).toBe(400);
    expect(await ledgerCount('ads.activate', `ad-insufficient-${RUN_ID}`)).toBe(0);

    await topUpBusinessWallet(org.profileId, '500000', `ad-business-topup-${RUN_ID}`);
    const activation = await owner.agent
      .post(`/api/v1/ads/${ownerCreate.body.campaign.publicId}/activate`)
      .set('Origin', ORIGIN)
      .send({ idempotencyKey: `ad-activate-${RUN_ID}` });
    expect(activation.status).toBe(201);
    expect(['scheduled', 'active']).toContain(activation.body.campaign.status);
    expect(await ledgerCount('ads.activate', `ad-activate-${RUN_ID}`)).toBe(1);
    const businessWallet = await businessWalletAccount(org.profileId);
    expect(await accountBalance(businessWallet)).toBe(await accountLedgerNet(businessWallet));

    const concurrentFixture = await createAd(owner, org);
    expect(concurrentFixture.response.status).toBe(201);
    await submitAd(owner, concurrentFixture.response.body.campaign.publicId);
    expect(
      (await approveAd(adminUser, concurrentFixture.response.body.campaign.publicId)).status,
    ).toBe(201);
    const concurrentKey = `ad-parallel-${RUN_ID}`;
    const concurrent = await Promise.all(
      Array.from({ length: 8 }, () =>
        owner.agent
          .post(`/api/v1/ads/${concurrentFixture.response.body.campaign.publicId}/activate`)
          .set('Origin', ORIGIN)
          .send({ idempotencyKey: concurrentKey }),
      ),
    );
    expect(concurrent.every((response) => response.status === 201)).toBe(true);
    expect(await ledgerCount('ads.activate', concurrentKey)).toBe(1);

    const refundFixture = await createAd(owner, org);
    expect(refundFixture.response.status).toBe(201);
    await submitAd(owner, refundFixture.response.body.campaign.publicId);
    expect((await approveAd(adminUser, refundFixture.response.body.campaign.publicId)).status).toBe(
      201,
    );
    expect(
      (
        await owner.agent
          .post(`/api/v1/ads/${refundFixture.response.body.campaign.publicId}/activate`)
          .set('Origin', ORIGIN)
          .send({ idempotencyKey: `ad-refund-activate-${RUN_ID}` })
      ).status,
    ).toBe(201);
    const refundCancels = await Promise.all(
      Array.from({ length: 5 }, () =>
        owner.agent
          .post(`/api/v1/ads/${refundFixture.response.body.campaign.publicId}/cancel`)
          .set('Origin', ORIGIN),
      ),
    );
    expect(refundCancels.every((response) => response.status === 201)).toBe(true);
    expect(
      await ledgerCount('ads.cancel_refund', refundFixture.response.body.campaign.publicId),
    ).toBe(1);

    const startedFixture = await createAd(owner, org);
    expect(startedFixture.response.status).toBe(201);
    await submitAd(owner, startedFixture.response.body.campaign.publicId);
    expect(
      (await approveAd(adminUser, startedFixture.response.body.campaign.publicId)).status,
    ).toBe(201);
    expect(
      (
        await owner.agent
          .post(`/api/v1/ads/${startedFixture.response.body.campaign.publicId}/activate`)
          .set('Origin', ORIGIN)
          .send({ idempotencyKey: `ad-started-activate-${RUN_ID}` })
      ).status,
    ).toBe(201);
    await created.db.sql`
      update ad_campaigns
      set status = 'active', starts_at = now() - interval '1 minute', ends_at = now() + interval '1 day'
      where public_id = ${startedFixture.response.body.campaign.publicId}
    `;
    const startedCancel = await owner.agent
      .post(`/api/v1/ads/${startedFixture.response.body.campaign.publicId}/cancel`)
      .set('Origin', ORIGIN);
    expect(startedCancel.status).toBe(201);
    expect(
      await ledgerCount('ads.cancel_refund', startedFixture.response.body.campaign.publicId),
    ).toBe(0);

    const sponsoredFixture = await createAd(owner, org);
    expect(sponsoredFixture.response.status).toBe(201);
    await submitAd(owner, sponsoredFixture.response.body.campaign.publicId);
    expect(
      (await approveAd(adminUser, sponsoredFixture.response.body.campaign.publicId)).status,
    ).toBe(201);
    expect(
      (
        await owner.agent
          .post(`/api/v1/ads/${sponsoredFixture.response.body.campaign.publicId}/activate`)
          .set('Origin', ORIGIN)
          .send({ idempotencyKey: `ad-sponsored-activate-${RUN_ID}` })
      ).status,
    ).toBe(201);
    await created.db.sql`
      update ad_campaigns
      set status = 'active', starts_at = now() - interval '1 minute', ends_at = now() + interval '1 day'
      where public_id = ${sponsoredFixture.response.body.campaign.publicId}
    `;
    await owner.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body: 'organic one',
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: owner.eventPublicId,
      showInFeed: true,
    });
    await owner.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body: 'organic two',
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: owner.eventPublicId,
      showInFeed: true,
    });
    const feedOne = await owner.agent.get('/api/v1/feed').query({ limit: 1 });
    expect(feedOne.status).toBe(200);
    expect(feedOne.body.posts).toHaveLength(1);
    expect(feedOne.body.items.some((item: { type: string }) => item.type === 'sponsored')).toBe(
      true,
    );
    expect(feedOne.body.nextCursor).toBeTruthy();
    const feedTwo = await owner.agent
      .get('/api/v1/feed')
      .query({ limit: 1, cursor: feedOne.body.nextCursor });
    expect(feedTwo.status).toBe(200);
    expect(feedTwo.body.posts).toHaveLength(1);
    expect(feedTwo.body.posts[0].publicId).not.toBe(feedOne.body.posts[0].publicId);
    const kepezFeed = await otherDistrictViewer.agent.get('/api/v1/feed').query({ limit: 5 });
    expect(kepezFeed.status).toBe(200);
    expect(
      (kepezFeed.body.items ?? []).some(
        (item: { type: string; publicId?: string }) =>
          item.type === 'sponsored' &&
          item.publicId === sponsoredFixture.response.body.campaign.publicId,
      ),
    ).toBe(false);
    const izmirFeed = await otherProvinceViewer.agent.get('/api/v1/feed').query({ limit: 5 });
    expect(izmirFeed.status).toBe(200);
    expect(
      (izmirFeed.body.items ?? []).some(
        (item: { type: string; publicId?: string }) =>
          item.type === 'sponsored' &&
          item.publicId === sponsoredFixture.response.body.campaign.publicId,
      ),
    ).toBe(false);

    const provinceFixture = await createAd(owner, org, { scope: 'province', districtId: null });
    expect(provinceFixture.response.status).toBe(201);
    await submitAd(owner, provinceFixture.response.body.campaign.publicId);
    expect(
      (await approveAd(adminUser, provinceFixture.response.body.campaign.publicId)).status,
    ).toBe(201);
    expect(
      (
        await owner.agent
          .post(`/api/v1/ads/${provinceFixture.response.body.campaign.publicId}/activate`)
          .set('Origin', ORIGIN)
          .send({ idempotencyKey: `ad-province-activate-${RUN_ID}` })
      ).status,
    ).toBe(201);
    await created.db.sql`
      update ad_campaigns
      set status = 'active', starts_at = now() - interval '1 minute', ends_at = now() + interval '1 day'
      where public_id = ${provinceFixture.response.body.campaign.publicId}
    `;
    const provinceFeed = await otherDistrictViewer.agent.get('/api/v1/feed').query({ limit: 5 });
    expect(provinceFeed.status).toBe(200);
    expect(
      (provinceFeed.body.items ?? []).some(
        (item: { type: string; publicId?: string }) =>
          item.type === 'sponsored' &&
          item.publicId === provinceFixture.response.body.campaign.publicId,
      ),
    ).toBe(true);

    const rail = await owner.agent.get('/api/v1/ads/placement/rail');
    expect(rail.status).toBe(200);
    expect(Array.isArray(rail.body.ads)).toBe(true);
    expect(rail.body.ads.length).toBeLessThanOrEqual(2);
    const railIds = (rail.body.ads as { publicId: string }[]).map((item) => item.publicId);
    expect(new Set(railIds).size).toBe(railIds.length);
    expect(railIds).toContain(sponsoredFixture.response.body.campaign.publicId);
    expect(
      (rail.body.ads as { title?: string; organizationName?: string }[]).every(
        (item) => typeof item.title === 'string' && typeof item.organizationName === 'string',
      ),
    ).toBe(true);

    const impression = await owner.agent
      .post(`/api/v1/ads/${sponsoredFixture.response.body.campaign.publicId}/impression`)
      .set('Origin', ORIGIN);
    expect(impression.status).toBe(201);
    expect(impression.body).toEqual({ ok: true });
    const click = await owner.agent
      .post(`/api/v1/ads/${sponsoredFixture.response.body.campaign.publicId}/click`)
      .set('Origin', ORIGIN);
    expect(click.status).toBe(201);
    expect(click.body).toEqual({ ok: true });
    const counters = (
      await created.db.sql<{ impressions: string; clicks: string }[]>`
        select impressions::text, clicks::text
        from ad_campaigns
        where public_id = ${sponsoredFixture.response.body.campaign.publicId}
        limit 1
      `
    )[0];
    expect(Number(counters?.impressions)).toBeGreaterThanOrEqual(1);
    expect(Number(counters?.clicks)).toBeGreaterThanOrEqual(1);
    const scopedOut = await otherProvinceViewer.agent
      .post(`/api/v1/ads/${sponsoredFixture.response.body.campaign.publicId}/impression`)
      .set('Origin', ORIGIN);
    expect(scopedOut.status).toBe(404);

    const expiredRail = await otherProvinceViewer.agent.get('/api/v1/ads/placement/rail');
    expect(expiredRail.status).toBe(200);
    expect(expiredRail.body.ads).toEqual([]);

    await created.db.sql`
      update ad_campaigns
      set ends_at = now() - interval '1 minute'
      where public_id = ${sponsoredFixture.response.body.campaign.publicId}
    `;
    const afterExpiry = await owner.agent.get('/api/v1/ads/placement/rail');
    expect(afterExpiry.status).toBe(200);
    expect(
      (afterExpiry.body.ads as { publicId: string }[]).some(
        (item) => item.publicId === sponsoredFixture.response.body.campaign.publicId,
      ),
    ).toBe(false);
    const expiredImpression = await owner.agent
      .post(`/api/v1/ads/${sponsoredFixture.response.body.campaign.publicId}/impression`)
      .set('Origin', ORIGIN);
    expect(expiredImpression.status).toBe(404);

    const draftAd = await createAd(owner, org);
    expect(draftAd.response.status).toBe(201);
    const unapprovedRail = await owner.agent.get('/api/v1/ads/placement/rail');
    expect(
      (unapprovedRail.body.ads as { publicId: string }[]).some(
        (item) => item.publicId === draftAd.response.body.campaign.publicId,
      ),
    ).toBe(false);
    const draftImpression = await owner.agent
      .post(`/api/v1/ads/${draftAd.response.body.campaign.publicId}/impression`)
      .set('Origin', ORIGIN);
    expect(draftImpression.status).toBe(404);
  });
});
