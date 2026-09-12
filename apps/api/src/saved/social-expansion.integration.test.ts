import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `sea${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}${RUN_ID}${userCounter}`
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 20)
    .toLowerCase();
}

function registerBody(prefix: string) {
  const username = nextId(prefix);
  return {
    email: `${username}@example.com`,
    password: 'ValidPass12',
    username,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

describe('API social expansion phase A', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let izmirProvinceId: string;
  let konakDistrictId: string;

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
      where (p.slug = 'antalya' and d.slug = 'muratpasa')
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id;
        muratpasaDistrictId = row.district_id;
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
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  it('keeps city discover inside the viewer province and supports idempotent saves', async () => {
    const viewer = await signedInAt('aaav');
    const neighbor = await signedInAt('aaab');
    const outsider = await signedInAt('zzzo', izmirProvinceId, konakDistrictId);

    const city = await viewer.agent.get('/api/v1/discover/city?category=people&limit=30');
    expect(city.status).toBe(200);
    expect(city.headers['cache-control']).toContain('no-store');
    const usernames = (city.body.people as Array<{ username: string }>).map(
      (person) => person.username,
    );
    expect(usernames).toContain(neighbor.username);
    expect(usernames).not.toContain(outsider.username);
    expect(usernames).not.toContain(viewer.username);

    const missing = await viewer.agent
      .post('/api/v1/saved')
      .set('Origin', ORIGIN)
      .send({ entityType: 'group', publicId: randomUUID() });
    expect(missing.status).toBe(404);

    const category = (
      await created.db.sql<
        { id: string }[]
      >`select id from group_categories where active = true limit 1`
    )[0];
    expect(category).toBeTruthy();
    if (!category) throw new Error('missing group category');
    const slug = `sea-${RUN_ID}-${randomUUID().slice(0, 8)}`.toLowerCase();
    const inserted = (
      await created.db.sql<{ public_id: string }[]>`
        insert into groups (
          slug, name, description, category_id, creator_user_id, province_id, district_id,
          scope, status, member_count, created_at, updated_at
        )
        values (
          ${slug}, ${`Keşif ${RUN_ID}`}, 'City discover group', ${category.id},
          ${viewer.userId}, ${antalyaProvinceId}, null,
          'province', 'active', 1, now(), now()
        )
        returning public_id
      `
    )[0];
    expect(inserted).toBeTruthy();
    if (!inserted) throw new Error('group insert failed');

    const save = await viewer.agent
      .post('/api/v1/saved')
      .set('Origin', ORIGIN)
      .send({ entityType: 'group', publicId: inserted.public_id });
    expect(save.status).toBe(200);
    expect(save.body.saved).toBe(true);

    const again = await viewer.agent
      .post('/api/v1/saved')
      .set('Origin', ORIGIN)
      .send({ entityType: 'group', publicId: inserted.public_id });
    expect(again.status).toBe(200);
    expect(again.body.saved).toBe(true);

    const listed = await viewer.agent.get('/api/v1/saved?type=group');
    expect(listed.status).toBe(200);
    expect(listed.body.items).toHaveLength(1);
    expect(listed.body.items[0].publicId).toBe(inserted.public_id);
    expect(listed.body.items[0].group.slug).toBe(slug);

    const outsiderSave = await outsider.agent
      .post('/api/v1/saved')
      .set('Origin', ORIGIN)
      .send({ entityType: 'group', publicId: inserted.public_id });
    expect(outsiderSave.status).toBe(404);

    const outsiderList = await outsider.agent.get('/api/v1/saved?type=group');
    expect(outsiderList.status).toBe(200);
    expect(outsiderList.body.items).toHaveLength(0);

    const counts = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count
      from saved_items
      where user_id = ${viewer.userId}
        and entity_type = 'group'
        and entity_public_id = ${inserted.public_id}
    `;
    expect(Number(counts[0]?.count ?? 0)).toBe(1);
  });
});
