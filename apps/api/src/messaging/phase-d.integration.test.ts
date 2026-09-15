import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { releaseChatCooldown } from '../chat-safety/chat-safety.test-utils.js';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `sed${Date.now().toString(36)}`;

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

describe('API social expansion phase D', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;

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
      where p.slug = 'antalya' and d.slug = 'muratpasa'
    `;
    antalyaProvinceId = rows[0]!.province_id;
    muratpasaDistrictId = rows[0]!.district_id;
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signedIn(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const response = await registerMember(created, agent, body);
    expect(response.status).toBe(200);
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

  it('friends can send DMs; non-friends, blocks, and unfriends cannot; pair is unique; recipient unread increments', async () => {
    const alice = await signedIn('da');
    const bob = await signedIn('db');
    const carol = await signedIn('dc');

    const strangerOpen = await alice.agent
      .post('/api/v1/conversations')
      .set('Origin', ORIGIN)
      .send({ username: carol.username });
    expect(strangerOpen.status).toBe(403);

    await befriend(alice, bob);

    const open1 = await alice.agent
      .post('/api/v1/conversations')
      .set('Origin', ORIGIN)
      .send({ username: bob.username });
    expect(open1.status).toBe(200);
    const conversationId = open1.body.conversation.publicId as string;
    expect(open1.body.conversation.canSend).toBe(true);

    const open2 = await bob.agent
      .post('/api/v1/conversations')
      .set('Origin', ORIGIN)
      .send({ username: alice.username });
    expect(open2.status).toBe(200);
    expect(open2.body.conversation.publicId).toBe(conversationId);

    const pairRows = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count from dm_conversations
      where user_low_id = least(${alice.userId}::uuid, ${bob.userId}::uuid)
        and user_high_id = greatest(${alice.userId}::uuid, ${bob.userId}::uuid)
    `;
    expect(Number(pairRows[0]?.count)).toBe(1);

    const send = await alice.agent
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'Merhaba Bob' });
    expect(send.status).toBe(201);
    expect(send.body.message.body).toBe('Merhaba Bob');
    expect(send.body.message.mine).toBe(true);

    const bobUnread = await bob.agent.get('/api/v1/messages/unread-counts');
    expect(bobUnread.status).toBe(200);
    expect(bobUnread.body.dm).toBeGreaterThanOrEqual(1);
    expect(bobUnread.body.total).toBeGreaterThanOrEqual(bobUnread.body.dm);

    const bobThread = await bob.agent.get(`/api/v1/conversations/${conversationId}`);
    expect(bobThread.body.conversation.unreadCount).toBeGreaterThanOrEqual(1);

    const read = await bob.agent
      .post(`/api/v1/conversations/${conversationId}/read`)
      .set('Origin', ORIGIN);
    expect(read.status).toBe(200);
    const afterRead = await bob.agent.get('/api/v1/messages/unread-counts');
    expect(afterRead.body.dm).toBe(0);

    const unfriend = await alice.agent
      .delete(`/api/v1/friends/${bob.username}`)
      .set('Origin', ORIGIN);
    expect(unfriend.status).toBe(200);
    const afterUnfriend = await alice.agent.get(`/api/v1/conversations/${conversationId}`);
    expect(afterUnfriend.body.conversation.canSend).toBe(false);
    expect(afterUnfriend.body.conversation.cannotSendReason).toBe('unfriended');
    const blockedSend = await alice.agent
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'hala deniyorum' });
    expect(blockedSend.status).toBe(403);

    await befriend(alice, bob);
    await releaseChatCooldown(created.db, alice.userId);
    const afterRefriend = await alice.agent
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'yeniden merhaba' });
    expect(afterRefriend.status).toBe(201);

    const block = await bob.agent
      .post(`/api/v1/users/${alice.username}/block`)
      .set('Origin', ORIGIN);
    expect(block.status).toBe(200);
    const afterBlock = await alice.agent
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'blok sonrası' });
    expect(afterBlock.status).toBe(403);
    const bobView = await bob.agent.get(`/api/v1/conversations/${conversationId}`);
    expect(bobView.body.conversation.cannotSendReason).toBe('blocked');
  });
});
