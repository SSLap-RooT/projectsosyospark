import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { dispatchCampaignPublications, seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { NotificationsService } from '../notifications/notifications.service.js';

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
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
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
        mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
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

  it('delivers mandatory reasoned decisions, preserves corrections and rolls a failed review back', async () => {
    const owner = await signedInAt('reviewown');
    const admin = await signedInAt('reviewadm');
    await makeSuperAdmin(admin.userId);
    const org = await createActiveBusiness(owner, admin);
    expect(
      (
        await owner.agent
          .patch('/api/v1/notifications/preferences')
          .set('Origin', ORIGIN)
          .send({ organizationUpdates: false })
      ).status,
    ).toBe(200);
    const draft = await owner.agent
      .post('/api/v1/campaigns')
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profiles[0]!.publicId,
        title: 'Düzeltilmesi gereken kampanya',
        description: 'Üyelere özel kampanya açıklaması.',
        benefitText: 'Yüzde yirmi indirim',
        termsText: 'Koşullar düzeltilecek.',
        category: 'services',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        endsAt: new Date(Date.now() + 172_800_000).toISOString(),
      });
    expect(draft.status).toBe(201);
    const id = draft.body.campaign.publicId as string;
    const submitted = await owner.agent
      .post(`/api/v1/campaigns/${id}/submit`)
      .set('Origin', ORIGIN);
    expect(submitted.status).toBe(201);
    const revision = submitted.body.campaign.revision as number;
    const missingReason = await admin.agent
      .post(`/api/v1/admin/campaigns/${id}/request-changes`)
      .set('Origin', ORIGIN)
      .send({ revision, reason: '   ' });
    expect(missingReason.status).toBe(400);

    const notifications = created.app.get(NotificationsService);
    const persist = notifications.createDecisionInTransaction.bind(notifications);
    const announce = vi.spyOn(notifications, 'announceCommitted');
    const failure = vi
      .spyOn(notifications, 'createDecisionInTransaction')
      .mockImplementationOnce(async (sql, params) => {
        await persist(sql, params);
        throw new Error('TEST_CAMPAIGN_NOTIFICATION_PERSISTENCE_FAILURE');
      });
    const reason = 'İndirimin hangi günlerde geçerli olduğunu açıklayın.';
    try {
      const failed = await admin.agent
        .post(`/api/v1/admin/campaigns/${id}/request-changes`)
        .set('Origin', ORIGIN)
        .send({ revision, reason });
      expect(failed.status).toBe(500);
      const [state] = await created.db.sql<
        {
          status: string;
          revision: number;
          rejection_reason: string | null;
          history_count: number;
          notification_count: number;
          message_count: number;
        }[]
      >`
        select c.status, c.revision, c.rejection_reason,
          (select count(*)::int from promo_campaign_status_history h where h.campaign_id = c.id and h.to_status = 'changes_requested') as history_count,
          (select count(*)::int from notifications n where n.entity_public_id = c.public_id) as notification_count,
          (select count(*)::int from system_messages m where m.entity_public_id = c.public_id) as message_count
        from promo_campaigns c where c.public_id = ${id}
      `;
      expect(state).toEqual({
        status: 'pending_approval',
        revision,
        rejection_reason: null,
        history_count: 0,
        notification_count: 0,
        message_count: 0,
      });
      expect(announce).not.toHaveBeenCalled();
    } finally {
      failure.mockRestore();
      announce.mockRestore();
    }

    const corrected = await admin.agent
      .post(`/api/v1/admin/campaigns/${id}/request-changes`)
      .set('Origin', ORIGIN)
      .send({ revision, reason: `  ${reason}  ` });
    expect(corrected.status).toBe(201);
    expect(corrected.body.campaign).toMatchObject({
      status: 'changes_requested',
      rejectionReason: reason,
    });
    const checkDecision = async (decision: string, expectedReason: string) => {
      const notices = await owner.agent.get('/api/v1/notifications');
      expect(notices.status).toBe(200);
      expect(
        notices.body.notifications.filter(
          (item: { entityPublicId: string; metadata: { reviewDecision?: string } }) =>
            item.entityPublicId === id && item.metadata.reviewDecision === decision,
        ),
      ).toEqual([
        expect.objectContaining({
          metadata: expect.objectContaining({
            reviewDecision: decision,
            reason: expectedReason,
            targetPath: `/kuruluslarim/${org.publicId}/kampanyalar`,
          }),
        }),
      ]);
      const inbox = await owner.agent.get('/api/v1/system-messages');
      expect(inbox.status).toBe(200);
      expect(inbox.body.messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            entityPublicId: id,
            body: expect.stringContaining(expectedReason),
            ctaPath: `/kuruluslarim/${org.publicId}/kampanyalar`,
          }),
        ]),
      );
    };
    await checkDecision('changes_requested', reason);
    const edited = await owner.agent
      .patch(`/api/v1/campaigns/${id}`)
      .set('Origin', ORIGIN)
      .send({ termsText: 'İndirim hafta içi geçerlidir, üye başına bir kez kullanılabilir.' });
    expect(edited.status).toBe(200);
    expect(edited.body.campaign).toMatchObject({
      status: 'changes_requested',
      rejectionReason: reason,
    });
    const resubmitted = await owner.agent
      .post(`/api/v1/campaigns/${id}/submit`)
      .set('Origin', ORIGIN);
    expect(resubmitted.status).toBe(201);
    expect(resubmitted.body.campaign).toMatchObject({
      status: 'pending_approval',
      rejectionReason: null,
    });
    const rejection = 'Kampanya koşulları işletmenin ilanıyla uyuşmuyor.';
    const rejected = await admin.agent
      .post(`/api/v1/admin/campaigns/${id}/reject`)
      .set('Origin', ORIGIN)
      .send({ revision: resubmitted.body.campaign.revision, reason: rejection });
    expect(rejected.status).toBe(201);
    expect(rejected.body.campaign).toMatchObject({
      status: 'rejected',
      rejectionReason: rejection,
    });
    await checkDecision('rejected', rejection);
  });

  it('lists approved past campaigns with stable pagination and scoped read-only details', async () => {
    const owner = await signedInAt('pastown');
    const admin = await signedInAt('pastadm');
    const member = await signedInAt('pastmem');
    const outsider = await signedInAt('pastout', antalyaProvinceId, kepezDistrictId);
    await makeSuperAdmin(admin.userId);
    const org = await createActiveBusiness(owner, admin);
    const prefix = randomUUID().slice(0, 24);
    const identifiers = Array.from(
      { length: 7 },
      (_, index) => `${prefix}${String(index + 1).padStart(12, '0')}`,
    );
    for (const [index, publicId] of identifiers.entries()) {
      const status =
        index === 3 ? 'draft' : index === 5 ? 'cancelled' : index === 6 ? 'active' : 'expired';
      const approved = index !== 3 && index !== 4;
      await created.db.sql`
        insert into promo_campaigns(public_id, organization_id, organization_profile_id, created_by_user_id, title, description, benefit_text, terms_text, category, province_id, district_id, starts_at, ends_at, status, approved_at, approved_by_user_id)
        select ${publicId}, o.id, op.id, ${owner.userId}, ${`Past campaign ${index}`}, 'Reviewed local offer', 'One coffee', 'Members only', 'beverage', ${antalyaProvinceId}, ${muratpasaDistrictId},
          now() - interval '10 days', now() + ${index === 6 ? 1 : -(index + 1)} * interval '1 day', ${status},
          case when ${approved} then now() - interval '11 days' end, case when ${approved} then ${admin.userId}::uuid end
        from organizations o join organization_profiles op on op.organization_id = o.id where o.public_id = ${org.publicId}
      `;
    }
    const managed = await owner.agent.get('/api/v1/campaigns/manage').query({
      organizationPublicId: org.publicId,
      profile: org.profiles[0]!.publicId,
      active: '1',
    });
    expect(managed.status).toBe(200);
    expect(managed.body.activeCount).toBe(1);
    expect(managed.body.campaigns).toMatchObject([{ publicId: identifiers[6], expiredCount: 0 }]);
    expect(
      (
        await member.agent
          .get('/api/v1/campaigns/manage')
          .query({ organizationPublicId: org.publicId, profile: org.profiles[0]!.publicId })
      ).status,
    ).toBe(403);
    const query = { period: 'past', limit: 2, organizationSlug: org.profiles[0]!.slug };
    const first = await member.agent.get('/api/v1/campaigns').query(query);
    expect(first.status).toBe(200);
    expect(first.body.campaigns.map((row: { publicId: string }) => row.publicId)).toEqual(
      identifiers.slice(0, 2),
    );
    const second = await member.agent
      .get('/api/v1/campaigns')
      .query({ ...query, cursor: first.body.nextCursor });
    expect(second.status).toBe(200);
    expect(second.body.campaigns.map((row: { publicId: string }) => row.publicId)).toEqual([
      identifiers[2],
    ]);
    expect(second.body.nextCursor).toBeNull();
    const active = await member.agent
      .get('/api/v1/campaigns')
      .query({ organizationSlug: org.profiles[0]!.slug });
    expect(active.body.campaigns.map((row: { publicId: string }) => row.publicId)).toEqual([
      identifiers[6],
    ]);
    const detail = await member.agent.get(`/api/v1/campaigns/${identifiers[0]}`);
    expect(detail.status).toBe(200);
    expect(detail.body.campaign.status).toBe('expired');
    expect(
      (await member.agent.post(`/api/v1/campaigns/${identifiers[0]}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(404);
    expect((await member.agent.get(`/api/v1/campaigns/${identifiers[4]}`)).status).toBe(404);
    expect((await outsider.agent.get(`/api/v1/campaigns/${identifiers[0]}`)).status).toBe(404);
    const foreign = await outsider.agent.get('/api/v1/campaigns').query({ ...query, limit: 50 });
    expect(foreign.body.campaigns).toEqual([]);
    expect(
      (await outsider.agent.get('/api/v1/campaigns').query({ ...query, cursor: identifiers[0] }))
        .status,
    ).toBe(400);
  });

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
    const followed = await member.agent
      .post(`/api/v1/organizations/${org.profiles[0]!.slug}/follow`)
      .set('Origin', ORIGIN);
    expect(followed.status).toBe(201);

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
    expect(invalidImage.status).toBe(415);
    expect(invalidImage.body.code).toBe('UPLOAD_FILE_TYPE_FORBIDDEN');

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
      .set('Origin', ORIGIN)
      .send({ revision: submitCampaign.body.campaign.revision });
    expect(approve.status).toBe(201);
    expect(approve.body.campaign.status).toBe('active');
    expect(approve.body.campaign.imageUrl).toBe(`/api/v1/campaigns/${campaignPublicId}/image`);
    const campaignNotifications = await member.agent.get('/api/v1/notifications');
    expect(
      campaignNotifications.body.notifications.filter(
        (item: { type: string; entityPublicId: string }) =>
          item.type === 'organization_campaign' && item.entityPublicId === campaignPublicId,
      ),
    ).toHaveLength(1);
    await dispatchCampaignPublications(created.db.sql);
    const repeatedNotifications = await member.agent.get('/api/v1/notifications');
    expect(
      repeatedNotifications.body.notifications.filter(
        (item: { entityPublicId: string }) => item.entityPublicId === campaignPublicId,
      ),
    ).toHaveLength(1);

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

    const originalTerms = join.body.participation;
    await expect(created.db.sql`
      update promo_campaign_participations set benefit_text = 'Degistirilmis hak'
      where public_id = ${originalTerms.publicId}
    `).rejects.toMatchObject({ message: 'CAMPAIGN_PARTICIPATION_TERMS_IMMUTABLE' });
    await expect(created.db.sql`
      update promo_campaign_participations set expires_at = expires_at - interval '1 day'
      where public_id = ${originalTerms.publicId}
    `).rejects.toMatchObject({ message: 'CAMPAIGN_PARTICIPATION_TERMS_IMMUTABLE' });
    const edited = await owner.agent
      .patch(`/api/v1/campaigns/${campaignPublicId}`)
      .set('Origin', ORIGIN)
      .send({
        title: 'Yeni kahve kampanyasi',
        benefitText: 'Yuzde on indirim',
        termsText: 'Yeni katilimlarda hafta ici gecerlidir.',
        endsAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      });
    expect(edited.status).toBe(200);
    expect(edited.body.campaign.status).toBe('pending_approval');
    const blockedJoin = await owner.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/join`)
      .set('Origin', ORIGIN);
    expect(blockedJoin.status).toBe(404);
    const preserved = await member.agent.get('/api/v1/campaigns/mine');
    expect(
      preserved.body.participations.find((item: { code: string }) => item.code === code),
    ).toMatchObject({
      campaignTitle: originalTerms.campaignTitle,
      benefitText: originalTerms.benefitText,
      termsText: originalTerms.termsText,
      expiresAt: originalTerms.expiresAt,
    });
    const staleApproval = await admin.agent
      .post(`/api/v1/admin/campaigns/${campaignPublicId}/approve`)
      .set('Origin', ORIGIN)
      .send({ revision: submitCampaign.body.campaign.revision });
    expect(staleApproval.status).toBe(409);
    expect(staleApproval.body.code).toBe('CAMPAIGN_CHANGED');

    const oldCodeLookup = await staff.agent.get(`/api/v1/campaigns/redeem/${code}`);
    expect(oldCodeLookup.body.participation).toMatchObject({
      benefitText: originalTerms.benefitText,
      termsText: originalTerms.termsText,
      expiresAt: originalTerms.expiresAt,
    });

    const redeem = await staff.agent
      .post('/api/v1/campaigns/redeem')
      .set('Origin', ORIGIN)
      .send({ code });
    expect(redeem.status).toBe(201);
    expect(redeem.body.participation.status).toBe('redeemed');

    const reapproved = await admin.agent
      .post(`/api/v1/admin/campaigns/${campaignPublicId}/approve`)
      .set('Origin', ORIGIN)
      .send({ revision: edited.body.campaign.revision });
    expect(reapproved.status).toBe(201);
    const reapprovalNotifications = await member.agent.get('/api/v1/notifications');
    expect(
      reapprovalNotifications.body.notifications.filter(
        (item: { entityPublicId: string }) => item.entityPublicId === campaignPublicId,
      ),
    ).toHaveLength(1);
    const newJoin = await owner.agent
      .post(`/api/v1/campaigns/${campaignPublicId}/join`)
      .set('Origin', ORIGIN);
    expect(newJoin.status).toBe(201);
    expect(newJoin.body.participation).toMatchObject({
      campaignTitle: 'Yeni kahve kampanyasi',
      benefitText: 'Yuzde on indirim',
      termsText: 'Yeni katilimlarda hafta ici gecerlidir.',
      expiresAt: edited.body.campaign.endsAt,
    });
    expect(newJoin.body.participation.code).not.toBe(code);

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

  it('preserves terms for participation inserts from the previous release during rollout and rollback', async () => {
    const owner = await signedInAt('legacyown');
    const member = await signedInAt('legacymem');
    const admin = await signedInAt('legacyadm');
    await makeSuperAdmin(admin.userId);
    const org = await createActiveBusiness(owner, admin);
    const endsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const draft = await owner.agent
      .post('/api/v1/campaigns')
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profiles[0]!.publicId,
        title: 'Geçiş kampanyası',
        description: 'Eski ve yeni sürüm için katılım koşulları.',
        benefitText: 'Bir kahve ücretsiz',
        termsText: 'Katılım anındaki koşullar geçerlidir.',
        category: 'beverage',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt,
      });
    expect(draft.status).toBe(201);
    const id = draft.body.campaign.publicId as string;
    const submitted = await owner.agent
      .post(`/api/v1/campaigns/${id}/submit`)
      .set('Origin', ORIGIN);
    expect(submitted.status).toBe(201);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/campaigns/${id}/approve`)
          .set('Origin', ORIGIN)
          .send({ revision: submitted.body.campaign.revision })
      ).status,
    ).toBe(201);

    const [legacy] = await created.db.sql<{ public_id: string }[]>`
      insert into promo_campaign_participations (campaign_id, user_id, code, status, expires_at)
      select id, ${member.userId}, 'SPK-LGCYAA', 'issued', ends_at
      from promo_campaigns where public_id = ${id}
      returning public_id
    `;
    expect(legacy).toBeDefined();
    const participation = await member.agent.get('/api/v1/campaigns/mine');
    expect(participation.status).toBe(200);
    const original = participation.body.participations.find(
      (item: { publicId: string }) => item.publicId === legacy!.public_id,
    );
    expect(original).toMatchObject({
      campaignTitle: 'Geçiş kampanyası',
      benefitText: 'Bir kahve ücretsiz',
      termsText: 'Katılım anındaki koşullar geçerlidir.',
      expiresAt: endsAt,
    });
    expect(
      (
        await owner.agent
          .patch(`/api/v1/campaigns/${id}`)
          .set('Origin', ORIGIN)
          .send({ benefitText: 'Yeni katılımcıya yüzde on indirim' })
      ).status,
    ).toBe(200);
    const preserved = await member.agent.get('/api/v1/campaigns/mine');
    expect(
      preserved.body.participations.find(
        (item: { publicId: string }) => item.publicId === legacy!.public_id,
      ),
    ).toMatchObject({
      campaignTitle: original.campaignTitle,
      benefitText: original.benefitText,
      termsText: original.termsText,
      expiresAt: original.expiresAt,
    });
    await expect(created.db.sql`
      update promo_campaign_participations set terms_text = 'Changed after issue'
      where public_id = ${legacy!.public_id}
    `).rejects.toMatchObject({ message: 'CAMPAIGN_PARTICIPATION_TERMS_IMMUTABLE' });
    const redeemed = await owner.agent
      .post('/api/v1/campaigns/redeem')
      .set('Origin', ORIGIN)
      .send({ code: 'SPK-LGCYAA' });
    expect(redeemed.status).toBe(201);
    expect(redeemed.body.participation.status).toBe('redeemed');
  });

  it('publishes scheduled campaigns once, respects preferences, and keeps concurrent edits pending', async () => {
    const owner = await signedInAt('schedown');
    const follower = await signedInAt('schedfol');
    const muted = await signedInAt('schedmut');
    const admin = await signedInAt('schedadm');
    await makeSuperAdmin(admin.userId);
    const org = await createActiveBusiness(owner, admin);
    for (const actor of [follower, muted]) {
      expect(
        (
          await actor.agent
            .post(`/api/v1/organizations/${org.profiles[0]!.slug}/follow`)
            .set('Origin', ORIGIN)
        ).status,
      ).toBe(201);
    }
    expect(
      (
        await muted.agent
          .patch('/api/v1/notifications/preferences')
          .set('Origin', ORIGIN)
          .send({ organizationUpdates: false })
      ).status,
    ).toBe(200);
    const draft = await owner.agent
      .post('/api/v1/campaigns')
      .set('Origin', ORIGIN)
      .send({
        organizationProfilePublicId: org.profiles[0]!.publicId,
        title: 'Yarın başlayacak kampanya',
        description: 'Zamanlanmış kampanya açıklaması.',
        benefitText: 'Yüzde yirmi indirim',
        termsText: 'Bir defa kullanılabilir.',
        category: 'services',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        endsAt: new Date(Date.now() + 172_800_000).toISOString(),
      });
    expect(draft.status).toBe(201);
    const id = draft.body.campaign.publicId as string;
    const submitted = await owner.agent
      .post(`/api/v1/campaigns/${id}/submit`)
      .set('Origin', ORIGIN);
    expect(submitted.status).toBe(201);
    const approved = await admin.agent
      .post(`/api/v1/admin/campaigns/${id}/approve`)
      .set('Origin', ORIGIN)
      .send({ revision: submitted.body.campaign.revision });
    expect(approved.status).toBe(201);
    expect(approved.body.campaign.status).toBe('approved');
    const notificationsFor = async (actor: SignedInUser) => {
      const response = await actor.agent.get('/api/v1/notifications');
      expect(response.status).toBe(200);
      return response.body.notifications.filter(
        (item: { entityPublicId: string }) => item.entityPublicId === id,
      );
    };
    expect(await notificationsFor(follower)).toHaveLength(0);
    await created.db
      .sql`update promo_campaigns set starts_at = now() - interval '1 minute' where public_id = ${id}`;
    await Promise.all([
      dispatchCampaignPublications(created.db.sql),
      dispatchCampaignPublications(created.db.sql),
    ]);
    const [active] = await created.db.sql<
      { status: string }[]
    >`select status from promo_campaigns where public_id = ${id}`;
    expect(active?.status).toBe('active');
    expect(await notificationsFor(follower)).toHaveLength(1);
    expect(await notificationsFor(muted)).toHaveLength(0);
    const [history] = await created.db.sql<{ count: number }[]>`
      select count(*)::int as count from promo_campaign_status_history h
      join promo_campaigns c on c.id = h.campaign_id
      where c.public_id = ${id} and h.reason = 'scheduled_start'
    `;
    expect(history?.count).toBe(1);
    const edited = await owner.agent
      .patch(`/api/v1/campaigns/${id}`)
      .set('Origin', ORIGIN)
      .send({ title: 'İncelenecek kampanya' });
    expect(edited.status).toBe(200);
    const [review, edit] = await Promise.all([
      admin.agent
        .post(`/api/v1/admin/campaigns/${id}/approve`)
        .set('Origin', ORIGIN)
        .send({ revision: edited.body.campaign.revision }),
      owner.agent
        .patch(`/api/v1/campaigns/${id}`)
        .set('Origin', ORIGIN)
        .send({ benefitText: 'Yeni koşullarla yüzde otuz indirim' }),
    ]);
    expect([201, 409]).toContain(review.status);
    expect([200, 409]).toContain(edit.status);
    expect(review.status === 201 || edit.status === 200).toBe(true);
    const [current] = await created.db.sql<{ status: string; benefit_text: string }[]>`
      select status, benefit_text from promo_campaigns where public_id = ${id}
    `;
    if (edit.status === 200) {
      expect(current).toMatchObject({
        status: 'pending_approval',
        benefit_text: 'Yeni koşullarla yüzde otuz indirim',
      });
      expect(
        (await follower.agent.post(`/api/v1/campaigns/${id}/join`).set('Origin', ORIGIN)).status,
      ).toBe(404);
    } else {
      expect(current).toMatchObject({ status: 'active', benefit_text: 'Yüzde yirmi indirim' });
    }
    expect(await notificationsFor(follower)).toHaveLength(1);
  });
});
