import { registerMember } from './auth/test-register-member.js';
import { groupInterestFixture } from './groups/test-group-interests.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from './create-app.js';
import { grantEventPosting } from './posts/test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p15${randomUUID().slice(0, 8)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = {
  agent: Agent;
  userId: string;
  username: string;
  email: string;
  password: string;
  eventPublicId?: string;
};
type PostSummary = { publicId: string; body: string | null };
type SanctionSummary = { publicId: string; status: string };

let userCounter = 0;
let groupCounter = 0;
let orgCounter = 0;
let eventCounter = 0;

function nextUser(prefix: string) {
  userCounter += 1;
  const id = `${prefix}${RUN_ID}${userCounter}`.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
  return {
    email: `${id.toLowerCase()}@example.com`,
    password: 'ValidPass12',
    username: id.toLowerCase(),
    firstName: 'Phase',
    lastName: 'Fifteen',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function groupBody() {
  groupCounter += 1;
  return {
    name: `Phase 15 Group ${RUN_ID} ${groupCounter}`,
    description: 'Phase 15 moderation enforcement group',
    categorySlug: 'local-life',
    scope: 'district',
  };
}

function eventBody() {
  eventCounter += 1;
  const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + eventCounter * 60_000);
  const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
  const registrationDeadline = new Date(startsAt.getTime() - 60 * 60 * 1000);
  return {
    title: `Phase 15 Event ${RUN_ID} ${eventCounter}`,
    description: 'Phase 15 moderation enforcement event',
    categorySlug: 'community',
    organizerType: 'user',
    scope: 'district',
    capacity: 10,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    registrationDeadline: registrationDeadline.toISOString(),
    venueName: 'Integration Hall',
    addressText: 'Integration Street',
    mapsUrl: null,
    publicParticipantList: true,
  };
}

describe('API Phase 15 admin moderation integration', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let kepezDistrictId: string;
  let izmirProvinceId: string;
  let konakDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '5000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '5000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '5000',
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
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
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
      email: body.email,
      password: body.password,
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

  async function createPost(user: SignedInUser, body = 'phase 15 post'): Promise<PostSummary> {
    const response = await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body,
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: user.eventPublicId,
      showInFeed: true,
    });
    expect(response.status).toBe(201);
    return response.body.post as PostSummary;
  }

  async function issueSanction(
    admin: SignedInUser,
    target: SignedInUser,
    input: {
      sanctionType: 'warning' | 'temporary_restriction' | 'suspension' | 'permanent_closure';
      restrictionScope?: string | null;
      expiresAt?: string | null;
      adminNote?: string;
    },
  ): Promise<SanctionSummary> {
    const response = await admin.agent
      .post('/api/v1/admin/moderation/sanctions')
      .set('Origin', ORIGIN)
      .send({
        targetUserPublicId: target.userId,
        sanctionType: input.sanctionType,
        restrictionScope: input.restrictionScope ?? null,
        reasonCode: 'spam',
        adminNote: input.adminNote ?? `Phase 15 ${input.sanctionType}`,
        ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
      });
    expect(response.status).toBe(201);
    expect(JSON.stringify(response.body)).not.toContain('password');
    expect(JSON.stringify(response.body)).not.toContain('tokenHash');
    return response.body.sanction as SanctionSummary;
  }

  async function expectAudit(action: string) {
    const rows = await created.db.sql<{ count: number }[]>`
      select count(*)::int as count from admin_audit_events where action = ${action}
    `;
    expect(rows[0]?.count ?? 0).toBeGreaterThan(0);
  }

  it('allows regional sanctions for other local users and rejects self-sanctions or targets outside the region', async () => {
    const local = await signedInAt('sanlocal');
    const neighbor = await signedInAt('sanneigh', antalyaProvinceId, kepezDistrictId);
    const elsewhere = await signedInAt('sanother', izmirProvinceId, konakDistrictId);
    for (const role of ['province_admin', 'district_admin', 'super_admin'] as const) {
      const actor = await signedInAt(`san${role}`);
      await makePlatformRole({
        userId: actor.userId,
        role,
        provinceId: role === 'super_admin' ? null : antalyaProvinceId,
        districtId: role === 'district_admin' ? muratpasaDistrictId : null,
      });
      await issueSanction(actor, local, { sanctionType: 'warning' });
      const self = await actor.agent
        .post('/api/v1/admin/moderation/sanctions')
        .set('Origin', ORIGIN)
        .send({
          targetUserPublicId: actor.userId,
          sanctionType: 'warning',
          reasonCode: 'other',
          adminNote: 'Self test',
        });
      expect(self.status).toBe(403);
      expect(self.body.code).toBe('SANCTION_SELF_FORBIDDEN');
      const outside = await actor.agent
        .post('/api/v1/admin/moderation/sanctions')
        .set('Origin', ORIGIN)
        .send({
          targetUserPublicId: (role === 'district_admin' ? neighbor : elsewhere).userId,
          sanctionType: 'warning',
          reasonCode: 'other',
          adminNote: 'Scope test',
        });
      expect(outside.status).toBe(role === 'super_admin' ? 201 : 404);
    }
  });

  it('enforces admin API scope for standard, district, province and super admins', async () => {
    const standard = await signedInAt('scopeuser');
    const owner = await signedInAt('scopeown');
    const otherDistrict = await signedInAt('scopekep', antalyaProvinceId, kepezDistrictId);
    const otherProvince = await signedInAt('scopeizm', izmirProvinceId, konakDistrictId);
    const districtAdmin = await signedInAt('scopeda');
    await makePlatformRole({
      userId: districtAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const provinceAdmin = await signedInAt('scopepa');
    await makePlatformRole({
      userId: provinceAdmin.userId,
      role: 'province_admin',
      provinceId: antalyaProvinceId,
    });
    const superAdmin = await signedInAt('scopesa');
    await makePlatformRole({ userId: superAdmin.userId, role: 'super_admin' });

    const denied = await standard.agent.get('/api/v1/admin/dashboard');
    expect(denied.status).toBe(403);
    expect(denied.headers['cache-control']).toContain('no-store');

    expect((await districtAdmin.agent.get(`/api/v1/admin/users/${owner.userId}`)).status).toBe(200);
    expect(
      (await districtAdmin.agent.get(`/api/v1/admin/users/${otherDistrict.userId}`)).status,
    ).toBe(404);
    expect(
      (await provinceAdmin.agent.get(`/api/v1/admin/users/${otherDistrict.userId}`)).status,
    ).toBe(200);
    expect(
      (await provinceAdmin.agent.get(`/api/v1/admin/users/${otherProvince.userId}`)).status,
    ).toBe(404);
    expect((await superAdmin.agent.get(`/api/v1/admin/users/${otherProvince.userId}`)).status).toBe(
      200,
    );
  });

  it('handles reports, admin moderation transitions, duplicate protection and audit history', async () => {
    const reporter = await signedInAt('reporter');
    const author = await signedInAt('author');
    const izmirAuthor = await signedInAt('izauthor', izmirProvinceId, konakDistrictId);
    const admin = await signedInAt('reportadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const post = await createPost(author, 'reportable phase 15 post');
    const izmirPost = await createPost(izmirAuthor, 'inaccessible phase 15 post');

    const createdReport = await reporter.agent.post('/api/v1/reports').set('Origin', ORIGIN).send({
      targetType: 'post',
      targetPublicId: post.publicId,
      reasonCode: 'spam',
      description: 'duplicate report protection target',
    });
    expect(createdReport.status).toBe(201);
    expect(createdReport.headers['cache-control']).toContain('no-store');
    expect(JSON.stringify(createdReport.body)).not.toContain('passwordHash');
    const reportPublicId = createdReport.body.report.publicId as string;

    const duplicate = await reporter.agent
      .post('/api/v1/reports')
      .set('Origin', ORIGIN)
      .send({ targetType: 'post', targetPublicId: post.publicId, reasonCode: 'spam' });
    expect(duplicate.status).toBe(409);

    const inaccessible = await reporter.agent
      .post('/api/v1/reports')
      .set('Origin', ORIGIN)
      .send({ targetType: 'post', targetPublicId: izmirPost.publicId, reasonCode: 'spam' });
    expect(inaccessible.status).toBe(404);

    const mine = await reporter.agent.get('/api/v1/reports/mine');
    expect(mine.status).toBe(200);
    expect(
      mine.body.reports.some((item: { publicId: string }) => item.publicId === reportPublicId),
    ).toBe(true);

    const list = await admin.agent.get('/api/v1/admin/moderation/reports');
    expect(list.status).toBe(200);
    expect(
      list.body.reports.some((item: { publicId: string }) => item.publicId === reportPublicId),
    ).toBe(true);
    const detail = await admin.agent.get(`/api/v1/admin/moderation/reports/${reportPublicId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.report.targetSummary).toContain('reportable');

    const assigned = await admin.agent
      .post(`/api/v1/admin/moderation/reports/${reportPublicId}/assign`)
      .set('Origin', ORIGIN);
    expect(assigned.status).toBe(201);
    expect(assigned.body.report.status).toBe('reviewing');
    const resolutionNote = 'Paylaşım spam içerdiği için topluluk kuralları gereği kaldırıldı.';
    const resolved = await admin.agent
      .post(`/api/v1/admin/moderation/reports/${reportPublicId}/resolve`)
      .set('Origin', ORIGIN)
      .send({ action: 'remove_post', resolutionNote });
    expect(resolved.status).toBe(201);
    expect(resolved.body.report.status).toBe('resolved');

    const [removedPost] = await created.db.sql`
      select status, deleted_at from posts where public_id = ${post.publicId}
    `;
    expect(removedPost!.status).toBe('deleted');
    expect(removedPost!.deleted_at).not.toBeNull();
    expect((await reporter.agent.get(`/api/v1/posts/${post.publicId}`)).status).toBe(404);

    const notices = await created.db.sql<{ recipient_user_id: string; body: string }[]>`
      select recipient_user_id, body from system_messages where entity_public_id = ${reportPublicId}
    `;
    expect(notices).toHaveLength(2);
    expect(notices.map((notice) => notice.recipient_user_id).sort()).toEqual(
      [reporter.userId, author.userId].sort(),
    );
    for (const notice of notices) {
      expect(notice.body).toContain(resolutionNote);
      expect(notice.body).toContain('Sonuç: Paylaşım kaldırılmış durumda; yayında gösterilmiyor.');
      expect(notice.body).toContain(reportPublicId);
      expect(notice.body).toContain(
        notice.recipient_user_id === reporter.userId
          ? 'İlettiğiniz şikâyet incelendi.'
          : 'Hakkınızda iletilen şikâyet incelendi.',
      );
    }
    const repeated = await admin.agent
      .post(`/api/v1/admin/moderation/reports/${reportPublicId}/resolve`)
      .set('Origin', ORIGIN)
      .send({ action: 'remove_post', resolutionNote });
    expect(repeated.status).toBe(409);
    expect(
      await created.db
        .sql`select id from system_messages where entity_public_id = ${reportPublicId}`,
    ).toHaveLength(2);

    const dismissTarget = await createPost(author, 'dismiss phase 15 post');
    const dismissReport = await reporter.agent
      .post('/api/v1/reports')
      .set('Origin', ORIGIN)
      .send({ targetType: 'post', targetPublicId: dismissTarget.publicId, reasonCode: 'other' });
    const dismissed = await admin.agent
      .post(`/api/v1/admin/moderation/reports/${dismissReport.body.report.publicId}/dismiss`)
      .set('Origin', ORIGIN)
      .send({ resolutionCode: 'no_violation' });
    expect(dismissed.status).toBe(201);
    expect(dismissed.body.report.status).toBe('dismissed');

    const history = await created.db.sql<{ action: string; to_status: string }[]>`
      select h.action, h.to_status::text
      from moderation_report_history h
      join moderation_reports r on r.id = h.report_id
      where r.public_id = ${reportPublicId}
      order by h.created_at asc
    `;
    expect(history.map((item) => item.action)).toEqual(
      expect.arrayContaining(['create', 'assign', 'remove_post']),
    );
    await expectAudit('report.remove_post');
  });

  it('enforces sanctions, suspension, permanent closure, appeals and audit', async () => {
    const admin = await signedInAt('sanadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });

    const warned = await signedInAt('warned');
    const warning = await issueSanction(admin, warned, { sanctionType: 'warning' });
    expect(warning.status).toBe('active');

    const postingUser = await signedInAt('postban');
    const postingSanction = await issueSanction(admin, postingUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'posting',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const deniedPost = await postingUser.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body: 'blocked',
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: postingUser.eventPublicId,
      showInFeed: true,
    });
    expect(deniedPost.status).toBe(403);
    await created.db.sql`
      update moderation_sanctions
      set starts_at = now() - interval '2 minutes',
          expires_at = now() - interval '1 minute'
      where public_id = ${postingSanction.publicId}
    `;
    expect((await createPost(postingUser, 'restored after expiry')).body).toContain('restored');

    const commentUser = await signedInAt('commentban');
    const commentTarget = await createPost(warned, 'comment target');
    await issueSanction(admin, commentUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'commenting',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const deniedComment = await commentUser.agent
      .post(`/api/v1/posts/${commentTarget.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'blocked comment' });
    expect(deniedComment.status).toBe(403);

    const groupUser = await signedInAt('groupban');
    await issueSanction(admin, groupUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'group_creation',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const deniedGroup = await groupUser.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({ ...groupBody(), ...(await groupInterestFixture(created)) });
    expect(deniedGroup.status).toBe(403);

    const eventUser = await signedInAt('eventban');
    await issueSanction(admin, eventUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'event_creation',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const deniedEvent = await eventUser.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody());
    expect(deniedEvent.status).toBe(403);

    const orgUser = await signedInAt('orgban');
    await issueSanction(admin, orgUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'organization_actions',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    orgCounter += 1;
    const deniedOrg = await orgUser.agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .send({
        type: 'business',
        mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
        legalName: `Phase 15 Org ${RUN_ID} ${orgCounter} Legal`,
        registrationNumber: `P15-${RUN_ID}-${orgCounter}`,
        taxNumber: `99${orgCounter}001`,
        displayName: `Phase 15 Org ${RUN_ID} ${orgCounter}`,
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(deniedOrg.status).toBe(403);

    const appealUser = await signedInAt('appealuser');
    const appealSanction = await issueSanction(admin, appealUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'posting',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const appeal = await appealUser.agent.post('/api/v1/appeals').set('Origin', ORIGIN).send({
      sanctionPublicId: appealSanction.publicId,
      message: 'Please review this restriction.',
    });
    expect(appeal.status).toBe(201);
    const duplicateAppeal = await appealUser.agent
      .post('/api/v1/appeals')
      .set('Origin', ORIGIN)
      .send({
        sanctionPublicId: appealSanction.publicId,
        message: 'Please review this restriction.',
      });
    expect(duplicateAppeal.status).toBe(409);
    const approved = await admin.agent
      .post(`/api/v1/admin/moderation/appeals/${appeal.body.appeal.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({ reviewNote: 'approved' });
    expect(approved.status).toBe(201);
    expect(approved.body.appeal.status).toBe('approved');
    const revokedRows = await created.db.sql<{ status: string }[]>`
      select status::text from moderation_sanctions where public_id = ${appealSanction.publicId}
    `;
    expect(revokedRows[0]?.status).toBe('revoked');

    const rejectUser = await signedInAt('rejectappeal');
    const rejectSanction = await issueSanction(admin, rejectUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'posting',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const rejectedAppeal = await rejectUser.agent
      .post('/api/v1/appeals')
      .set('Origin', ORIGIN)
      .send({ sanctionPublicId: rejectSanction.publicId, message: 'Please review this too.' });
    const rejected = await admin.agent
      .post(`/api/v1/admin/moderation/appeals/${rejectedAppeal.body.appeal.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reviewNote: 'rejected' });
    expect(rejected.status).toBe(201);
    expect(rejected.body.appeal.status).toBe('rejected');

    const foreignAppeal = await warned.agent
      .post('/api/v1/appeals')
      .set('Origin', ORIGIN)
      .send({ sanctionPublicId: rejectSanction.publicId, message: 'Not my sanction appeal.' });
    expect(foreignAppeal.status).toBe(404);

    const revokeUser = await signedInAt('revokeuser');
    const revokeSanction = await issueSanction(admin, revokeUser, {
      sanctionType: 'temporary_restriction',
      restrictionScope: 'posting',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const revoked = await admin.agent
      .post(`/api/v1/admin/moderation/sanctions/${revokeSanction.publicId}/revoke`)
      .set('Origin', ORIGIN)
      .send({ reason: 'manual revoke' });
    expect(revoked.status).toBe(201);
    expect(revoked.body.sanction.status).toBe('revoked');

    const suspended = await signedInAt('suspended');
    await issueSanction(admin, suspended, { sanctionType: 'suspension' });
    const suspendedSession = await suspended.agent.get('/api/v1/auth/session');
    expect(suspendedSession.status).toBe(401);

    const closed = await signedInAt('closed');
    await issueSanction(admin, closed, { sanctionType: 'permanent_closure' });
    const closedSession = await closed.agent.get('/api/v1/auth/session');
    expect(closedSession.status).toBe(401);
    const loginAfterClosure = await request(created.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: closed.email, password: closed.password });
    expect(loginAfterClosure.status).toBe(403);

    await expectAudit('sanction.issue');
    await expectAudit('sanction.revoke');
    await expectAudit('appeal.approved');
    await expectAudit('appeal.rejected');

    const audit = await admin.agent.get('/api/v1/admin/audit');
    expect(audit.status).toBe(200);
    expect(JSON.stringify(audit.body)).not.toContain('passwordHash');
    expect(JSON.stringify(audit.body)).not.toContain('tokenHash');
  });
});
