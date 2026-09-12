import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApiApp, type CreatedApi } from '../create-app.js';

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

  it('persists answers, computes scores, and completes onboarding', async () => {
    const { agent } = await signIn();
    const questions = await agent.get('/api/v1/survey');
    expect(questions.status).toBe(200);
    expect(questions.body.questions.length).toBeGreaterThan(0);
    const required = questions.body.questions.filter(
      (item: { required: boolean }) => item.required,
    );
    const answers = required.map(
      (question: { publicId: string; options: { publicId: string }[] }) => ({
        questionPublicId: question.publicId,
        optionPublicIds: [question.options[0]!.publicId],
      }),
    );
    const submitted = await agent
      .post('/api/v1/survey/answers')
      .set('Origin', ORIGIN)
      .send({ answers });
    expect([200, 201].includes(submitted.status)).toBe(true);
    expect(submitted.body.completed).toBe(true);
    expect(Array.isArray(submitted.body.scores)).toBe(true);

    const session = await agent.get('/api/v1/auth/session');
    expect(session.body.user.interestSurveyCompleted).toBe(true);
    expect(session.body.user.interestSurveyRequired).toBe(false);

    const again = await agent
      .post('/api/v1/survey/answers')
      .set('Origin', ORIGIN)
      .send({ answers });
    expect([200, 201].includes(again.status)).toBe(true);
  });

  it('rejects missing required questions', async () => {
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
    expect(denied.status).toBeGreaterThanOrEqual(400);
  });

  it('keeps ViewerScope and hidden items out of recommendations', async () => {
    const { agent } = await signIn();
    const questions = await agent.get('/api/v1/survey');
    const required = questions.body.questions.filter(
      (item: { required: boolean }) => item.required,
    );
    await agent
      .post('/api/v1/survey/answers')
      .set('Origin', ORIGIN)
      .send({
        answers: required.map(
          (question: { publicId: string; options: { publicId: string }[] }) => ({
            questionPublicId: question.publicId,
            optionPublicIds: [question.options[0]!.publicId],
          }),
        ),
      });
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
});
