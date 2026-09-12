import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `gov${randomUUID().slice(0, 8)}`;

type Agent = ReturnType<typeof request.agent>;
interface SignedInUser {
  agent: Agent;
  userId: string;
  username: string;
}

let userCounter = 0;

function nextUser(prefix: string) {
  userCounter += 1;
  const id = `${prefix}${RUN_ID}${userCounter}`.replace(/[^a-z0-9]/gi, '').slice(0, 24);
  return {
    email: `${id}@example.com`,
    password: 'ValidPass12',
    username: id,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

describe('API community governance', () => {
  let created: CreatedApi;
  let antalyaProvinceId = '';
  let muratpasaDistrictId = '';
  let kepezDistrictId = '';
  let izmirProvinceId = '';
  let konakDistrictId = '';

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '2000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '2000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '2000',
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
      if (row.province_slug === 'antalya' && row.district_slug === 'muratpasa') {
        antalyaProvinceId = row.province_id;
        muratpasaDistrictId = row.district_id;
      }
      if (row.province_slug === 'antalya' && row.district_slug === 'kepez') {
        kepezDistrictId = row.district_id;
      }
      if (row.province_slug === 'izmir') {
        izmirProvinceId = row.province_id;
        konakDistrictId = row.district_id;
      }
    }
  });

  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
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
    expect(
      (
        await agent
          .post('/api/v1/profile/location')
          .set('Origin', ORIGIN)
          .send({ provinceId, districtId })
      ).status,
    ).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function makeSuperAdmin(userId: string) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${userId}, 'super_admin', null, null)
    `;
  }

  it('lets members apply, blocks self-assign and duplicates, and scopes approved roles', async () => {
    const admin = await signedInAt('gadm');
    await makeSuperAdmin(admin.userId);
    const member = await signedInAt('gmem');
    const otherGroupOwner = await signedInAt('gown');
    const kepezMember = await signedInAt('gkep', antalyaProvinceId, kepezDistrictId);
    const izmirMember = await signedInAt('giz', izmirProvinceId, konakDistrictId);

    const group = await member.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: `Gov Group ${RUN_ID}`,
        description: 'Group used for representative application tests',
        categorySlug: 'local-life',
        scope: 'district',
      });
    expect(group.status).toBe(201);
    const groupSlug = group.body.group.slug as string;
    expect(
      (await member.agent.post(`/api/v1/groups/${groupSlug}/submit`).set('Origin', ORIGIN)).status,
    ).toBe(201);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/groups/${group.body.group.publicId}/approve`)
          .set('Origin', ORIGIN)
          .send({})
      ).status,
    ).toBe(201);

    const otherGroup = await otherGroupOwner.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: `Other Group ${RUN_ID}`,
        description: 'Second group for isolation checks',
        categorySlug: 'local-life',
        scope: 'district',
      });
    expect(otherGroup.status).toBe(201);
    expect(
      (
        await otherGroupOwner.agent
          .post(`/api/v1/groups/${otherGroup.body.group.slug}/submit`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(201);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/groups/${otherGroup.body.group.publicId}/approve`)
          .set('Origin', ORIGIN)
          .send({})
      ).status,
    ).toBe(201);

    const selfAssign = await member.agent
      .post('/api/v1/admin/community-applications/assign')
      .set('Origin', ORIGIN)
      .send({
        userId: member.userId,
        role: 'province_representative',
        provinceId: antalyaProvinceId,
      });
    expect(selfAssign.status).toBe(403);

    const applyGroup = await member.agent
      .post('/api/v1/community-applications')
      .set('Origin', ORIGIN)
      .send({
        role: 'group_representative',
        groupSlug,
        statement: 'I already help moderate this neighbourhood group every week.',
      });
    expect(applyGroup.status).toBe(201);
    expect(applyGroup.body.application.status).toBe('pending');

    const duplicate = await member.agent
      .post('/api/v1/community-applications')
      .set('Origin', ORIGIN)
      .send({
        role: 'group_representative',
        groupSlug,
        statement: 'I already help moderate this neighbourhood group every week.',
      });
    expect(duplicate.status).toBe(409);

    const wrongDistrict = await kepezMember.agent
      .post('/api/v1/community-applications')
      .set('Origin', ORIGIN)
      .send({
        role: 'district_representative',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        statement: 'I want to represent a district that is not mine.',
      });
    expect(wrongDistrict.status).toBe(403);

    const districtApply = await member.agent
      .post('/api/v1/community-applications')
      .set('Origin', ORIGIN)
      .send({
        role: 'district_representative',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        statement: 'I organize weekly local meetups in Muratpasa.',
      });
    expect(districtApply.status).toBe(201);

    const provinceApply = await member.agent
      .post('/api/v1/community-applications')
      .set('Origin', ORIGIN)
      .send({
        role: 'province_representative',
        provinceId: antalyaProvinceId,
        statement: 'I coordinate city-wide volunteer events in Antalya.',
      });
    expect(provinceApply.status).toBe(201);

    const approveGroup = await admin.agent
      .post(`/api/v1/admin/community-applications/${applyGroup.body.application.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approveGroup.status).toBe(201);
    expect(approveGroup.body.application.status).toBe('approved');

    const roles = await created.db.sql<{ role: string }[]>`
      select role from platform_role_assignments
      where user_id = ${member.userId} and active = true and revoked_at is null
    `;
    expect(roles).toEqual([]);

    const assignments = await member.agent.get('/api/v1/community-applications/assignments');
    expect(assignments.status).toBe(200);
    expect(assignments.body.assignments.map((item: { role: string }) => item.role)).toContain(
      'group_representative',
    );

    const groupEvent = await member.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send({
        title: `Gov event ${RUN_ID}`,
        description: 'Created by approved group representative',
        categorySlug: 'community',
        organizerType: 'group',
        groupSlug,
        scope: 'district',
        capacity: 20,
        startsAt: '2101-10-01T10:00:00.000Z',
        endsAt: '2101-10-01T12:00:00.000Z',
        registrationDeadline: '2101-10-01T09:00:00.000Z',
        venueName: 'Local hall',
        publicParticipantList: true,
      });
    expect(groupEvent.status).toBe(201);

    const otherGroupEvent = await member.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send({
        title: `Other gov event ${RUN_ID}`,
        description: 'Should not be allowed for another group',
        categorySlug: 'community',
        organizerType: 'group',
        groupSlug: otherGroup.body.group.slug,
        scope: 'district',
        capacity: 20,
        startsAt: '2101-10-02T10:00:00.000Z',
        endsAt: '2101-10-02T12:00:00.000Z',
        registrationDeadline: '2101-10-02T09:00:00.000Z',
        venueName: 'Other hall',
        publicParticipantList: true,
      });
    expect(otherGroupEvent.status).toBe(403);
    expect(otherGroupEvent.body.code).toBe('EVENT_ORGANIZER_FORBIDDEN');

    const reject = await admin.agent
      .post(`/api/v1/admin/community-applications/${izmirMember.userId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Not this user' });
    expect(reject.status).toBe(404);

    const izmirApply = await izmirMember.agent
      .post('/api/v1/community-applications')
      .set('Origin', ORIGIN)
      .send({
        role: 'province_representative',
        provinceId: izmirProvinceId,
        statement: 'I would like to represent Izmir community events.',
      });
    expect(izmirApply.status).toBe(201);
    const rejected = await admin.agent
      .post(`/api/v1/admin/community-applications/${izmirApply.body.application.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Need more local organizing experience first.' });
    expect(rejected.status).toBe(201);
    expect(rejected.body.application.status).toBe('rejected');
    const izmirRoles = await izmirMember.agent.get('/api/v1/community-applications/assignments');
    expect(izmirRoles.body.assignments).toEqual([]);

    const approveDistrict = await admin.agent
      .post(
        `/api/v1/admin/community-applications/${districtApply.body.application.publicId}/approve`,
      )
      .set('Origin', ORIGIN)
      .send({});
    expect(approveDistrict.status).toBe(201);
    expect(approveDistrict.body.application.district?.id).toBe(muratpasaDistrictId);

    const approveProvince = await admin.agent
      .post(
        `/api/v1/admin/community-applications/${provinceApply.body.application.publicId}/approve`,
      )
      .set('Origin', ORIGIN)
      .send({});
    expect(approveProvince.status).toBe(201);
    expect(approveProvince.body.application.province?.id).toBe(antalyaProvinceId);
    expect(approveProvince.body.application.district).toBeNull();

    const detail = await member.agent.get(`/api/v1/groups/${groupSlug}`);
    expect(detail.status).toBe(200);
    expect(
      detail.body.group.spokespersons.map((item: { username: string }) => item.username),
    ).toContain(member.username);
  });
});
