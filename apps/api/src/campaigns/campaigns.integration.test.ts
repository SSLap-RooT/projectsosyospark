import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `cmp${Date.now().toString(36)}`;
const PDF = Buffer.from('%PDF-1.7\ncampaign acceptance\n');

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string; email: string };
type OrganizationManage = {
  publicId: string;
  status: string;
  profiles: Array<{ publicId: string; slug: string; status: string }>;
};

let userCounter = 0;
let orgCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  const stable = `${prefix}${RUN_ID}${userCounter}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14);
  return `${stable}${randomUUID().replace(/-/g, '').slice(0, 10)}`.toLowerCase();
}

function registerBody(prefix: string) {
  const username = nextId(prefix).toLowerCase();
  const email = `${username}@example.com`;
  return {
    email,
    password: 'ValidPass12',
    username,
    firstName: 'Campaign',
    lastName: 'User',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

describe('API campaigns and system messages', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let kepezDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '1000',
      ORGANIZATION_DOCUMENT_MAX_BYTES: '2048',
    });
    created = await createApiApp(env);
    await created.app.init();
    await seedTurkiyeLocations(created.db);

    const rows = await created.db.sql<
      { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez')
    `;
    for (const row of rows) {
      antalyaProvinceId = row.province_id;
      if (row.district_slug === 'muratpasa') muratpasaDistrictId = row.district_id;
      if (row.district_slug === 'kepez') kepezDistrictId = row.district_id;
    }
  });

  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
  });

  let authIpCounter = 0;
  function nextAuthIp() {
    authIpCounter += 1;
    return `198.51.100.${(authIpCounter % 200) + 1}`;
  }

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await agent
      .post('/api/v1/auth/register')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send(body);
    expect(register.status).toBe(201);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return {
      agent,
      userId: register.body.user.id as string,
      username: body.username,
      email: body.email,
    };
  }

  async function makeSuperAdmin(userId: string) {
    await created.db.sql`
      insert into platform_role_assignments (
        user_id, role, province_id, district_id, active, revoked_at
      )
      values (${userId}, 'super_admin', null, null, true, null)
    `;
  }

  async function createActiveBusiness(owner: SignedInUser, admin: SignedInUser) {
    orgCounter += 1;
    const displayName = `Kampanya Isletme ${RUN_ID} ${orgCounter}`;
    const createdOrg = await owner.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: 'business',
        legalName: `${displayName} Legal`,
        registrationNumber: `REG-C-${RUN_ID}-${orgCounter}`,
        taxNumber: `88${orgCounter}00`,
        displayName,
        description: `${displayName} public description`,
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(createdOrg.status).toBe(201);
    const org = createdOrg.body.organization as OrganizationManage;
    const document = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/documents`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/pdf')
      .query({ documentType: 'tax_certificate' })
      .send(PDF);
    expect(document.status).toBe(201);
    const documentPublicId = document.body.documents[0].publicId as string;
    const submit = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/submit`)
      .set('Origin', ORIGIN);
    expect(submit.status).toBe(201);
    const accept = await admin.agent
      .post(`/api/v1/admin/organization-documents/${documentPublicId}/accept`)
      .set('Origin', ORIGIN)
      .send({});
    expect(accept.status).toBe(201);
    const approve = await admin.agent
      .post(`/api/v1/admin/organizations/${org.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approve.status).toBe(201);
    return approve.body.organization as OrganizationManage;
  }

  it('issues unique campaign codes, blocks staff create, and redeems once', async () => {
    const owner = await signedInAt('cown');
    const member = await signedInAt('cmem');
    const staff = await signedInAt('cstf');
    const outsider = await signedInAt('cout', antalyaProvinceId, kepezDistrictId);
    const admin = await signedInAt('cadm');
    await makeSuperAdmin(admin.userId);

    const welcome = await member.agent.get('/api/v1/system-messages');
    expect(welcome.status).toBe(200);
    expect(welcome.headers['cache-control']).toContain('no-store');
    expect(
      welcome.body.messages.some((item: { templateKey: string }) => item.templateKey === 'welcome'),
    ).toBe(true);

    const org = await createActiveBusiness(owner, admin);
    const profilePublicId = org.profiles[0]!.publicId;

    const invited = await owner.agent
      .post(`/api/v1/organizations/${org.publicId}/invitations`)
      .set('Origin', ORIGIN)
      .send({ email: staff.email, role: 'staff' });
    expect(invited.status).toBe(201);
    const token = new URL(
      `http://example.test${invited.body.invitations[0].developmentAcceptUrl}`,
    ).searchParams.get('token');
    const acceptInvite = await staff.agent
      .post(`/api/v1/organization-invitations/${invited.body.invitations[0].publicId}/accept`)
      .set('Origin', ORIGIN)
      .send({ token });
    expect(acceptInvite.status).toBe(201);

    const staffCreate = await staff.agent
      .post('/api/v1/campaigns')
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: profilePublicId,
        title: 'Staff should not create',
        description: 'Staff cannot manage campaign settings.',
        benefitText: '%20 indirim',
        termsText: 'Yalnızca bir kez kullanılır.',
        category: 'food',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      });
    expect(staffCreate.status).toBe(403);

    const createdCampaign = await owner.agent
      .post('/api/v1/campaigns')
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: profilePublicId,
        title: 'Uye kahvesi',
        description: 'SosyoSpark uyelerine ozel kahve avantajı.',
        benefitText: 'Ucretsiz kahve',
        termsText: 'Tek kullanimlik kod. Personel dogrular.',
        category: 'beverage',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      });
    expect(createdCampaign.status).toBe(201);
    const campaignPublicId = createdCampaign.body.campaign.publicId as string;
    expect(createdCampaign.body.campaign.status).toBe('draft');

    const pngCover = await sharp({
      create: { width: 960, height: 640, channels: 3, background: { r: 28, g: 86, b: 62 } },
    })
      .png()
      .toBuffer();
    const imageUpload = await owner.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngCover);
    expect(imageUpload.status).toBe(201);
    expect(imageUpload.body.campaign.imageUrl).toBe(`/api/v1/campaigns/${campaignPublicId}/image`);
    expect(imageUpload.body.campaign).not.toHaveProperty('imageStorageKey');
    const stored = await created.db.sql<{ image_storage_key: string | null }[]>`
      select image_storage_key from promo_campaigns where public_id = ${campaignPublicId}
    `;
    expect(stored[0]?.image_storage_key).toMatch(/^promo-campaigns\/.+\.webp$/);
    const firstKey = stored[0]?.image_storage_key;
    const jpegCover = await sharp({
      create: { width: 800, height: 500, channels: 3, background: { r: 90, g: 40, b: 20 } },
    })
      .jpeg()
      .toBuffer();
    const replaceImage = await owner.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/jpeg')
      .send(jpegCover);
    expect(replaceImage.status).toBe(201);
    const replaced = await created.db.sql<{ image_storage_key: string | null }[]>`
      select image_storage_key from promo_campaigns where public_id = ${campaignPublicId}
    `;
    expect(replaced[0]?.image_storage_key).toMatch(/\.webp$/);
    expect(replaced[0]?.image_storage_key).not.toBe(firstKey);
    const mismatch = await owner.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(jpegCover);
    expect(mismatch.status).toBe(400);
    const invalidImage = await owner.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('not-an-image'));
    expect(invalidImage.status).toBe(400);

    const submitCampaign = await owner.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/submit`)
      .set('Origin', ORIGIN);
    expect(submitCampaign.status).toBe(201);
    expect(submitCampaign.body.campaign.status).toBe('pending_approval');

    const pending = await admin.agent.get('/api/v1/admin/campaigns/pending');
    expect(pending.status).toBe(200);
    expect(
      pending.body.campaigns.some(
        (item: { publicId: string }) => item.publicId === campaignPublicId,
      ),
    ).toBe(true);

    const approve = await admin.agent
      .post(`/api/v1/admin/campaigns/${campaignPublicId}/approve`)
      .set('Origin', ORIGIN);
    expect(approve.status).toBe(201);
    expect(approve.body.campaign.status).toBe('active');
    expect(approve.body.campaign.imageUrl).toBe(`/api/v1/campaigns/${campaignPublicId}/image`);

    const publicImage = await member.agent.get(`/api/v1/campaigns/${campaignPublicId}/image`);
    expect(publicImage.status).toBe(200);
    expect(String(publicImage.headers['content-type'])).toMatch(/image\/webp/i);

    const ownerInbox = await owner.agent.get('/api/v1/system-messages');
    expect(
      ownerInbox.body.messages.some(
        (item: { templateKey: string }) => item.templateKey === 'campaign_approved',
      ),
    ).toBe(true);

    const publicList = await member.agent.get('/api/v1/campaigns?limit=20');
    expect(publicList.status).toBe(200);
    expect(
      publicList.body.campaigns.some(
        (item: { publicId: string }) => item.publicId === campaignPublicId,
      ),
    ).toBe(true);

    const scopedOut = await outsider.agent.get('/api/v1/campaigns?limit=20');
    expect(
      scopedOut.body.campaigns.some(
        (item: { publicId: string }) => item.publicId === campaignPublicId,
      ),
    ).toBe(false);

    const join = await member.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/join`)
      .set('Origin', ORIGIN);
    expect(join.status).toBe(201);
    const code = join.body.participation.code as string;
    expect(code).toMatch(/^SPK-[A-HJ-NP-Z2-9]{6}$/);
    expect(join.body.participation.status).toBe('issued');

    const secondJoin = await member.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/join`)
      .set('Origin', ORIGIN);
    expect(secondJoin.status).toBe(201);
    expect(secondJoin.body.participation.code).toBe(code);

    const strangerLookup = await outsider.agent.get(`/api/v1/campaigns/redeem/${code}`);
    expect(strangerLookup.status).toBe(403);

    const lookup = await staff.agent.get(`/api/v1/campaigns/redeem/${code}`);
    expect(lookup.status).toBe(200);
    expect(lookup.body.participation.code).toBe(code);

    const redeem = await staff.agent
      .post('/api/v1/campaigns/redeem')
      .set('Origin', ORIGIN)
      .send({ code });
    expect(redeem.status).toBe(201);
    expect(redeem.body.participation.status).toBe('redeemed');

    const reuse = await owner.agent
      .post('/api/v1/campaigns/redeem')
      .set('Origin', ORIGIN)
      .send({ code });
    expect(reuse.status).toBe(409);

    const theme = await member.agent
      .patch('/api/v1/profile/me')
      .set('Origin', ORIGIN)
      .send({ themePreference: 'dark' });
    expect(theme.status).toBe(200);
    expect(theme.body.user.profile.themePreference).toBe('dark');

    const rail = await member.agent.get('/api/v1/ads/placement/rail');
    expect(rail.status).toBe(200);
    expect(Array.isArray(rail.body.ads)).toBe(true);
    expect(rail.body.ads.length).toBeLessThanOrEqual(2);
  });
});
