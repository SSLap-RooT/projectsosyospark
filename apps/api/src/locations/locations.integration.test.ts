import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';

function unique() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    email: `loc_${id}@example.com`,
    username: `l_${id.slice(0, 12)}`,
  };
}

function registerBody() {
  const ids = unique();
  return {
    email: ids.email,
    password: 'ValidPass12',
    username: ids.username,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

let authIpCounter = 0;
function nextAuthIp() {
  authIpCounter += 1;
  return `198.51.100.${(authIpCounter % 200) + 1}`;
}

// Admin uçları `buildViewerScope` üzerinden adminin kendi aktif konumunu okur; bu yüzden
// admin kullanıcısının da bir konumu olmak zorundadır.
async function signInSuperAdmin(created: CreatedApi, provinceId: string, districtId: string) {
  const agent = request.agent(created.app.getHttpServer());
  const register = await registerMember(created, agent, registerBody(), nextAuthIp());
  const location = await agent
    .post('/api/v1/profile/location')
    .set('Origin', ORIGIN)
    .send({ provinceId, districtId });
  if (location.status !== 201) {
    throw new Error(`Admin location setup failed with ${location.status}`);
  }
  await created.db.sql`
    insert into platform_role_assignments (user_id, role, province_id, district_id, active, revoked_at)
    values (${register.body.user.id}, 'super_admin', null, null, true, null)
  `;
  return agent;
}

describe('API locations integration', () => {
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
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '1000',
    });
    created = await createApiApp(env);
    await created.app.init();
    await seedTurkiyeLocations(created.db);

    const rows = await created.db.sql`
      select
        p.id as province_id,
        p.slug as province_slug,
        d.id as district_id,
        d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez'))
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;

    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id as string;
        if (row.district_slug === 'muratpasa') {
          muratpasaDistrictId = row.district_id as string;
        }
        if (row.district_slug === 'kepez') {
          kepezDistrictId = row.district_id as string;
        }
      }
      if (row.province_slug === 'izmir') {
        izmirProvinceId = row.province_id as string;
        konakDistrictId = row.district_id as string;
      }
    }
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  it('lists seeded provinces and province districts with no-store', async () => {
    const agent = request.agent(created.app.getHttpServer());
    const provinces = await agent.get('/api/v1/locations/provinces');
    expect(provinces.status).toBe(200);
    expect(provinces.headers['cache-control']).toContain('no-store');
    expect(provinces.body.provinces).toHaveLength(81);

    const districts = await agent.get(`/api/v1/locations/provinces/${antalyaProvinceId}/districts`);
    expect(districts.status).toBe(200);
    expect(
      districts.body.districts.some((district: { slug: string }) => district.slug === 'muratpasa'),
    ).toBe(true);
  });

  it('selects initial location, records history, and returns real hasLocation', async () => {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody();
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
    expect(register.body.user.hasLocation).toBe(false);

    const save = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(save.status).toBe(201);
    expect(save.body.location.provinceSlug).toBe('antalya');
    expect(save.body.location.districtSlug).toBe('muratpasa');

    const session = await agent.get('/api/v1/auth/session');
    expect(session.status).toBe(200);
    expect(session.body.user.hasLocation).toBe(true);
    expect(session.body.user.location.districtSlug).toBe('muratpasa');

    const counts = await created.db.sql`
      select
        (select count(*)::int from user_locations where user_id = ${register.body.user.id} and is_active = true) as active_count,
        (select count(*)::int from user_location_history where user_id = ${register.body.user.id}) as history_count
    `;
    expect(counts[0]?.active_count).toBe(1);
    expect(counts[0]?.history_count).toBe(1);
  });

  it('rejects a district that belongs to another province', async () => {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody();
    await registerMember(created, agent, body, nextAuthIp());

    const response = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: konakDistrictId });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('LOCATION_RELATION_INVALID');
  });

  it('queues a location change for review without changing the active location', async () => {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody();
    const registered = await registerMember(created, agent, body, nextAuthIp());
    await created.db
      .sql`update users set created_at = now() - interval '31 days' where id = ${registered.body.user.id}`;
    const first = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(first.status).toBe(201);

    const second = await agent
      .patch('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: kepezDistrictId });

    expect(second.status).toBe(200);
    expect(second.body.request.status).toBe('pending');
    expect(second.body.request.requested.districtId).toBe(kepezDistrictId);
    const current = await agent.get('/api/v1/profile/location');
    expect(current.body.location.districtSlug).toBe('muratpasa');
  });

  it('still requires review after 30 days without creating a second active location', async () => {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody();
    const register = await registerMember(created, agent, body, nextAuthIp());
    await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });

    await created.db.sql`
      update user_locations
      set changed_at = now() - interval '31 days'
      where user_id = ${register.body.user.id} and is_active = true
    `;

    const changed = await agent
      .patch('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: izmirProvinceId, districtId: konakDistrictId });

    expect(changed.status).toBe(200);
    expect(changed.body.request.status).toBe('pending');
    expect(changed.body.request.requested.provinceId).toBe(izmirProvinceId);
    expect(changed.body.request.requested.districtId).toBe(konakDistrictId);
    const current = await agent.get('/api/v1/profile/location');
    expect(current.body.location.districtSlug).toBe('muratpasa');

    const counts = await created.db.sql`
      select
        (select count(*)::int from user_locations where user_id = ${register.body.user.id} and is_active = true) as active_count,
        (select count(*)::int from user_location_history where user_id = ${register.body.user.id}) as history_count
    `;
    expect(counts[0]?.active_count).toBe(1);
    expect(counts[0]?.history_count).toBe(1);
  });

  it('blocks approval while the 30-day wait has not elapsed', async () => {
    const admin = await signInSuperAdmin(created, antalyaProvinceId, muratpasaDistrictId);
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody();
    const registered = await registerMember(created, agent, body, nextAuthIp());

    await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });

    const denied = await agent
      .patch('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: kepezDistrictId });
    expect(denied.status).toBe(409);
    expect(denied.body.code).toBe('LOCATION_CHANGE_WAIT_REQUIRED');
    expect(denied.body.details.waitDays).toBe(30);
    expect((await agent.get('/api/v1/profile/location/change-request')).body.request).toBeNull();

    await created.db
      .sql`update user_locations set changed_at = now() - interval '31 days' where user_id = ${registered.body.user.id}`;
    const requested = await agent
      .patch('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: kepezDistrictId });
    expect(requested.status).toBe(200);
    expect(requested.body.request.status).toBe('pending');

    await created.db
      .sql`update user_locations set changed_at = now() where user_id = ${registered.body.user.id}`;
    const approved = await admin
      .post(`/api/v1/admin/location-change-requests/${requested.body.request.id}/approve`)
      .set('Origin', ORIGIN);
    expect(approved.status).toBe(409);
    expect(approved.body.code).toBe('LOCATION_CHANGE_WAIT_REQUIRED');
    expect(approved.body.details.remainingWaitSeconds).toBeGreaterThan(0);
    expect(typeof approved.body.details.nextLocationChangeAt).toBe('string');
    expect(approved.body.details.waitDays).toBeGreaterThan(0);

    const current = await agent.get('/api/v1/profile/location');
    expect(current.body.location.districtSlug).toBe('muratpasa');
    const pending = await agent.get('/api/v1/profile/location/change-request');
    expect(pending.body.request.status).toBe('pending');
  });

  it('allows approval once the 30-day wait has elapsed', async () => {
    const admin = await signInSuperAdmin(created, antalyaProvinceId, muratpasaDistrictId);
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody();
    const register = await registerMember(created, agent, body, nextAuthIp());

    await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });

    await created.db.sql`
      update user_locations
      set changed_at = now() - interval '31 days'
      where user_id = ${register.body.user.id} and is_active = true
    `;

    const requested = await agent
      .patch('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: izmirProvinceId, districtId: konakDistrictId });
    expect(requested.status).toBe(200);

    const approved = await admin
      .post(`/api/v1/admin/location-change-requests/${requested.body.request.id}/approve`)
      .set('Origin', ORIGIN);
    expect(approved.status).toBe(201);
    expect(approved.body.request.status).toBe('approved');

    const current = await agent.get('/api/v1/profile/location');
    expect(current.body.location.districtSlug).toBe('konak');
    const counts = await created.db.sql`
      select
        (select count(*)::int from user_locations where user_id = ${register.body.user.id} and is_active = true) as active_count,
        (select count(*)::int from user_location_history where user_id = ${register.body.user.id}) as history_count
    `;
    expect(counts[0]?.active_count).toBe(1);
    expect(counts[0]?.history_count).toBe(2);
    const tooSoon = await agent
      .patch('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: kepezDistrictId });
    expect(tooSoon.status).toBe(409);
    expect(tooSoon.body.code).toBe('LOCATION_CHANGE_WAIT_REQUIRED');
    expect(tooSoon.body.details.waitDays).toBe(30);
  });
});
