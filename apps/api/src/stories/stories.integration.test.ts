import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_ACTIVE_STORIES } from '@sosyospark/contracts';
import { STANDARD_DAILY_STORY_LIMIT } from '../premium/premium.service.js';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `story${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}_${RUN_ID}_${userCounter}`.replace(/_/g, '').slice(0, 24);
}

function registerBody(prefix: string) {
  const id = nextId(prefix);
  return {
    email: `${id}@example.com`,
    password: 'ValidPass12',
    username: id,
    firstName: prefix.slice(0, 1).toUpperCase() + prefix.slice(1),
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function pngImage(): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  return Buffer.concat([length, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
}

describe('API stories grouping quota and expiry', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;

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
    const rows = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug = 'muratpasa'
      limit 1
    `;
    antalyaProvinceId = rows[0]!.province_id;
    muratpasaDistrictId = rows[0]!.district_id;
    await created.db.sql`delete from stories where 1=1`;
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  let authIpCounter = 0;
  function nextAuthIp() {
    authIpCounter += 1;
    return `198.51.100.${(authIpCounter % 200) + 1}`;
  }

  async function signedIn(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function createStory(user: SignedInUser, text = 'story', backdate = false) {
    const upload = await user.agent
      .post('/api/v1/stories/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(upload.status).toBe(201);
    const response = await user.agent.post('/api/v1/stories').set('Origin', ORIGIN).send({
      mediaToken: upload.body.mediaToken,
      visibility: 'public',
      text,
    });
    // Günlük kota (standart 2/gün) aktif-limit testlerini engellemesin diye
    // dolgu hikayeleri önceki güne taşınır; expires_at korunur, hikaye aktif kalır.
    if (backdate && response.status === 201) {
      await created.db.sql`
        update stories
        set created_at = now() - interval '2 days'
        where public_id = ${response.body.story.publicId}
      `;
    }
    return response;
  }

  it('groups multiple active stories into one author ring', async () => {
    const author = await signedIn('grp');
    const first = await createStory(author, 'one', true);
    expect(first.status).toBe(201);
    const second = await createStory(author, 'two', true);
    const third = await createStory(author, 'three', true);
    const fourth = await createStory(author, 'four', true);
    expect([second.status, third.status, fourth.status]).toEqual([201, 201, 201]);

    const list = await author.agent.get('/api/v1/stories');
    expect(list.status).toBe(200);
    expect(list.body.stories).toHaveLength(4);
    expect(list.body.rings).toHaveLength(1);
    expect(list.body.rings[0].author.userId).toBe(author.userId);
    expect(list.body.rings[0].storyCount).toBe(4);
    expect(list.body.quota).toEqual({
      activeCount: 4,
      maxActive: MAX_ACTIVE_STORIES,
      dailyCount: 0,
      dailyLimit: STANDARD_DAILY_STORY_LIMIT,
    });

    const session = await author.agent.get(`/api/v1/stories/${first.body.story.publicId}`);
    expect(session.status).toBe(200);
    expect(session.body.items).toHaveLength(4);
    expect(session.body.items.map((item: { publicId: string }) => item.publicId)).toEqual(
      [first, second, third, fourth].map((response) => response.body.story.publicId),
    );
  });

  it('rejects a sixth active story and reopens quota after expiry or delete', async () => {
    const author = await signedIn('lim');
    const createdStories: { publicId: string }[] = [];
    for (let index = 0; index < MAX_ACTIVE_STORIES; index += 1) {
      const response = await createStory(author, `slot-${index}`, true);
      expect(response.status).toBe(201);
      createdStories.push(response.body.story);
    }

    const blocked = await createStory(author, 'too-many');
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('STORY_LIMIT_REACHED');

    const listed = await author.agent.get('/api/v1/stories');
    expect(listed.body.quota.activeCount).toBe(5);

    const expiredId = createdStories[0]!.publicId;
    await created.db.sql`
      update stories
      set created_at = now() - interval '25 hours',
          expires_at = now() - interval '1 minute'
      where public_id = ${expiredId}
    `;

    const afterExpiry = await createStory(author, 'after-expiry');
    expect(afterExpiry.status).toBe(201);
    expect((await author.agent.get('/api/v1/stories')).body.quota.activeCount).toBe(5);

    const deleted = await author.agent
      .delete(`/api/v1/stories/${afterExpiry.body.story.publicId}`)
      .set('Origin', ORIGIN);
    expect(deleted.status).toBe(200);
    expect((await author.agent.get('/api/v1/stories')).body.quota.activeCount).toBe(4);

    const afterDelete = await createStory(author, 'after-delete');
    expect(afterDelete.status).toBe(201);
  });

  it('does not let concurrent creates exceed the active story limit', async () => {
    const author = await signedIn('con');
    for (let index = 0; index < 4; index += 1) {
      expect((await createStory(author, `pre-${index}`, true)).status).toBe(201);
    }

    const uploads = await Promise.all(
      [1, 2].map(async () => {
        const upload = await author.agent
          .post('/api/v1/stories/media')
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(pngImage());
        expect(upload.status).toBe(201);
        return upload.body.mediaToken as string;
      }),
    );

    const results = await Promise.all(
      uploads.map((mediaToken) =>
        author.agent.post('/api/v1/stories').set('Origin', ORIGIN).send({
          mediaToken,
          visibility: 'public',
          text: 'race',
        }),
      ),
    );

    const createdCount = results.filter((result) => result.status === 201).length;
    const rejected = results.filter((result) => result.status === 409);
    expect(createdCount).toBe(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.body.code).toBe('STORY_LIMIT_REACHED');
    expect((await author.agent.get('/api/v1/stories')).body.quota.activeCount).toBe(5);
  });
});
