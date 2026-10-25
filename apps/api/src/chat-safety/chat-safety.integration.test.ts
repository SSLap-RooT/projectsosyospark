import { registerMember } from '../auth/test-register-member.js';
import { groupInterestFixture } from '../groups/test-group-interests.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { releaseChatCooldown, setChatCooldownAgo } from './chat-safety.test-utils.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `csf${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;
let groupCounter = 0;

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

describe('chat safety policy', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let alice: SignedInUser;
  let bob: SignedInUser;
  let conversationId: string;
  let groupSlug: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      NODE_ENV: 'test',
      APP_ORIGIN: ORIGIN,
      CORS_ORIGIN: ORIGIN,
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

    const rows = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug = 'muratpasa'
    `;
    antalyaProvinceId = rows[0]!.province_id;
    muratpasaDistrictId = rows[0]!.district_id;

    alice = await signedIn('ca');
    bob = await signedIn('cb');
    await befriend(alice, bob);

    const opened = await alice.agent
      .post('/api/v1/conversations')
      .set('Origin', ORIGIN)
      .send({ username: bob.username });
    expect(opened.status).toBe(200);
    conversationId = opened.body.conversation.publicId as string;

    const admin = await signedIn('cz');
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, active)
      values (${admin.userId}, 'super_admin', true)
    `;
    groupCounter += 1;
    const createdGroup = await alice.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: `Safety ${RUN_ID} ${groupCounter}`,
        description: 'Chat safety group',
        ...(await groupInterestFixture(created)),
        categorySlug: 'local-life',
        scope: 'district',
      });
    expect(createdGroup.status).toBe(201);
    groupSlug = createdGroup.body.group.slug as string;
    expect(
      (await alice.agent.post(`/api/v1/groups/${groupSlug}/submit`).set('Origin', ORIGIN)).status,
    ).toBe(201);
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/groups/${createdGroup.body.group.publicId}/approve`)
          .set('Origin', ORIGIN)
          .send({})
      ).status,
    ).toBe(201);
  });

  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
  });

  async function signedIn(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const response = await registerMember(created, agent, body);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const location = await agent.post('/api/v1/profile/location').set('Origin', ORIGIN).send({
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    expect(location.status).toBe(201);
    return { agent, userId: response.body.user.id as string, username: body.username };
  }

  async function befriend(a: SignedInUser, b: SignedInUser) {
    const requestId = await a.agent
      .post(`/api/v1/users/${b.username}/friend-request`)
      .set('Origin', ORIGIN);
    expect(requestId.status).toBe(201);
    const accept = await b.agent
      .post(`/api/v1/friend-requests/${requestId.body.request.publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(accept.status).toBe(200);
  }

  async function sendDm(user: SignedInUser, body: string) {
    return user.agent
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body });
  }

  async function sendGroup(user: SignedInUser, body: string) {
    return user.agent
      .post(`/api/v1/groups/${groupSlug}/channels/genel/messages`)
      .set('Origin', ORIGIN)
      .send({ body });
  }

  it('allows a normal first message', async () => {
    await releaseChatCooldown(created.db, alice.userId);
    const response = await sendDm(alice, 'Akşam etkinliğe kim geliyor?');
    expect(response.status).toBe(201);
    expect(response.body.message.body).toBe('Akşam etkinliğe kim geliyor?');
  });

  it('rejects http, https, www, and protocol-less links without saving', async () => {
    await releaseChatCooldown(created.db, alice.userId);
    for (const body of [
      'https://example.com',
      'http://example.com',
      'www.example.com',
      'example.com',
      'example.com/test',
    ]) {
      const response = await sendDm(alice, body);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('CHAT_LINK_NOT_ALLOWED');
      const stored = await created.db.sql<{ count: string }[]>`
        select count(*)::text as count from dm_messages where body = ${body}
      `;
      expect(Number(stored[0]?.count)).toBe(0);
    }
  });

  it('rejects common phone numbers and allows ordinary numbers', async () => {
    await releaseChatCooldown(created.db, alice.userId);
    const phones = ['05551234567', '+90 555 123 45 67'];
    for (const body of phones) {
      const response = await sendDm(alice, body);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('CHAT_PHONE_NOT_ALLOWED');
      const stored = await created.db.sql<{ count: string }[]>`
        select count(*)::text as count from dm_messages where body = ${body}
      `;
      expect(Number(stored[0]?.count)).toBe(0);
    }

    const allowed = await sendDm(alice, "Saat 8'de");
    expect(allowed.status).toBe(201);
    await releaseChatCooldown(created.db, alice.userId);
    const allowed2 = await sendGroup(alice, '5 kişi geliyoruz');
    expect(allowed2.status).toBe(201);
  });

  it('rejects profanity and supported obfuscation', async () => {
    await releaseChatCooldown(created.db, alice.userId);
    const blocked = await sendDm(alice, 'siktir git');
    expect(blocked.status).toBe(400);
    expect(blocked.body.code).toBe('CHAT_PROFANITY_NOT_ALLOWED');

    const obfuscated = await sendGroup(alice, 's.i.k.t.i.r');
    expect(obfuscated.status).toBe(400);
    expect(obfuscated.body.code).toBe('CHAT_PROFANITY_NOT_ALLOWED');
  });

  it('enforces a 5 second account-wide cooldown, including DM to group switch', async () => {
    await releaseChatCooldown(created.db, alice.userId);
    const first = await sendDm(alice, 'ilk mesaj');
    expect(first.status).toBe(201);

    await setChatCooldownAgo(created.db, alice.userId, 2);
    const tooSoon = await sendDm(alice, 'iki saniye sonra');
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body.code).toBe('CHAT_COOLDOWN');
    expect(tooSoon.body.details.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(tooSoon.body.details.retryAfterSeconds).toBeLessThanOrEqual(5);

    const switched = await sendGroup(alice, 'kanal degistirerek');
    expect(switched.status).toBe(429);
    expect(switched.body.code).toBe('CHAT_COOLDOWN');

    await setChatCooldownAgo(created.db, alice.userId, 6);
    const afterWait = await sendGroup(alice, 'bes saniye sonra');
    expect(afterWait.status).toBe(201);
  });

  it('allows only one concurrent send to succeed', async () => {
    await releaseChatCooldown(created.db, alice.userId);
    const [one, two] = await Promise.all([
      sendDm(alice, 'eşzamanlı bir'),
      sendGroup(alice, 'eşzamanlı iki'),
    ]);
    const statuses = [one.status, two.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 429]);
    const failed = one.status === 429 ? one : two;
    expect(failed.body.code).toBe('CHAT_COOLDOWN');
  });

  it('lets admins manage blocked terms without exposing cooldown settings', async () => {
    const admin = await signedIn('cm');
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, active)
      values (${admin.userId}, 'super_admin', true)
    `;
    const forbidden = await alice.agent.get('/api/v1/admin/moderation/chat-rules');
    expect(forbidden.status).toBe(403);

    const createdTerm = await admin.agent
      .post('/api/v1/admin/moderation/chat-rules')
      .set('Origin', ORIGIN)
      .send({ term: `blok${RUN_ID}`, locale: 'tr', active: true });
    expect(createdTerm.status).toBe(201);
    const publicId = createdTerm.body.term.publicId as string;

    await releaseChatCooldown(created.db, alice.userId);
    const blocked = await sendDm(alice, `blok${RUN_ID} deneme`);
    expect(blocked.status).toBe(400);
    expect(blocked.body.code).toBe('CHAT_PROFANITY_NOT_ALLOWED');

    const paused = await admin.agent
      .patch(`/api/v1/admin/moderation/chat-rules/${publicId}`)
      .set('Origin', ORIGIN)
      .send({ active: false });
    expect(paused.status).toBe(200);
    expect(paused.body.term.active).toBe(false);

    await releaseChatCooldown(created.db, alice.userId);
    const allowed = await sendDm(alice, `blok${RUN_ID} deneme`);
    expect(allowed.status).toBe(201);
  });
});
