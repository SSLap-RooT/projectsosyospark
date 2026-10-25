import { registerMember } from '../auth/test-register-member.js';
import { groupInterestFixture } from '../groups/test-group-interests.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { releaseChatCooldown } from '../chat-safety/chat-safety.test-utils.js';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `see${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };
type GroupSummary = { publicId: string; slug: string };

let userCounter = 0;
let groupCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}${RUN_ID}${userCounter}`
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 20)
    .toLowerCase();
}

function nextGroupName(prefix: string): string {
  groupCounter += 1;
  return `${prefix} ${RUN_ID} ${groupCounter}`;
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

describe('API social expansion phase E', () => {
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

    const rows = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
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

  async function superAdmin(): Promise<SignedInUser> {
    const admin = await signedIn('ea');
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, active)
      values (${admin.userId}, 'super_admin', true)
    `;
    return admin;
  }

  async function createApprovedGroup(
    owner: SignedInUser,
    admin: SignedInUser,
  ): Promise<GroupSummary> {
    const createdGroup = await owner.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: nextGroupName('Chat Group'),
        description: 'Group chat test description',
        ...(await groupInterestFixture(created)),
        categorySlug: 'local-life',
        scope: 'district',
      });
    expect(createdGroup.status).toBe(201);
    const slug = createdGroup.body.group.slug as string;
    const submitted = await owner.agent.post(`/api/v1/groups/${slug}/submit`).set('Origin', ORIGIN);
    expect(submitted.status).toBe(201);
    const approved = await admin.agent
      .post(`/api/v1/admin/groups/${createdGroup.body.group.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approved.status).toBe(201);
    return { publicId: createdGroup.body.group.publicId as string, slug };
  }

  it('members can use #genel, outsiders cannot, removed members lose access, mods can delete, pagination works', async () => {
    const admin = await superAdmin();
    const owner = await signedIn('eo');
    const member = await signedIn('em');
    const stranger = await signedIn('es');
    const group = await createApprovedGroup(owner, admin);

    const channels = await owner.agent.get(`/api/v1/groups/${group.slug}/channels`);
    expect(channels.status).toBe(200);
    expect(
      channels.body.channels.some((channel: { slug: string }) => channel.slug === 'genel'),
    ).toBe(true);
    expect(channels.body.viewerCanCreateChannel).toBe(true);

    const join = await member.agent.post(`/api/v1/groups/${group.slug}/join`).set('Origin', ORIGIN);
    expect(join.status).toBe(201);

    const outsider = await stranger.agent.get(`/api/v1/groups/${group.slug}/channels`);
    expect(outsider.status).toBe(403);

    const send = await member.agent
      .post(`/api/v1/groups/${group.slug}/channels/genel/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'Merhaba kanal' });
    expect(send.status).toBe(201);
    expect(send.body.message.body).toBe('Merhaba kanal');

    const outsiderSend = await stranger.agent
      .post(`/api/v1/groups/${group.slug}/channels/genel/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'sızma' });
    expect(outsiderSend.status).toBe(403);

    const createByMember = await member.agent
      .post(`/api/v1/groups/${group.slug}/channels`)
      .set('Origin', ORIGIN)
      .send({ slug: 'etkinlik' });
    expect(createByMember.status).toBe(403);

    const createByOwner = await owner.agent
      .post(`/api/v1/groups/${group.slug}/channels`)
      .set('Origin', ORIGIN)
      .send({ slug: 'etkinlik' });
    expect(createByOwner.status).toBe(201);

    await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${member.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'moderator' });

    await releaseChatCooldown(created.db, member.userId);
    const toDelete = await member.agent
      .post(`/api/v1/groups/${group.slug}/channels/genel/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'silinecek' });
    const hidden = await owner.agent
      .delete(
        `/api/v1/groups/${group.slug}/channels/genel/messages/${toDelete.body.message.publicId}`,
      )
      .set('Origin', ORIGIN);
    expect(hidden.status).toBe(200);
    const afterHide = await member.agent.get(
      `/api/v1/groups/${group.slug}/channels/genel/messages`,
    );
    const deleted = afterHide.body.messages.find(
      (item: { publicId: string }) => item.publicId === toDelete.body.message.publicId,
    );
    expect(deleted.deleted).toBe(true);
    expect(deleted.body).toBeNull();

    for (let index = 0; index < 5; index += 1) {
      await releaseChatCooldown(created.db, owner.userId);
      const posted = await owner.agent
        .post(`/api/v1/groups/${group.slug}/channels/genel/messages`)
        .set('Origin', ORIGIN)
        .send({ body: `sayfa ${index}` });
      expect(posted.status).toBe(201);
    }
    const page1 = await member.agent.get(
      `/api/v1/groups/${group.slug}/channels/genel/messages?limit=3`,
    );
    expect(page1.body.messages).toHaveLength(3);
    expect(page1.body.nextCursor).toBeTruthy();
    const page2 = await member.agent.get(
      `/api/v1/groups/${group.slug}/channels/genel/messages?limit=3&cursor=${page1.body.nextCursor}`,
    );
    const ids = [...page1.body.messages, ...page2.body.messages].map(
      (item: { publicId: string }) => item.publicId,
    );
    expect(new Set(ids).size).toBe(ids.length);

    const remove = await owner.agent
      .delete(`/api/v1/groups/${group.slug}/members/${member.username}`)
      .set('Origin', ORIGIN);
    expect(remove.status).toBe(200);
    const removedRead = await member.agent.get(`/api/v1/groups/${group.slug}/channels`);
    expect(removedRead.status).toBe(403);
    const removedSend = await member.agent
      .post(`/api/v1/groups/${group.slug}/channels/genel/messages`)
      .set('Origin', ORIGIN)
      .send({ body: 'artık yok' });
    expect(removedSend.status).toBe(403);
  });
});
