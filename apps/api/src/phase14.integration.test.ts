import { registerMember } from './auth/test-register-member.js';
import { groupInterestFixture } from './groups/test-group-interests.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import sharp from 'sharp';
import { createApiApp, type CreatedApi } from './create-app.js';
import { directPurchaseFixture } from './finance/test-direct-purchase.js';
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
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgEpHjEpFjgFAABk4A8YCCZIUAAAAASUVORK5CYII=',
    'base64',
  );
}

async function bannerImage(format: 'png' | 'jpeg' | 'webp'): Promise<Buffer> {
  const pipeline = sharp({
    create: { width: 800, height: 450, channels: 3, background: { r: 196, g: 122, b: 42 } },
  });
  if (format === 'png') return pipeline.png().toBuffer();
  if (format === 'jpeg') return pipeline.jpeg({ quality: 80 }).toBuffer();
  return pipeline.webp({ quality: 80 }).toBuffer();
}

describe('API Phase 14 premium and ads integration', () => {
  let created: CreatedApi;
  let purchases: ReturnType<typeof directPurchaseFixture>;
  let adPrices: { code: string; price_kurus: string | null }[];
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
    purchases = directPurchaseFixture(created.db);
    await purchases.setup();
    adPrices = await created.db.sql<
      { code: string; price_kurus: string | null }[]
    >`select code, price_kurus::text from ad_packages`;
    await created.db
      .sql`update ad_packages set price_kurus = case code when 'weekly' then 10000 else 30000 end`;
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
    await purchases.restore();
    for (const price of adPrices)
      await created.db
        .sql`update ad_packages set price_kurus = ${price.price_kurus} where code = ${price.code}`;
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

  async function buyPremium(user: SignedInUser, planPublicId: string, idempotencyKey: string) {
    const payment = await purchases.prepare(user.userId, {
      purpose: 'premium_purchase',
      planPublicId,
      idempotencyKey,
    });
    await payment.settle();
    const response = await user.agent.get('/api/v1/premium/status');
    expect(response.status).toBe(200);
    const [subscription] = await created.db.sql<
      { publicId: string; expiresAt: Date; planCode: string }[]
    >`
      select s.public_id as "publicId", s.expires_at as "expiresAt", p.code as "planCode"
      from user_premium_subscriptions s join premium_plans p on p.id = s.plan_id
      where s.user_id = ${user.userId} and s.status = 'active'`;
    expect(subscription).toBeDefined();
    return { status: response.body.status, subscription: subscription!, payment };
  }

  async function assertNoWallet(userId: string, profileId?: string) {
    expect(
      await created.db
        .sql`select id from ledger_accounts where owner_id = ${userId} or owner_id = ${profileId ?? null}`,
    ).toHaveLength(0);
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
        ...(await groupInterestFixture(created)),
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
        mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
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
    const rule = pricing.body.pricing.find(
      (item: { publicId: string }) =>
        item.publicId === (scope === 'district' ? 'weekly' : 'monthly'),
    );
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

  it('covers direct iyzico premium purchase, entitlement, limits, expiry and concurrency', async () => {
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
    expect(insufficient.status).toBe(410);
    expect(insufficient.body.code).toBe('DIRECT_IYZICO_PURCHASE_REQUIRED');
    expect(await ledgerCount('premium.purchase', `insufficient-${RUN_ID}`)).toBe(0);

    const monthlyPurchase = await buyPremium(standard, monthly.publicId, `monthly-${RUN_ID}`);
    expect(monthlyPurchase.status.isPremium).toBe(true);
    const firstExpiresAt = new Date(monthlyPurchase.subscription.expiresAt).getTime();
    const repeat = await buyPremium(standard, monthly.publicId, `monthly-${RUN_ID}`);
    expect(repeat.subscription.publicId).toBe(monthlyPurchase.subscription.publicId);
    expect(
      await ledgerCount('payment.iyzico.purchase', monthlyPurchase.payment.verified.paymentId),
    ).toBe(1);
    const extended = await buyPremium(standard, monthly.publicId, `extension-${RUN_ID}`);
    expect(new Date(extended.subscription.expiresAt).getTime()).toBe(
      firstExpiresAt + monthly.durationDays * 86400000,
    );
    const concurrentPayment = await purchases.prepare(standard.userId, {
      purpose: 'premium_purchase',
      planPublicId: monthly.publicId,
      idempotencyKey: `parallel-premium-${RUN_ID}`,
    });
    const attempts = await Promise.all(Array.from({ length: 8 }, () => concurrentPayment.settle()));
    expect(attempts.filter((x) => x === 'succeeded')).toHaveLength(1);
    expect(attempts.filter((x) => x === 'duplicate')).toHaveLength(7);
    expect(await ledgerCount('payment.iyzico.purchase', concurrentPayment.verified.paymentId)).toBe(
      1,
    );
    expect((await standard.agent.get('/api/v1/auth/session')).body.user.premium).toMatchObject({
      isPremium: true,
      adFree: true,
      groupCreationLimit: 3,
    });
    const yearlyUser = await signedInAt('yearly');
    const yearlyPurchase = await buyPremium(yearlyUser, yearly.publicId, `yearly-${RUN_ID}`);
    expect(yearlyPurchase.subscription.planCode).toBe('yearly');
    await assertNoWallet(yearlyUser.userId);

    const firstGroup = await createGroup(standard);
    expect(firstGroup.status).toBe(201);
    const secondGroup = await createGroup(standard);
    expect(secondGroup.status).toBe(201);

    const limitUser = await signedInAt('limit');
    expect((await createGroup(limitUser)).status).toBe(201);
    expect((await createGroup(limitUser)).status).toBe(403);
    expect(
      (await buyPremium(limitUser, monthly.publicId, `limit-premium-${RUN_ID}`)).status.isPremium,
    ).toBe(true);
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
    expect(
      (await buyPremium(mediaUser, monthly.publicId, `media-premium-${RUN_ID}`)).status.isPremium,
    ).toBe(true);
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

    await assertNoWallet(standard.userId);
  });

  it('uses manual admin ads, protected images and contact-only purchases', async () => {
    const owner = await signedInAt('manualowner');
    const adminUser = await signedInAt('manualadmin');
    const otherProvinceViewer = await signedInAt('manualoutside', izmirProvinceId, konakDistrictId);
    const otherDistrictViewer = await signedInAt(
      'manualdistrict',
      antalyaProvinceId,
      kepezDistrictId,
    );
    await makePlatformRole({ userId: adminUser.userId, role: 'super_admin' });
    const org = await activeBusiness(owner);
    const legacy = await createAd(owner, org);
    expect(legacy.response.status).toBe(410);
    expect(legacy.response.body.code).toBe('MANUAL_AD_CONTACT_REQUIRED');
    const input = {
      organizationProfilePublicId: org.profilePublicId,
      title: 'Manual local advertisement',
      body: 'Published by management',
      targetScope: 'district',
      active: true,
    };
    const denied = await owner.agent
      .post('/api/v1/manual-ads/admin')
      .set('Origin', ORIGIN)
      .send(input);
    expect(denied.status).toBe(403);
    const saved = await adminUser.agent
      .post('/api/v1/manual-ads/admin')
      .set('Origin', ORIGIN)
      .send(input);
    expect(saved.status).toBe(201);
    const publicId = saved.body.publicId as string;
    const png = await bannerImage('png');
    const imagePath = `/api/v1/manual-ads/admin/${publicId}/image`;
    expect(
      (
        await owner.agent
          .post(imagePath)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(png)
      ).status,
    ).toBe(403);
    expect(
      (
        await adminUser.agent
          .post(imagePath)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/jpeg')
          .send(png)
      ).status,
    ).toBe(400);
    expect(
      (
        await adminUser.agent
          .post(imagePath)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(png)
      ).status,
    ).toBe(201);
    const image = await owner.agent.get(`/api/v1/manual-ads/${publicId}/image`);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toContain('image/webp');
    expect(image.headers['cache-control']).toContain('private, max-age=300');
    expect(image.headers.vary).toContain('Cookie');
    expect(
      (await otherProvinceViewer.agent.get(`/api/v1/manual-ads/${publicId}/image`)).status,
    ).toBe(404);
    expect(
      (await otherDistrictViewer.agent.get(`/api/v1/manual-ads/${publicId}/image`)).status,
    ).toBe(404);
    const rail = await owner.agent.get('/api/v1/ads/placement/rail');
    expect(rail.status).toBe(200);
    expect(rail.body.ads.some((ad: { publicId: string }) => ad.publicId === publicId)).toBe(true);
    const viewer = await signedInAt('paidviewer');
    const settingsPath = '/api/v1/admin/premium/settings';
    const configure = (agent: Agent, changes: Record<string, unknown>) =>
      agent.patch(settingsPath).set('Origin', ORIGIN).send(changes);
    expect((await configure(viewer.agent, { premiumAdFree: false })).status).toBe(403);
    const original = await adminUser.agent.get(settingsPath);
    expect(original.status).toBe(200);
    const monthly = await plan('monthly');
    await buyPremium(viewer, monthly.publicId, `ad-free-${RUN_ID}`);
    const railPath = '/api/v1/ads/placement/rail';
    try {
      expect(
        (
          await configure(adminUser.agent, {
            premiumAdFree: true,
            premiumBadgeEnabled: false,
            premiumDailyStoryLimit: 8,
            showcaseEnabled: false,
          })
        ).status,
      ).toBe(200);
      expect((await viewer.agent.get('/api/v1/auth/session')).body.user.premium).toMatchObject({
        adFree: true,
        premiumBadgeEnabled: false,
        dailyStoryLimit: 8,
        showcaseEnabled: false,
      });
      expect((await viewer.agent.get('/api/v1/premium/status')).body.status).toMatchObject({
        adFree: true,
        premiumBadgeEnabled: false,
        dailyStoryLimit: 8,
        showcaseEnabled: false,
      });
      expect((await viewer.agent.get(railPath)).body.ads).toEqual([]);
      expect(
        (
          await viewer.agent
            .post(`/api/v1/manual-ads/${publicId}/delivery`)
            .set('Origin', ORIGIN)
            .send({ kind: 'impression' })
        ).status,
      ).toBe(404);
      expect(
        (await configure(adminUser.agent, { premiumAdFree: false, standardDailyStoryLimit: 9 }))
          .status,
      ).toBe(400);
      expect((await viewer.agent.get(railPath)).body.ads).toEqual([]);
      const changed = await configure(adminUser.agent, {
        premiumAdFree: false,
        premiumBadgeEnabled: true,
      });
      expect(changed.status).toBe(200);
      expect(
        (await viewer.agent.get('/api/v1/premium/status')).body.status.premiumBadgeEnabled,
      ).toBe(true);
      expect((await viewer.agent.get(railPath)).body.ads).toEqual(
        expect.arrayContaining([expect.objectContaining({ publicId })]),
      );
    } finally {
      expect((await configure(adminUser.agent, original.body.settings)).status).toBe(200);
    }
    const list = await adminUser.agent.get('/api/v1/manual-ads/admin');
    expect(list.body.ads.some((ad: { publicId: string }) => ad.publicId === publicId)).toBe(true);
    const paused = await adminUser.agent
      .patch(`/api/v1/manual-ads/admin/${publicId}`)
      .set('Origin', ORIGIN)
      .send({ ...input, active: false });
    expect(paused.status).toBe(200);
    const after = await owner.agent.get('/api/v1/ads/placement/rail');
    expect(after.body.ads.some((ad: { publicId: string }) => ad.publicId === publicId)).toBe(false);
    await assertNoWallet(owner.userId, org.profileId);
  });
});
