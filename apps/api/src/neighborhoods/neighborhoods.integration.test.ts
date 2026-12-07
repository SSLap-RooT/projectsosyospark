import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { createTestIpAllocator } from '../auth/test-client-ip.js';
import { registerMember } from '../auth/test-register-member.js';

describe('Neighborhood membership and district polls', () => {
  const origin = 'http://127.0.0.1:3000',
    root = '/api/v1/neighborhood',
    admin = '/api/v1/admin/neighborhood';
  let app: CreatedApi, district: string, province: string;
  beforeAll(async () => {
    app = await createApiApp(
      loadApiEnv({
        ...process.env,
        NODE_ENV: 'test',
        APP_ORIGIN: origin,
        CORS_ORIGIN: origin,
        SESSION_COOKIE_SECURE: 'false',
        PASSWORD_ARGON2_MEMORY_KIB: '4096',
        PASSWORD_ARGON2_TIME_COST: '1',
        AUTH_RATE_LIMIT_REGISTER_IP_MAX: '500',
        AUTH_RATE_LIMIT_LOGIN_IP_MAX: '500',
      }),
    );
    await app.app.init();
    await seedTurkiyeLocations(app.db);
    const [d] = await app.db.sql`select id,province_id from districts where code=1134`;
    district = d!.id;
    province = d!.province_id;
  });
  afterAll(async () => {
    await app?.app.close();
    await app?.db.close();
  });
  const nextAuthIp = createTestIpAllocator(31);
  async function member() {
    const agent = request.agent(app.app.getHttpServer());
    const username = 'n' + randomUUID().replaceAll('-', '').slice(0, 12);
    const logged = await registerMember(
      app,
      agent,
      {
        username,
        email: username + '@example.com',
        password: 'ValidPass12',
        firstName: 'Ada',
        lastName: 'Test',
        hideLastName: true,
        birthDate: '1990-01-15',
        termsAccepted: true,
        privacyAccepted: true,
      },
      nextAuthIp(),
    );
    expect(logged.status).toBe(200);
    const id = logged.body.user.id;
    await agent
      .post('/api/v1/profile/location')
      .set('Origin', origin)
      .send({ districtId: district, provinceId: province })
      .expect(201);
    return {
      agent,
      id,
      username,
      send: (path: string, body: object) => agent.post(path).set('Origin', origin).send(body),
    };
  }
  it('gates writes, filters by neighborhood and category, binds replies and reactions, and reviews changes', async () => {
    const a = await member(),
      b = await member();
    const draft = {
      category: 'meet',
      title: 'Mahalle buluşması',
      body: 'Park girişinde buluşalım.',
      details: { place: 'Park', when: '2027-01-01T10:00' },
    };
    await request(app.app.getHttpServer())
      .post(root + '/posts')
      .set('Origin', origin)
      .send(draft)
      .expect(401);
    const choices = await a.agent.get(root + '/choices').expect(200);
    expect(choices.body).toHaveLength(40);
    const [h, j] = choices.body;
    await a.send(root + '/selection', { id: h.id }).expect(201);
    await b.send(root + '/selection', { id: j.id }).expect(201);
    await a.send(root + '/posts', { ...draft, details: { place: 'Park' } }).expect(400);
    const written = await a.send(root + '/posts', draft).expect(201);
    const poll = await a
      .send(root + '/posts', {
        category: 'poll',
        title: 'Hangi parkı seçelim?',
        body: '',
        details: { first: 'Kent parkı', second: 'Sahil parkı' },
      })
      .expect(201);
    const responsePath = root + '/posts/' + poll.body.id + '/response';
    await a.send(responsePath, { choice: 0 }).expect(201);
    await a.send(responsePath, { choice: 1 }).expect(201);
    const polls = await a.agent.get(root + '/posts?category=poll').expect(200);
    expect(polls.body[0]).toMatchObject({ choice: 0, counts: [1, 0, 0, 0] });
    const path = root + '/posts/' + written.body.id;
    expect((await a.agent.get(root + '/posts?category=alert')).body).toEqual([]);
    expect((await a.agent.get(root + '/posts?category=meet')).body[0]).toMatchObject({
      username: a.username,
      name: 'Ada',
    });
    expect((await b.agent.get(root + '/posts')).body).toEqual([]);
    await b.send(path + '/replies', { body: 'Merhaba' }).expect(404);
    await a.send(path + '/replies', { body: 'Merhaba' }).expect(201);
    await a.send(path + '/response', { choice: 0 }).expect(201);
    await a.send(path + '/response', { choice: 0 }).expect(201);
    expect((await a.agent.get(path + '/replies')).body[0]).toMatchObject({
      name: 'Ada',
      username: a.username,
    });
    expect((await a.agent.get(root + '/posts?category=meet')).body[0]).toMatchObject({
      replies: 1,
      counts: [1, 0, 0, 0],
    });
    await a.send(root + '/selection', { id: j.id }).expect(409);
    await a.send(root + '/selection', { id: j.id, reason: 'Taşındım' }).expect(201);
    await a.agent.get(admin + '/requests').expect(403);
    expect((await a.agent.get(root + '/settings')).body.current.id).toBe(h.id);
    await app.db
      .sql`insert into platform_role_assignments(user_id,role,province_id,district_id) values(${b.id},'district_admin',${province},${district})`;
    const pending = await b.agent.get(admin + '/requests').expect(200);
    const row = pending.body.find((r: { username: string }) => r.username === a.username);
    await b.send(admin + '/requests/' + row.id, { approve: true }).expect(201);
    expect((await a.agent.get(root + '/settings')).body.current.id).toBe(j.id);
  });
  it('publishes a normal poll once per district/week and exposes only its question and choices publicly', async () => {
    const a = await member();
    const body = {
      districtId: district,
      question: 'Haftanın sorusu nedir?',
      options: ['Bir', 'İki'],
    };
    await a.send(admin + '/weekly', body).expect(403);
    await app.db
      .sql`insert into platform_role_assignments(user_id,role,province_id,district_id) values(${a.id},'district_admin',${province},${district})`;
    const result = await a.send(admin + '/weekly', body).expect(201);
    try {
      await a.send(admin + '/weekly', body).expect(409);
      expect((await a.agent.get(root + '/weekly')).body[0].id).toBe(result.body.id);
      expect(
        (
          await request(app.app.getHttpServer()).get(
            '/api/v1/public/weekly-questions?post=' + result.body.id,
          )
        ).body[0],
      ).toMatchObject({ question: body.question, options: body.options });
      const post = await a.agent.get('/api/v1/posts/' + result.body.id).expect(200);
      expect(post.body.post.kind).toBe('poll');
      const vote = { optionPublicId: post.body.post.poll.options[0].publicId };
      await request(app.app.getHttpServer())
        .post('/api/v1/posts/' + result.body.id + '/poll-vote')
        .set('Origin', origin)
        .send(vote)
        .expect(401);
      const voted = await a.send('/api/v1/posts/' + result.body.id + '/poll-vote', vote);
      expect(voted.body.post.poll.totalVotes).toBe(1);
    } finally {
      await app.db.sql`delete from posts where public_id=${result.body.id}`;
    }
  });
});
