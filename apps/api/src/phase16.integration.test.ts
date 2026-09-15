import { registerMember } from './auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from './create-app.js';
import { grantEventPosting } from './posts/test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';
let authIpCounter = 0;

function unique(prefix: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    email: `${prefix}_${id}@example.com`,
    username: `${prefix}_${id.slice(0, 12)}`,
  };
}

function registerBody(prefix: string, firstName = 'Ada') {
  const ids = unique(prefix);
  return {
    email: ids.email,
    password: 'ValidPass12',
    username: ids.username,
    firstName,
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function nextAuthIp() {
  authIpCounter += 1;
  return `198.51.100.${authIpCounter}`;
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

describe('Phase 16 notifications realtime and final social features', () => {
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
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '500',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '500',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '500',
    });
    created = await createApiApp(env, { abortOnError: false });
    await created.app.init();
    await seedTurkiyeLocations(created.db);
    const rows = await created.db.sql<
      { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez'))
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id;
        if (row.district_slug === 'muratpasa') muratpasaDistrictId = row.district_id;
        if (row.district_slug === 'kepez') kepezDistrictId = row.district_id;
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

  async function signedInAt(provinceId: string, districtId: string, prefix: string) {
    const agent = request.agent(created.app.getHttpServer());
    const register = await registerMember(
      created,
      agent,
      registerBody(prefix, prefix),
      nextAuthIp(),
    );
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    const granted = await grantEventPosting(created.db, {
      userId: register.body.user.id as string,
      provinceId,
      districtId,
    });
    return {
      agent,
      userId: register.body.user.id as string,
      username: register.body.user.profile.username as string,
      eventPublicId: granted.eventPublicId,
    };
  }

  it('covers notifications, repost, poll, mentions, story and geo privacy', async () => {
    const ada = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'ada16');
    const bob = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'bob16');
    const cityPeer = await signedInAt(antalyaProvinceId, kepezDistrictId, 'city16');
    const izmir = await signedInAt(izmirProvinceId, konakDistrictId, 'izmir16');

    const friendRequest = await bob.agent
      .post(`/api/v1/users/${ada.username}/friend-request`)
      .set('Origin', ORIGIN)
      .send();
    expect(friendRequest.status).toBe(201);

    let adaNotifications = await ada.agent.get('/api/v1/notifications');
    expect(adaNotifications.status).toBe(200);
    expect(adaNotifications.headers['cache-control']).toContain('no-store');
    expect(adaNotifications.body.notifications[0].type).toBe('friend_request_received');

    const accept = await ada.agent
      .post(`/api/v1/friend-requests/${friendRequest.body.request.publicId}/accept`)
      .set('Origin', ORIGIN)
      .send();
    expect(accept.status).toBe(200);
    const bobUnread = await bob.agent.get('/api/v1/notifications/unread-count');
    expect(bobUnread.body.unreadCount).toBeGreaterThan(0);

    const mentionedPost = await bob.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: bob.eventPublicId,
        showInFeed: true,
        body: `hello @${ada.username}`,
        mediaTokens: [],
      });
    expect(mentionedPost.status).toBe(201);

    adaNotifications = await ada.agent.get('/api/v1/notifications');
    expect(
      adaNotifications.body.notifications.some(
        (n: { type: string }) => n.type === 'post_mentioned',
      ),
    ).toBe(true);

    const like = await ada.agent
      .post(`/api/v1/posts/${mentionedPost.body.post.publicId}/like`)
      .set('Origin', ORIGIN)
      .send();
    expect(like.status).toBe(200);
    const comment = await ada.agent
      .post(`/api/v1/posts/${mentionedPost.body.post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: `reply @${bob.username}`, clientMutationId: crypto.randomUUID() });
    expect(comment.status).toBe(201);

    const repost = await ada.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: ada.eventPublicId,
      showInFeed: true,
      body: 'sharing this',
      mediaTokens: [],
      repostOfPublicId: mentionedPost.body.post.publicId,
    });
    expect(repost.status).toBe(201);
    expect(repost.body.post.kind).toBe('repost');
    expect(repost.body.post.originalPost.publicId).toBe(mentionedPost.body.post.publicId);

    const poll = await ada.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: ada.eventPublicId,
        showInFeed: true,
        body: 'Lunch?',
        mediaTokens: [],
        poll: { options: ['Soup', 'Salad'] },
      });
    expect(poll.status).toBe(201);
    const option = poll.body.post.poll.options[0].publicId as string;
    const vote = await bob.agent
      .post(`/api/v1/posts/${poll.body.post.publicId}/poll-vote`)
      .set('Origin', ORIGIN)
      .send({ optionPublicId: option });
    expect(vote.status).toBe(200);
    expect(vote.body.post.poll.totalVotes).toBe(1);

    const duplicatePoll = await ada.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: bob.eventPublicId,
        showInFeed: true,
        body: 'Duplicate?',
        mediaTokens: [],
        poll: { options: ['Same', 'same'] },
      });
    expect(duplicatePoll.status).toBe(400);

    const upload = await ada.agent
      .post('/api/v1/stories/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(upload.status).toBe(201);
    const story = await ada.agent
      .post('/api/v1/stories')
      .set('Origin', ORIGIN)
      .send({ mediaToken: upload.body.mediaToken, visibility: 'friends', text: 'today' });
    expect(story.status).toBe(201);

    const friendStories = await bob.agent.get('/api/v1/stories');
    expect(
      friendStories.body.stories.some(
        (s: { publicId: string }) => s.publicId === story.body.story.publicId,
      ),
    ).toBe(true);
    const nonFriendStories = await cityPeer.agent.get('/api/v1/stories');
    expect(
      nonFriendStories.body.stories.some(
        (s: { publicId: string }) => s.publicId === story.body.story.publicId,
      ),
    ).toBe(false);
    const otherProvinceStories = await izmir.agent.get('/api/v1/stories');
    expect(otherProvinceStories.body.stories).toHaveLength(0);

    const viewStory = await bob.agent.get(`/api/v1/stories/${story.body.story.publicId}`);
    expect(viewStory.status).toBe(200);
    const viewers = await ada.agent.get(`/api/v1/stories/${story.body.story.publicId}/viewers`);
    expect(viewers.status).toBe(200);
    expect(
      viewers.body.viewers.some((viewer: { username: string }) => viewer.username === bob.username),
    ).toBe(true);
    const deniedViewers = await bob.agent.get(
      `/api/v1/stories/${story.body.story.publicId}/viewers`,
    );
    expect(deniedViewers.status).toBe(404);

    const izmirRepost = await izmir.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: izmir.eventPublicId,
      showInFeed: true,
      body: 'cannot leak',
      mediaTokens: [],
      repostOfPublicId: mentionedPost.body.post.publicId,
    });
    expect(izmirRepost.status).toBe(404);

    const read = await ada.agent
      .post(`/api/v1/notifications/${adaNotifications.body.notifications[0].publicId}/read`)
      .set('Origin', ORIGIN)
      .send();
    expect(read.status).toBe(200);
    const readAll = await ada.agent
      .post('/api/v1/notifications/read-all')
      .set('Origin', ORIGIN)
      .send();
    expect(readAll.status).toBe(200);
  });
});
