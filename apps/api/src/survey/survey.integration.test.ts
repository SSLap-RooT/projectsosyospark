import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { interestResetPlan, resetInterestCatalog } from './interest-catalog-reset.js';
import { grantEventPosting } from '../posts/test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `srv${randomUUID().slice(0, 8)}`;

type Agent = ReturnType<typeof request.agent>;

let userCounter = 0;
function nextUser() {
  userCounter += 1;
  const id = `u${RUN_ID}${userCounter}`.replace(/[^a-z0-9]/gi, '').slice(0, 24);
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

describe('API survey and recommendations', () => {
  let created: CreatedApi;
  let provinceId = '';
  let districtId = '';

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
    const [row] = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug = 'muratpasa' limit 1
    `;
    provinceId = row?.province_id ?? '';
    districtId = row?.district_id ?? '';
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signIn(): Promise<{ agent: Agent; userId: string }> {
    const agent = request.agent(created.app.getHttpServer());
    const registered = await registerMember(created, agent, nextUser());
    expect(registered.status).toBe(200);
    const located = await agent.post('/api/v1/profile/location').set('Origin', ORIGIN).send({
      provinceId,
      districtId,
    });
    expect(located.status).toBeLessThan(400);
    return { agent, userId: registered.body.user.id };
  }

  async function interestFixture() {
    const admin = await signIn();
    await created.db.sql`
      insert into platform_role_assignments (user_id, role)
      values (${admin.userId}, 'super_admin')
    `;
    const categories = await admin.agent.get('/api/v1/admin/survey/categories');
    const slug = `test-${randomUUID()}`;
    const response = await admin.agent
      .post('/api/v1/admin/survey/interests')
      .set('Origin', ORIGIN)
      .send({
        categoryPublicId: categories.body.categories[0].publicId,
        slug,
        name: 'Doğa Yürüyüşü',
      });
    expect(response.status).toBe(201);
    const [interest] = await created.db.sql<
      { id: string; public_id: string; category_id: string; slug: string }[]
    >`
      select id, public_id, category_id, slug from interests where slug = ${slug}
    `;
    expect(interest).toBeDefined();
    return {
      ...admin,
      interest: interest!,
      path: `/api/v1/admin/survey/interests/${interest!.public_id}`,
    };
  }

  async function references(id: string) {
    return Promise.all([
      created.db.sql`select * from survey_option_interest_weights where interest_id = ${id}`,
      created.db.sql`select * from user_interest_scores where interest_id = ${id}`,
      created.db.sql`select * from recommendation_interest_links where interest_id = ${id}`,
    ]);
  }

  it('retires question creation while preserving authorization and origin checks', async () => {
    const { agent } = await interestFixture();
    const slug = `question-${randomUUID()}`;
    // Keep this fixture out of member onboarding and other suites' active questions.
    const input = {
      slug,
      prompt: 'Hangi etkinliklere katılmak istersiniz?',
      active: false,
      required: false,
    };
    const createdQuestion = await agent
      .post('/api/v1/admin/survey/questions')
      .set('Origin', ORIGIN)
      .send(input);
    expect(createdQuestion.status).toBe(410);
    expect(createdQuestion.headers['cache-control']).toContain('no-store');
    expect(createdQuestion.body.code).toBe('SURVEY_RETIRED');
    const duplicate = await agent
      .post('/api/v1/admin/survey/questions')
      .set('Origin', ORIGIN)
      .send({ ...input, prompt: 'Değiştirilmemesi gereken soru metni' });
    expect(duplicate.status).toBe(410);
    expect(duplicate.body.code).toBe('SURVEY_RETIRED');
    expect(duplicate.headers['cache-control']).toContain('no-store');
    const rows = await created.db.sql`
      select slug, prompt, version, active, required from survey_questions where slug = ${slug}
    `;
    expect(rows).toEqual([]);
    const member = await signIn();
    expect(
      (await member.agent.post('/api/v1/admin/survey/questions').set('Origin', ORIGIN).send(input))
        .status,
    ).toBe(403);
    expect(
      (
        await agent
          .post('/api/v1/admin/survey/questions')
          .set('Origin', 'https://untrusted.example')
          .send(input)
      ).status,
    ).toBe(403);
  });

  it('rejects duplicate interest creation and preserves its original record and audit', async () => {
    const { agent, interest } = await interestFixture();
    const categories = await agent.get('/api/v1/admin/survey/categories');
    const duplicate = await agent
      .post('/api/v1/admin/survey/interests')
      .set('Origin', ORIGIN)
      .send({
        categoryPublicId: categories.body.categories[0].publicId,
        slug: interest.slug,
        name: 'Değiştirilmemesi gereken ad',
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('SURVEY_INTEREST_EXISTS');
    expect(
      await created.db.sql`select public_id, name from interests where slug = ${interest.slug}`,
    ).toEqual([{ public_id: interest.public_id, name: 'Doğa Yürüyüşü' }]);
    expect(
      await created.db.sql`
        select action from admin_audit_events where target_public_id = ${interest.public_id}
      `,
    ).toEqual([{ action: 'interest.create' }]);
  });

  it('edits only mutable interest fields and audits create, update and unused deletion', async () => {
    const { agent, userId, interest, path } = await interestFixture();
    const changed = await agent
      .patch(path)
      .set('Origin', ORIGIN)
      .send({ name: '  Açık Hava  ', position: 12, active: false });
    expect(changed.status).toBe(200);
    expect(changed.headers['cache-control']).toContain('no-store');
    expect(
      changed.body.interests.find(
        (item: { publicId: string }) => item.publicId === interest.public_id,
      ),
    ).toMatchObject({
      name: 'Açık Hava',
      position: 12,
      active: false,
      slug: interest.slug,
      usage: { surveyOptions: 0, userScores: 0, recommendationLinks: 0 },
    });
    const [stored] = await created.db
      .sql`select id, public_id, category_id, slug from interests where id = ${interest.id}`;
    expect(stored).toEqual(interest);
    const deleted = await agent.delete(path).set('Origin', ORIGIN);
    expect(deleted.status).toBe(200);
    expect(
      deleted.body.interests.some(
        (item: { publicId: string }) => item.publicId === interest.public_id,
      ),
    ).toBe(false);
    expect(await created.db.sql`select id from interests where id = ${interest.id}`).toHaveLength(
      0,
    );
    const audits = await created.db.sql`
      select action, actor_user_id from admin_audit_events where target_public_id = ${interest.public_id} order by created_at
    `;
    expect(audits.map((row) => row.action)).toEqual([
      'interest.create',
      'interest.update',
      'interest.delete',
    ]);
    expect(audits.every((row) => row.actor_user_id === userId)).toBe(true);
    expect((await agent.delete(path).set('Origin', ORIGIN)).status).toBe(404);
    expect((await agent.patch(path).set('Origin', ORIGIN).send({ name: 'Yeni Ad' })).status).toBe(
      404,
    );
  });

  it('rejects invalid interest patches, identifiers, non-admin access and unsafe origins', async () => {
    const { agent, interest, path } = await interestFixture();
    for (const body of [
      { name: ' ' },
      { name: 'x'.repeat(121) },
      { name: null },
      { active: 'false' },
      { position: -1 },
      { position: 1.5 },
      { position: 10001 },
      { slug: 'replacement' },
      { publicId: randomUUID() },
      { categoryPublicId: randomUUID() },
    ])
      expect((await agent.patch(path).set('Origin', ORIGIN).send(body)).status).toBe(400);
    const member = await signIn();
    for (const client of [member.agent, request.agent(created.app.getHttpServer())]) {
      const expected = client === member.agent ? 403 : 401;
      expect((await client.patch(path).set('Origin', ORIGIN).send({ name: 'Denied' })).status).toBe(
        expected,
      );
      expect((await client.delete(path).set('Origin', ORIGIN)).status).toBe(expected);
      expect((await client.get('/api/v1/admin/survey/interests')).status).toBe(expected);
    }
    for (const origin of ['', 'https://untrusted.example']) {
      expect((await agent.patch(path).set('Origin', origin).send({ name: 'Denied' })).status).toBe(
        403,
      );
      expect((await agent.delete(path).set('Origin', origin)).status).toBe(403);
    }
    expect(
      (await agent.delete('/api/v1/admin/survey/interests/not-a-uuid').set('Origin', ORIGIN))
        .status,
    ).toBe(400);
    expect(
      (
        await agent
          .patch('/api/v1/admin/survey/interests/not-a-uuid')
          .set('Origin', ORIGIN)
          .send({ active: false })
      ).status,
    ).toBe(400);
    const [stored] = await created.db
      .sql`select name, active from interests where id = ${interest.id}`;
    expect(stored).toEqual({ name: 'Doğa Yürüyüşü', active: true });
  });

  it.each(['surveyOptions', 'userScores', 'recommendationLinks'] as const)(
    'protects %s from cascading loss on edit, deactivation and deletion',
    async (kind) => {
      const { agent, userId, interest, path } = await interestFixture();
      if (kind === 'surveyOptions')
        await created.db.sql`
        insert into survey_option_interest_weights (option_id, interest_id, weight_millis)
        select id, ${interest.id}, 600 from survey_options limit 1
      `;
      if (kind === 'userScores')
        await created.db.sql`
        insert into user_interest_scores (user_id, interest_id, score_millis) values (${userId}, ${interest.id}, 600)
      `;
      if (kind === 'recommendationLinks')
        await created.db.sql`
        insert into recommendation_interest_links (interest_id, event_category_id)
        select ${interest.id}, id from event_categories limit 1
      `;
      const before = await references(interest.id);
      expect(before.flat()).toHaveLength(1);
      const changed = await agent
        .patch(path)
        .set('Origin', ORIGIN)
        .send({ name: 'Yeni Ad', active: false });
      expect(changed.status).toBe(200);
      expect(
        changed.body.interests.find(
          (item: { publicId: string }) => item.publicId === interest.public_id,
        ).usage[kind],
      ).toBe(1);
      const denied = await agent.delete(path).set('Origin', ORIGIN);
      expect(denied.status).toBe(409);
      expect(denied.body.code).toBe('SURVEY_INTEREST_IN_USE');
      expect(await references(interest.id)).toEqual(before);
      const [stored] = await created.db
        .sql`select id, public_id, category_id, slug from interests where id = ${interest.id}`;
      expect(stored).toEqual(interest);
      expect(
        await created.db
          .sql`select id from admin_audit_events where target_public_id = ${interest.public_id} and action = 'interest.delete'`,
      ).toHaveLength(0);
      expect((await agent.patch(path).set('Origin', ORIGIN).send({ active: true })).status).toBe(
        200,
      );
      expect(await references(interest.id)).toEqual(before);
    },
  );

  it('sees a concurrent reference committed while DELETE waits for the parent lock', async () => {
    const { agent, userId, interest, path } = await interestFixture();
    let deletion: Promise<request.Response> | undefined;
    await created.db.sql.begin(async (sql) => {
      const [writer] = await sql<{ pid: number }[]>`select pg_backend_pid() as pid`;
      await sql`insert into user_interest_scores (user_id, interest_id, score_millis) values (${userId}, ${interest.id}, 600)`;
      deletion = agent
        .delete(path)
        .set('Origin', ORIGIN)
        .then((result) => result);
      await vi.waitFor(
        async () => {
          const rows = await created.db.sql`
          select pid from pg_stat_activity where ${writer!.pid} = any(pg_blocking_pids(pid))
          and query like '%select id, name, slug from interests%'
        `;
          expect(rows.length).toBeGreaterThan(0);
        },
        { timeout: 5000 },
      );
    });
    const result = await deletion;
    expect(result?.status).toBe(409);
    expect(result?.body.code).toBe('SURVEY_INTEREST_IN_USE');
    expect((await references(interest.id))[1]).toHaveLength(1);
  });

  it('serializes concurrent deletes: only one deletion succeeds and is audited', async () => {
    const { agent, interest, path } = await interestFixture();
    const results = await Promise.all([
      agent.delete(path).set('Origin', ORIGIN),
      agent.delete(path).set('Origin', ORIGIN),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 404]);
    expect(
      await created.db
        .sql`select id from admin_audit_events where target_public_id = ${interest.public_id} and action = 'interest.delete'`,
    ).toHaveLength(1);
  });

  it('completes onboarding by skipping all optional interests, without questions or scoring', async () => {
    const { agent } = await signIn();
    const questions = await agent.get('/api/v1/survey');
    expect(questions.status).toBe(200);
    expect(questions.body.questions).toEqual([]);
    const submitted = await agent
      .post('/api/v1/survey/selection')
      .set('Origin', ORIGIN)
      .send({ interestPublicIds: [] });
    expect([200, 201].includes(submitted.status)).toBe(true);
    expect(Array.isArray(submitted.body.interests)).toBe(true);

    const session = await agent.get('/api/v1/auth/session');
    expect(session.body.user.interestSurveyCompleted).toBe(true);
    expect(session.body.user.interestSurveyRequired).toBe(false);

    const again = await agent
      .post('/api/v1/survey/selection')
      .set('Origin', ORIGIN)
      .send({ interestPublicIds: [] });
    expect([200, 201].includes(again.status)).toBe(true);
  });

  it('rejects the retired answer endpoint without computing scores', async () => {
    const { agent } = await signIn();
    const denied = await agent
      .post('/api/v1/survey/answers')
      .set('Origin', ORIGIN)
      .send({
        answers: [
          {
            questionPublicId: '00000000-0000-4000-8000-000000000099',
            optionPublicIds: ['00000000-0000-4000-8000-000000000098'],
          },
        ],
      });
    expect(denied.status).toBe(410);
    expect(denied.body.code).toBe('SURVEY_RETIRED');
  });

  it('applies mandatory interests to existing and future members and prevents their removal', async () => {
    const { agent, interest, path } = await interestFixture();
    const existing = await signIn();
    expect((await agent.patch(path).set('Origin', ORIGIN).send({ mandatory: true })).status).toBe(
      200,
    );
    try {
      const future = await signIn();
      for (const member of [existing, future]) {
        const rows = await created.db
          .sql`select 1 from user_interests where user_id = ${member.userId} and interest_id = ${interest.id}`;
        expect(rows).toHaveLength(1);
        const saved = await member.agent
          .post('/api/v1/survey/selection')
          .set('Origin', ORIGIN)
          .send({ interestPublicIds: [] });
        expect(saved.status).toBeLessThan(300);
        expect(
          saved.body.interests.find((i: { publicId: string }) => i.publicId === interest.public_id),
        ).toMatchObject({ mandatory: true, selected: true });
        expect(
          await created.db
            .sql`select 1 from user_interests where user_id = ${member.userId} and interest_id = ${interest.id}`,
        ).toHaveLength(1);
      }
      // Create each request only when it is awaited: Supertest starts listening
      // immediately, so pre-creating both requests shares a server closed by the first.
      for (const mutate of [
        () => agent.patch(path).set('Origin', ORIGIN).send({ active: false }),
        () => agent.delete(path).set('Origin', ORIGIN),
      ]) {
        const denied = await mutate();
        expect(denied.status).toBe(409);
      }
      const category = await created.db.sql<
        { public_id: string }[]
      >`select public_id from interest_categories where id = ${interest.category_id}`;
      expect(
        (
          await agent
            .patch(`/api/v1/admin/survey/categories/${category[0]!.public_id}`)
            .set('Origin', ORIGIN)
            .send({ active: false })
        ).status,
      ).toBe(409);
    } finally {
      // Restore the shared test catalog even if an assertion fails.
      expect(
        (await agent.patch(path).set('Origin', ORIGIN).send({ mandatory: false })).status,
      ).toBe(200);
    }
  });

  it('accepts all interests during signup and editing and rejects unavailable choices atomically', async () => {
    const { agent, interest, path } = await interestFixture();
    const optional = await created.db.sql<{ public_id: string }[]>`
      insert into interests (category_id, slug, name)
      select ${interest.category_id}, ${`limit-${randomUUID()}-`} || n, 'Optional ' || n
      from generate_series(1, 13) n returning public_id
    `;
    expect((await agent.patch(path).set('Origin', ORIGIN).send({ mandatory: true })).status).toBe(
      200,
    );
    try {
      const member = await signIn();
      const ids = optional.map((i) => i.public_id);
      const signup = await member.agent
        .post('/api/v1/survey/selection')
        .set('Origin', ORIGIN)
        .send({ interestPublicIds: ids });
      expect([200, 201]).toContain(signup.status);
      expect(
        signup.body.interests.filter(
          (i: { selected: boolean; mandatory: boolean }) => i.selected && !i.mandatory,
        ),
      ).toHaveLength(ids.length);
      const accepted = await member.agent
        .put('/api/v1/survey/interests')
        .set('Origin', ORIGIN)
        .send({ interestPublicIds: [...ids, interest.public_id] });
      expect(accepted.status).toBe(200);
      const denied = await member.agent
        .put('/api/v1/survey/interests')
        .set('Origin', ORIGIN)
        .send({ interestPublicIds: [...ids.slice(1), randomUUID()] });
      expect(denied.status).toBe(400);
      expect(denied.body.code).toBe('SURVEY_INTEREST_UNAVAILABLE');
      const selected = await created.db.sql<{ public_id: string; mandatory: boolean }[]>`
      select i.public_id, i.mandatory from user_interests ui
      join interests i on i.id = ui.interest_id where ui.user_id = ${member.userId}
    `;
      expect(
        selected
          .filter((i) => !i.mandatory)
          .map((i) => i.public_id)
          .sort(),
      ).toEqual([...ids].sort());
      expect(selected.some((i) => i.public_id === interest.public_id && i.mandatory)).toBe(true);
    } finally {
      expect(
        (await agent.patch(path).set('Origin', ORIGIN).send({ mandatory: false })).status,
      ).toBe(200);
    }
  });

  it('keeps ViewerScope and hidden items out of recommendations', async () => {
    const { agent } = await signIn();
    const selection = await agent
      .post('/api/v1/survey/selection')
      .set('Origin', ORIGIN)
      .send({ interestPublicIds: [] });
    expect(selection.status).toBe(201);
    const recs = await agent.get('/api/v1/recommendations?surface=discover&limit=8');
    expect(recs.status).toBe(200);
    expect(Array.isArray(recs.body.items)).toBe(true);
    if (recs.body.items[0]) {
      const hidden = await agent.post('/api/v1/recommendations/hide').set('Origin', ORIGIN).send({
        entityType: recs.body.items[0].entityType,
        entityPublicId: recs.body.items[0].publicId,
      });
      expect(hidden.status).toBeLessThan(400);
      const after = await agent.get('/api/v1/recommendations?surface=discover&limit=8');
      expect(
        after.body.items.some(
          (item: { publicId: string }) => item.publicId === recs.body.items[0].publicId,
        ),
      ).toBe(false);
    }
  });

  it('provides the scoped group avatar URL without exposing storage keys', async () => {
    const { agent, userId } = await signIn();
    const [category] = await created.db.sql<{ id: string }[]>`
      select id from group_categories where active = true limit 1
    `;
    expect(category).toBeTruthy();
    const identifiers = [];
    for (const withAvatar of [true, false]) {
      const slug = `avatar-${RUN_ID}-${withAvatar ? 'photo' : 'fallback'}`;
      const [group] = await created.db.sql<{ public_id: string }[]>`
        insert into groups (slug, name, description, category_id, creator_user_id, province_id, district_id, scope, status, avatar_key, member_count)
        values (${slug}, ${slug}, 'Recommendation avatar fixture', ${category!.id}, ${userId}, ${provinceId}, ${districtId}, 'district', 'active', ${withAvatar ? 'private-fixture-avatar.webp' : null}, 1000000)
        returning public_id
      `;
      identifiers.push({
        publicId: group!.public_id,
        avatarUrl: withAvatar ? `/api/v1/groups/${slug}/avatar` : null,
      });
    }
    const response = await agent
      .get('/api/v1/recommendations')
      .query({ surface: 'rail', entityType: 'group', limit: 30 });
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toContain('no-store');
    for (const expected of identifiers) {
      expect(response.body.items).toEqual(
        expect.arrayContaining([expect.objectContaining(expected)]),
      );
    }
    expect(JSON.stringify(response.body)).not.toContain('private-fixture-avatar.webp');
  });

  it('blocks members from admin survey management and lets admins list taxonomy', async () => {
    const member = await signIn();
    const denied = await member.agent.get('/api/v1/admin/survey/questions');
    expect(denied.status).toBe(403);

    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${member.userId}, 'super_admin', null, null)
    `;
    const listed = await member.agent.get('/api/v1/admin/survey/questions');
    expect(listed.status).toBe(200);
    expect(Array.isArray(listed.body.questions)).toBe(true);
    const categories = await member.agent.get('/api/v1/admin/survey/categories');
    expect(categories.status).toBe(200);
    expect(categories.body.categories.length).toBeGreaterThan(0);
  });

  it('resets the old catalog and deletes only interest free posts, preserving event posts and accounts', async () => {
    const { userId, interest } = await interestFixture();
    const event = await grantEventPosting(created.db, { userId, provinceId, districtId });
    const posts = await created.db.sql<{ id: string; event_id: string | null }[]>`
      insert into posts (author_user_id, province_id, district_id, scope, body, interest_id, event_id)
      values (${userId}, ${provinceId}, ${districtId}, 'district', 'Old free', ${interest.id}, null),
        (${userId}, ${provinceId}, ${districtId}, 'district', 'Preserved event', null, ${event.eventId})
      returning id, event_id
    `;
    const rollback = new Error('TEST_ROLLBACK');
    await expect(
      created.db.sql.begin(async (sql) => {
        const plan = await interestResetPlan(sql);
        const input = {
          actorUserId: userId,
          expectedFingerprint: plan.fingerprint,
          backupSha256: 'a'.repeat(64),
          restoreVerified: true,
        };
        await expect(
          resetInterestCatalog(sql, { ...input, restoreVerified: false }),
        ).rejects.toThrow('VERIFIED_BACKUP_REQUIRED');
        await expect(
          resetInterestCatalog(sql, { ...input, expectedFingerprint: 'stale' }),
        ).rejects.toThrow('RESET_PLAN_CHANGED');
        await resetInterestCatalog(sql, input);
        expect(await sql`select 1 from interests`).toHaveLength(0);
        expect(await sql`select 1 from interest_categories`).toHaveLength(0);
        expect(await sql`select 1 from survey_questions`).toHaveLength(0);
        expect(await sql`select 1 from user_survey_answers`).toHaveLength(0);
        expect(await sql`select 1 from user_interests`).toHaveLength(0);
        for (const post of posts) {
          const [stored] = await sql`select status from posts where id = ${post.id}`;
          expect(stored?.status).toBe(post.event_id ? 'published' : 'deleted');
        }
        expect(await sql`select 1 from users where id = ${userId}`).toHaveLength(1);
        expect(
          await sql`select 1 from event_participations where event_id = ${event.eventId}`,
        ).toHaveLength(1);
        await expect(resetInterestCatalog(sql, input)).rejects.toThrow('RESET_ALREADY_APPLIED');
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    // This destructive test must never change the shared disposable fixture catalog.
    expect(await created.db.sql`select 1 from interests where id = ${interest.id}`).toHaveLength(1);
  });
});
