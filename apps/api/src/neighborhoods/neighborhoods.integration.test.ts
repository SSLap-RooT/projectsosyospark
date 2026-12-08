import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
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
  let app: CreatedApi, district: string, province: string, serverUrl: string;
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
    await app.app.listen(0, '127.0.0.1');
    serverUrl = await app.app.getUrl();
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
  it('moves older weekly posts and their votes into platform questions without losing public links', async () => {
    const a = await member(),
      previous = randomUUID(),
      latest = randomUUID(),
      option = randomUUID();
    const migration = await readFile(
      new URL('../../../../packages/database/drizzle/0101_platform_questions.sql', import.meta.url),
      'utf8',
    );
    await app.db.sql.begin(async (tx) => {
      await tx`create temporary table users(id uuid primary key) on commit drop`;
      await tx`create temporary table districts(id uuid primary key) on commit drop`;
      await tx`insert into users values(${a.id})`;
      await tx`insert into districts values(${district})`;
      await tx`create temporary table posts(id uuid primary key,public_id uuid,author_user_id uuid,created_at timestamptz default now(),deleted_at timestamptz,status text) on commit drop`;
      await tx`create temporary table post_polls(id uuid primary key,post_id uuid,question text) on commit drop`;
      await tx`create temporary table post_poll_options(id uuid primary key,public_id uuid,poll_id uuid,position integer,body text) on commit drop`;
      await tx`create temporary table post_poll_votes(poll_id uuid,option_id uuid,user_id uuid) on commit drop`;
      await tx`create temporary table district_weekly_questions(district_id uuid,week_start date,post_id uuid) on commit drop`;
      await tx`insert into posts(id,public_id,author_user_id,status) values(${previous},${previous},${a.id},'published'),(${latest},${latest},${a.id},'published')`;
      await tx`insert into post_polls values(${previous},${previous},'Önceki soru nedir?'),(${latest},${latest},'Son soru nedir?')`;
      await tx`insert into district_weekly_questions values(${district},current_date-21,${previous}),(${district},current_date-14,${latest})`;
      await tx`insert into post_poll_options values(${option},${option},${latest},0,'Park')`;
      await tx`insert into post_poll_votes values(${latest},${option},${a.id})`;
      const [ddl, copy] = migration.split('--> statement-breakpoint');
      await tx.unsafe(
        ddl!.replace(
          /CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g,
          'CREATE TEMPORARY TABLE $1 ($2\n) ON COMMIT DROP;',
        ),
      );
      await tx.unsafe(copy!);
      const rows =
        await tx`select id,archived_at,deleted_at from platform_questions order by week_start`;
      expect(rows[0]).toMatchObject({ id: previous, deleted_at: null });
      expect(rows[0]!.archived_at).not.toBeNull();
      expect(rows[1]).toMatchObject({ id: latest, archived_at: null, deleted_at: null });
      expect((await tx`select * from platform_question_votes`)[0]).toMatchObject({
        question_id: latest,
        option_id: option,
        user_id: a.id,
      });
      expect((await tx`select * from platform_question_options`)[0]).toMatchObject({
        id: option,
        question_id: latest,
        body: 'Park',
      });
      expect((await tx`select status from posts`).every((r) => r.status === 'deleted')).toBe(true);
    });
  });
  it('publishes platform polls, streams public totals, preserves votes on edits and continues until replaced', async () => {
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
    const id = result.body.id;
    try {
      await a.send(admin + '/weekly', body).expect(409);
      expect((await a.agent.get(root + '/weekly')).body[0].id).toBe(id);
      const publicQuestion = async () =>
        (
          await request(app.app.getHttpServer())
            .get('/api/v1/public/weekly-questions?post=' + id)
            .expect(200)
        ).body[0];
      let q = await publicQuestion();
      expect(q.question).toBe(body.question);
      expect(q.options.map((o: { body: string }) => o.body)).toEqual(body.options);
      expect(q).not.toHaveProperty('author');
      expect(q).not.toHaveProperty('createdAt');
      expect(q).not.toHaveProperty('created_by');
      expect(q.totalVotes).toBe(0);
      const [posts] = await app.db
        .sql`select count(*)::int as count from posts where author_user_id=${a.id}`;
      expect(posts!.count).toBe(0);
      await a.agent.get('/api/v1/posts/' + id).expect(404);
      const path = root + '/weekly/' + id + '/vote';
      const option = { optionId: q.options[0].id };
      await request(app.app.getHttpServer())
        .post(path)
        .set('Origin', origin)
        .send(option)
        .expect(401);
      await a.agent.post(path).send(option).expect(403);
      await a.send(path, { optionId: randomUUID() }).expect(400);
      const stop = new AbortController();
      const stream = await fetch(serverUrl + '/api/v1/public/weekly-questions/stream?post=' + id, {
        signal: AbortSignal.any([stop.signal, AbortSignal.timeout(10000)]),
      });
      const reader = stream.body!.getReader();
      try {
        expect(stream.headers.get('content-type')).toContain('text/event-stream');
        expect(stream.headers.get('cache-control')).toContain('no-store');
        const notification = (async () => {
          let text = '';
          while (!text.includes('question-changed')) {
            const next = await reader.read();
            if (next.done) throw new Error('Question event stream closed');
            text += new TextDecoder().decode(next.value);
          }
          return text;
        })();
        const voted = await a.send(path, option).expect(201);
        expect(voted.body).toMatchObject({ totalVotes: 1, viewerOptionId: option.optionId });
        expect(await notification).toContain(id);
      } finally {
        stop.abort();
        await reader.cancel().catch(() => undefined);
      }
      await a.send(path, { optionId: q.options[1].id }).expect(201);
      q = await publicQuestion();
      expect(q.totalVotes).toBe(1);
      expect(q.options[0].votes).toBe(1);
      expect(q.viewerOptionId).toBeNull();
      await a
        .send(admin + '/weekly/' + id + '/edit', {
          question: 'Güncellenen soru nedir?',
          options: body.options,
        })
        .expect(201);
      expect((await publicQuestion()).totalVotes).toBe(1);
      const updated = { question: body.question, options: ['Üç', 'Dört'] };
      await a.send(admin + '/weekly/' + id + '/edit', updated).expect(409);
      expect((await publicQuestion()).totalVotes).toBe(1);
      await a.send(admin + '/weekly/' + id + '/edit', { ...updated, resetVotes: true }).expect(201);
      q = await publicQuestion();
      expect(q.totalVotes).toBe(0);
      expect(q.options.map((o: { body: string }) => o.body)).toEqual(updated.options);
      await app.db
        .sql`update platform_questions set week_start=week_start-14,created_at=created_at-interval '14 days' where id=${id}`;
      expect((await a.agent.get(root + '/weekly')).body[0]).toMatchObject({
        id,
        active: true,
        closedAt: null,
      });
      await a.send(path, { optionId: q.options[0].id }).expect(201);
      const next = await a.send(admin + '/weekly', body).expect(201);
      try {
        expect((await publicQuestion()).active).toBe(false);
        await a.send(path, { optionId: q.options[0].id }).expect(409);
        expect((await a.agent.get(root + '/weekly')).body.map((r: { id: string }) => r.id)).toEqual(
          [next.body.id],
        );
        const b = await member();
        await b.send(admin + '/weekly/' + next.body.id + '/edit', body).expect(403);
        await b.send(admin + '/weekly/' + next.body.id + '/delete', {}).expect(403);
        const [other] = await app.db.sql`select id,province_id from districts where code=1135`;
        await app.db
          .sql`update user_locations set district_id=${other!.id},province_id=${other!.province_id} where user_id=${b.id} and is_active`;
        const detail = (await a.agent.get(root + '/weekly/' + next.body.id)).body;
        await b
          .send(root + '/weekly/' + next.body.id + '/vote', { optionId: detail.options[0].id })
          .expect(403);
        await a.send(admin + '/weekly/' + next.body.id + '/delete', {}).expect(201);
        await a.agent.get(root + '/weekly/' + next.body.id).expect(404);
        expect((await a.agent.get(root + '/weekly')).body).toEqual([]);
      } finally {
        await app.db.sql`delete from platform_questions where id=${next.body.id}`;
      }
    } finally {
      await app.db.sql`delete from platform_questions where id=${id}`;
    }
  });
});
