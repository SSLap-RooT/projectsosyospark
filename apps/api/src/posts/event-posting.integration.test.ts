import { registerMember } from '../auth/test-register-member.js';
import { createTestIpAllocator } from '../auth/test-client-ip.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { grantEventPosting } from './test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';
// Dosyaya ait IP bloğu; gerekçe `auth/test-client-ip.ts`.
const nextAuthIp = createTestIpAllocator(13);

type Agent = ReturnType<typeof request.agent>;

function unique() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    email: `evpost_${id}@example.com`,
    username: `ep_${id.slice(0, 12)}`,
  };
}

describe('event-based social posting', () => {
  let created: CreatedApi;
  let provinceId: string;
  let districtId: string;
  let otherProvinceId: string;
  let otherDistrictId: string;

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
    provinceId = rows[0]!.province_id;
    districtId = rows[0]!.district_id;
    const otherRows = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'izmir' and d.slug = 'konak'
      limit 1
    `;
    otherProvinceId = otherRows[0]!.province_id;
    otherDistrictId = otherRows[0]!.district_id;
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signedIn(prefix = 'mem') {
    const agent = request.agent(created.app.getHttpServer());
    const ids = unique();
    const register = await registerMember(
      created,
      agent,
      {
        email: ids.email,
        password: 'ValidPass12',
        username: `${prefix}_${ids.username}`.slice(0, 24),
        firstName: 'Ada',
        lastName: 'Lovelace',
        birthDate: '1990-01-15',
        hideLastName: false,
        termsAccepted: true,
        privacyAccepted: true,
      },
      nextAuthIp(),
    );
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return {
      agent,
      userId: register.body.user.id as string,
      username: register.body.user.profile.username as string,
    };
  }

  async function createPost(agent: Agent, eventPublicId: string, body: string, showInFeed = false) {
    return agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body,
      scope: 'district',
      visibility: 'same_city',
      eventPublicId,
      showInFeed,
    });
  }

  async function uploadImage(agent: Agent, eventPublicId: string) {
    return agent
      .post(`/api/v1/posts/media?eventPublicId=${encodeURIComponent(eventPublicId)}`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      );
  }

  async function befriend(firstUserId: string, secondUserId: string) {
    await created.db.sql`
      insert into friendships (user_low_id, user_high_id)
      values (least(${firstUserId}::uuid, ${secondUserId}::uuid), greatest(${firstUserId}::uuid, ${secondUserId}::uuid))
    `;
  }

  async function createBusiness(params: {
    ownerUserId: string;
    name: string;
    provinceId: string;
    districtId: string;
    verified: boolean;
  }) {
    const slug = `${params.name
      .toLocaleLowerCase('tr')
      .replaceAll('ı', 'i')
      .replace(
        /[^a-z0-9]+/g,
        '-',
      )}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const rows = await created.db.sql<{ public_id: string }[]>`
      with created_org as (
        insert into organizations (type, legal_name, status, owner_user_id, approved_at)
        values ('business', ${params.name}, 'active', ${params.ownerUserId}, now())
        returning id
      )
      insert into organization_profiles (
        organization_id, slug, display_name, province_id, district_id, status, verified, approved_at
      )
      select id, ${slug}, ${params.name}, ${params.provinceId}, ${params.districtId}, 'active', ${params.verified}, now()
      from created_org
      returning public_id
    `;
    return rows[0]!.public_id;
  }

  it('only verified attendance permits event posting, including direct API requests', async () => {
    const registeredUser = await signedIn('reg');
    const presentUser = await signedIn('pre');
    const verifiedUser = await signedIn('ver');
    const registered = await grantEventPosting(created.db, {
      userId: registeredUser.userId,
      provinceId,
      districtId,
      attendance: 'registered',
      title: 'Registered only',
    });
    const present = await grantEventPosting(created.db, {
      userId: presentUser.userId,
      provinceId,
      districtId,
      attendance: 'self_present',
      title: 'Self present',
    });
    const verified = await grantEventPosting(created.db, {
      userId: verifiedUser.userId,
      provinceId,
      districtId,
      attendance: 'verified',
      title: 'Verified',
    });

    const registeredEligibility = await registeredUser.agent.get('/api/v1/posts/eligibility');
    const presentEligibility = await presentUser.agent.get('/api/v1/posts/eligibility');
    const verifiedEligibility = await verifiedUser.agent.get('/api/v1/posts/eligibility');

    expect(registeredEligibility.status).toBe(200);
    expect(registeredEligibility.body.events).toHaveLength(0);
    expect(
      presentEligibility.body.events.some(
        (item: { publicId: string }) => item.publicId === present.eventPublicId,
      ),
    ).toBe(false);
    expect(
      verifiedEligibility.body.events.some(
        (item: { publicId: string }) => item.publicId === verified.eventPublicId,
      ),
    ).toBe(true);

    const blocked = await createPost(registeredUser.agent, registered.eventPublicId, 'no');
    const presentPost = await createPost(presentUser.agent, present.eventPublicId, 'here');
    const verifiedPost = await createPost(verifiedUser.agent, verified.eventPublicId, 'ok');

    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('POSTING_EVENT_ATTENDANCE_REQUIRED');
    expect(presentPost.status).toBe(403);
    expect(presentPost.body.code).toBe('POSTING_EVENT_ATTENDANCE_REQUIRED');
    expect(verifiedPost.status).toBe(201);
  });

  it('enforces 3 posts and 2 feed posts per event, then allows a profile-only third post', async () => {
    const user = await signedIn('qta');
    const event = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
      title: 'Quota event',
    });

    expect((await createPost(user.agent, event.eventPublicId, 'one', true)).status).toBe(201);
    expect((await createPost(user.agent, event.eventPublicId, 'two', true)).status).toBe(201);
    const thirdFeed = await createPost(user.agent, event.eventPublicId, 'three feed', true);
    expect(thirdFeed.status).toBe(403);
    expect(thirdFeed.body.code).toBe('POSTING_EVENT_FEED_QUOTA_EXHAUSTED');

    const thirdProfile = await createPost(user.agent, event.eventPublicId, 'three profile', false);
    expect(thirdProfile.status).toBe(201);
    expect(thirdProfile.body.post.showInFeed).toBe(false);

    const fourth = await createPost(user.agent, event.eventPublicId, 'four', false);
    expect(fourth.status).toBe(403);
    expect(fourth.body.code).toBe('POSTING_EVENT_QUOTA_EXHAUSTED');
  });

  it('does not transfer unused rights between events', async () => {
    const user = await signedIn('xfr');
    const eventA = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
      title: 'Event A',
    });
    const eventB = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
      title: 'Event B',
    });
    expect((await createPost(user.agent, eventA.eventPublicId, 'a1')).status).toBe(201);
    expect((await createPost(user.agent, eventA.eventPublicId, 'a2')).status).toBe(201);
    expect((await createPost(user.agent, eventA.eventPublicId, 'a3')).status).toBe(201);
    const overflowA = await createPost(user.agent, eventA.eventPublicId, 'a4');
    expect(overflowA.status).toBe(403);

    const firstB = await createPost(user.agent, eventB.eventPublicId, 'b1');
    expect(firstB.status).toBe(201);
    const eligibility = await user.agent.get('/api/v1/posts/eligibility');
    expect(eligibility.status).toBe(200);
    const listedB = eligibility.body.events.find(
      (item: { publicId: string }) => item.publicId === eventB.eventPublicId,
    );
    expect(listedB.remainingPosts).toBe(2);
    expect(
      eligibility.body.events.some(
        (item: { publicId: string }) => item.publicId === eventA.eventPublicId,
      ),
    ).toBe(false);
  });

  it('allows posting 2 days after the event and rejects after more than 3 days', async () => {
    const user = await signedIn('wnd');
    const open = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
      endsAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      title: 'Ended 2 days ago',
    });
    const expired = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
      endsAt: new Date(Date.now() - (3 * 24 * 60 * 60 * 1000 + 60 * 1000)),
      title: 'Ended over 3 days ago',
    });

    const upload = await uploadImage(user.agent, open.eventPublicId);
    expect(upload.status).toBe(201);
    const imagePost = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        body: null,
        mediaTokens: [upload.body.mediaToken],
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: open.eventPublicId,
        showInFeed: false,
      });
    expect(imagePost.status).toBe(201);
    const late = await createPost(user.agent, expired.eventPublicId, 'too late');
    expect(late.status).toBe(403);
    expect(late.body.code).toBe('POSTING_EVENT_WINDOW_EXPIRED');
    const lateUpload = await uploadImage(user.agent, expired.eventPublicId);
    expect(lateUpload.status).toBe(403);
    expect(lateUpload.body.code).toBe('POSTING_EVENT_WINDOW_EXPIRED');
    const eligibility = await user.agent.get('/api/v1/posts/eligibility');
    expect(
      eligibility.body.events.some(
        (item: { publicId: string }) => item.publicId === expired.eventPublicId,
      ),
    ).toBe(false);
  });

  it('accepts only active friends and same-city active businesses with or without verification as structured tags', async () => {
    const author = await signedIn('tag_author');
    const friend = await signedIn('tag_friend');
    const arbitraryMember = await signedIn('tag_other');
    const businessOwner = await signedIn('tag_owner');
    await befriend(author.userId, friend.userId);
    const event = await grantEventPosting(created.db, {
      userId: author.userId,
      provinceId,
      districtId,
      title: 'Entity tag event',
    });
    const validBusiness = await createBusiness({
      ownerUserId: businessOwner.userId,
      name: 'Verified Local Coffee',
      provinceId,
      districtId,
      verified: true,
    });
    const unverifiedBusiness = await createBusiness({
      ownerUserId: businessOwner.userId,
      name: 'IŞIK İZMİR Kahve',
      provinceId,
      districtId,
      verified: false,
    });
    const otherCityBusiness = await createBusiness({
      ownerUserId: businessOwner.userId,
      name: 'Other City Coffee',
      provinceId: otherProvinceId,
      districtId: otherDistrictId,
      verified: true,
    });

    const arbitraryFriendTag = await author.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        body: 'arbitrary member',
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: event.eventPublicId,
        friendTagUserIds: [arbitraryMember.userId],
      });
    expect(arbitraryFriendTag.status).toBe(400);
    expect(arbitraryFriendTag.body.code).toBe('POST_FRIEND_TAG_NOT_ALLOWED');

    const [local] = await created.db
      .sql`select slug from organization_profiles where public_id=${unverifiedBusiness}`;
    for (const q of ['ı', 'iŞıK', 'IŞIK izmir', '@' + String(local!.slug).toUpperCase()]) {
      const found = await author.agent
        .get('/api/v1/posts/tag-options/businesses')
        .query({ q })
        .expect(200);
      expect(found.body.businesses).toContainEqual(
        expect.objectContaining({ publicId: unverifiedBusiness, verified: false }),
      );
    }
    const inactive = await createBusiness({
      ownerUserId: businessOwner.userId,
      name: 'Suspended Coffee',
      provinceId,
      districtId,
      verified: true,
    });
    await created.db
      .sql`update organization_profiles set status='suspended' where public_id=${inactive}`;
    const options = await author.agent
      .get('/api/v1/posts/tag-options/businesses')
      .query({ q: 'coFFee' })
      .expect(200);
    for (const businessPublicId of [otherCityBusiness, inactive]) {
      expect(options.body.businesses).not.toContainEqual(
        expect.objectContaining({ publicId: businessPublicId }),
      );
      const rejected = await author.agent
        .post('/api/v1/posts')
        .set('Origin', ORIGIN)
        .send({
          body: 'invalid business',
          scope: 'district',
          visibility: 'same_city',
          eventPublicId: event.eventPublicId,
          businessTagPublicIds: [businessPublicId],
        });
      expect(rejected.status).toBe(400);
      expect(rejected.body.code).toBe('POST_BUSINESS_TAG_NOT_ALLOWED');
    }

    const createdPost = await author.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        body: 'Together at the event',
        scope: 'district',
        visibility: 'same_city',
        eventPublicId: event.eventPublicId,
        showInFeed: true,
        friendTagUserIds: [friend.userId],
        businessTagPublicIds: [validBusiness, unverifiedBusiness],
      });
    expect(createdPost.status).toBe(201);
    expect(createdPost.body.post.friendTags).toEqual([
      expect.objectContaining({ userId: friend.userId, username: friend.username }),
    ]);
    expect(createdPost.body.post.businessTags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ publicId: validBusiness, name: 'Verified Local Coffee' }),
        expect.objectContaining({ publicId: unverifiedBusiness, verified: false }),
      ]),
    );
  });

  it('keeps existing posts visible after expiration and does not restore quota on delete', async () => {
    const user = await signedIn('exp');
    const event = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
      title: 'Keep posts',
    });
    const first = await createPost(user.agent, event.eventPublicId, 'keep me', true);
    expect(first.status).toBe(201);
    await user.agent.delete(`/api/v1/posts/${first.body.post.publicId}`).set('Origin', ORIGIN);
    expect((await createPost(user.agent, event.eventPublicId, 'second', true)).status).toBe(201);
    expect((await createPost(user.agent, event.eventPublicId, 'third', false)).status).toBe(201);
    const recreate = await createPost(user.agent, event.eventPublicId, 'bypass', false);
    expect(recreate.status).toBe(403);
    expect(recreate.body.code).toBe('POSTING_EVENT_QUOTA_EXHAUSTED');

    await created.db.sql`
      update events
      set ends_at = now() - interval '4 days',
          starts_at = now() - interval '5 days',
          registration_deadline = now() - interval '6 days'
      where public_id = ${event.eventPublicId}
    `;
    const profile = await user.agent.get(`/api/v1/posts/profile/${user.username}`);
    expect(profile.status).toBe(200);
    expect(profile.body.posts.map((post: { body: string }) => post.body)).toEqual(
      expect.arrayContaining(['second', 'third']),
    );
    expect(profile.body.posts.map((post: { body: string }) => post.body)).not.toContain('keep me');

    const feed = await user.agent.get('/api/v1/feed?limit=20');
    expect(feed.body.posts.map((post: { body: string }) => post.body)).toContain('second');
    expect(feed.body.posts.map((post: { body: string }) => post.body)).not.toContain('third');

    const eventPage = await user.agent.get(`/api/v1/events/${event.slug}/posts`);
    expect(eventPage.status).toBe(200);
    expect(eventPage.body.posts.map((post: { body: string }) => post.body)).toEqual(
      expect.arrayContaining(['second', 'third']),
    );
  });

  it('rejects concurrent requests that would exceed the event quota', async () => {
    const user = await signedIn('con');
    const event = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
      title: 'Concurrent',
    });
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((index) =>
        createPost(user.agent, event.eventPublicId, `race ${index}`, false),
      ),
    );
    const createdCount = results.filter((result) => result.status === 201).length;
    const rejected = results.filter((result) => result.status !== 201);
    expect(createdCount).toBe(3);
    expect(rejected.length).toBe(2);
    expect(rejected.every((result) => result.body.code === 'POSTING_EVENT_QUOTA_EXHAUSTED')).toBe(
      true,
    );
  });
});
