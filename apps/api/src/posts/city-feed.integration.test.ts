import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { grantEventPosting } from './test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';
let userCounter = 0;
let orgCounter = 0;

type Agent = ReturnType<typeof request.agent>;

interface TestUser {
  agent: Agent;
  userId: string;
  username: string;
  provinceId: string;
  districtId: string;
}

interface PostResponse {
  publicId: string;
  body: string | null;
  organization?: {
    publicId: string;
    slug: string;
    name: string;
    logoUrl: string | null;
  } | null;
  author: {
    userId: string;
    username: string;
    displayName: string;
  };
  publishedAt: string;
}

function unique(prefix: string) {
  userCounter += 1;
  const stamp = `${Date.now().toString(36)}${userCounter}${Math.random().toString(36).slice(2, 6)}`;
  return {
    email: `${prefix}_${stamp}@example.com`,
    username: `${prefix}_${stamp}`.slice(0, 20),
  };
}

describe('City-Wide Home Feed Integration Tests', () => {
  let created: CreatedApi;
  let amasyaProvinceId: string;
  let amasyaMerkezDistrictId: string;
  let amasyaMerzifonDistrictId: string;
  let izmirProvinceId: string;
  let izmirKonakDistrictId: string;
  let antalyaProvinceId: string;
  let antalyaMuratpasaDistrictId: string;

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

    const rows = await created.db.sql`
      select
        p.id as province_id,
        p.slug as province_slug,
        d.id as district_id,
        d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'amasya' and d.slug in ('merkez', 'merzifon'))
         or (p.slug = 'izmir' and d.slug = 'konak')
         or (p.slug = 'antalya' and d.slug = 'muratpasa')
    `;

    for (const row of rows) {
      if (row.province_slug === 'amasya') {
        amasyaProvinceId = row.province_id as string;
        if (row.district_slug === 'merkez') amasyaMerkezDistrictId = row.district_id as string;
        if (row.district_slug === 'merzifon') amasyaMerzifonDistrictId = row.district_id as string;
      }
      if (row.province_slug === 'izmir' && row.district_slug === 'konak') {
        izmirProvinceId = row.province_id as string;
        izmirKonakDistrictId = row.district_id as string;
      }
      if (row.province_slug === 'antalya' && row.district_slug === 'muratpasa') {
        antalyaProvinceId = row.province_id as string;
        antalyaMuratpasaDistrictId = row.district_id as string;
      }
    }
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(
    provinceId: string,
    districtId: string,
    name = 'Ada',
  ): Promise<TestUser> {
    const creds = unique('member');
    const agent = request.agent(created.app.getHttpServer());
    const register = await registerMember(created, agent, {
      email: creds.email,
      password: 'ValidPass12',
      username: creds.username,
      firstName: name,
      lastName: 'Test',
      birthDate: '1995-05-10',
      hideLastName: false,
      termsAccepted: true,
      privacyAccepted: true,
    });
    expect(register.status).toBe(200);
    const userId = register.body.user.id;

    const loc = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(loc.status).toBe(201);

    return { agent, userId, username: creds.username, provinceId, districtId };
  }

  async function createMemberPost(
    user: TestUser,
    body: string,
    options: {
      scope?: 'province' | 'district';
      visibility?: 'public' | 'same_city';
      showInFeed?: boolean;
    } = {},
  ): Promise<PostResponse> {
    const granted = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId: user.provinceId,
      districtId: user.districtId,
    });
    const res = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        body,
        scope: options.scope ?? 'district',
        visibility: options.visibility ?? 'same_city',
        eventPublicId: granted.eventPublicId,
        showInFeed: options.showInFeed ?? true,
      });
    expect(res.status).toBe(201);
    return res.body.post;
  }

  async function createBusiness(
    owner: TestUser,
    displayName: string,
    provinceId: string,
    districtId: string,
  ): Promise<{
    orgId: string;
    orgPublicId: string;
    profileId: string;
    profilePublicId: string;
    slug: string;
  }> {
    orgCounter += 1;
    const slug = `biz-${orgCounter}-${Date.now().toString(36)}`;
    const [org] = await created.db.sql<{ id: string; public_id: string }[]>`
      insert into organizations (type, legal_name, status, owner_user_id)
      values ('business', ${`${displayName} Ltd`}, 'active', ${owner.userId})
      returning id, public_id
    `;
    const [profile] = await created.db.sql<{ id: string; public_id: string; slug: string }[]>`
      insert into organization_profiles (
        organization_id, slug, display_name, description, province_id, district_id, status, verified
      )
      values (
        ${org!.id}, ${slug}, ${displayName}, 'Business fixture description',
        ${provinceId}, ${districtId}, 'active', true
      )
      returning id, public_id, slug
    `;
    await created.db.sql`
      insert into organization_memberships (organization_id, profile_id, user_id, role, status)
      values (${org!.id}, null, ${owner.userId}, 'owner', 'active')
    `;
    return {
      orgId: org!.id,
      orgPublicId: org!.public_id,
      profileId: profile!.id,
      profilePublicId: profile!.public_id,
      slug: profile!.slug,
    };
  }

  async function createBusinessPost(
    owner: TestUser,
    org: { orgId: string; orgPublicId: string },
    body: string,
  ): Promise<PostResponse> {
    const res = await owner.agent
      .post(`/api/v1/organizations/${org.orgPublicId}/posts`)
      .set('Origin', ORIGIN)
      .send({ body, scope: 'district' });
    expect(res.status).toBe(201);
    return res.body.post ?? res.body;
  }

  it('1. shows public member post from another district in the same province without friendship', async () => {
    const amasyaMerkez = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'MerkezUser');
    const amasyaMerzifon = await signedInAt(
      amasyaProvinceId,
      amasyaMerzifonDistrictId,
      'MerzifonUser',
    );

    await createMemberPost(amasyaMerzifon, 'Amasya Merzifon Post', {
      scope: 'district',
    });

    const feed = await amasyaMerkez.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const postBodies = feed.body.posts.map((p: PostResponse) => p.body);
    expect(postBodies).toContain('Amasya Merzifon Post');
  });

  it('2. hides member post from another province', async () => {
    const amasyaUser = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'AmasyaUser');
    const izmirUser = await signedInAt(izmirProvinceId, izmirKonakDistrictId, 'IzmirUser');

    await createMemberPost(izmirUser, 'Izmir Exclusive Post');

    const feed = await amasyaUser.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const postBodies = feed.body.posts.map((p: PostResponse) => p.body);
    expect(postBodies).not.toContain('Izmir Exclusive Post');
  });

  it('3. shows post from non-friend member in same province', async () => {
    const userA = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'UserA');
    const userB = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'UserB');

    await createMemberPost(userB, 'Non-friend post in Amasya');

    const feed = await userA.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const postBodies = feed.body.posts.map((p: PostResponse) => p.body);
    expect(postBodies).toContain('Non-friend post in Amasya');
  });

  it('4. hides post from blocked member', async () => {
    const stamp = Date.now().toString(36);
    const viewer = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'Viewer');
    const author = await signedInAt(amasyaProvinceId, amasyaMerzifonDistrictId, 'BlockedAuthor');

    await createMemberPost(author, `Post to be blocked ${stamp}`);

    // Add block
    await created.db.sql`
      insert into user_blocks (blocker_user_id, blocked_user_id)
      values (${viewer.userId}::uuid, ${author.userId}::uuid)
    `;

    const feed = await viewer.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const postBodies = feed.body.posts.map((p: PostResponse) => p.body);
    expect(postBodies).not.toContain(`Post to be blocked ${stamp}`);
  });

  it('5. hides member post when showInFeed = false', async () => {
    const viewer = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'ViewerFeed');
    const author = await signedInAt(amasyaProvinceId, amasyaMerzifonDistrictId, 'AuthorFeed');

    await createMemberPost(author, 'Hidden from feed post', { showInFeed: false });

    const feed = await viewer.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const postBodies = feed.body.posts.map((p: PostResponse) => p.body);
    expect(postBodies).not.toContain('Hidden from feed post');
  });

  it('5a. excludes future-dated posts without pushing current event posts out of the feed page', async () => {
    const viewer = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'ViewerCurrent');
    const author = await signedInAt(amasyaProvinceId, amasyaMerzifonDistrictId, 'AuthorCurrent');

    const currentPost = await createMemberPost(author, 'Current event post');
    const futurePost = await createMemberPost(author, 'Future event post');
    await created.db.sql`
      update posts
      set published_at = now() + interval '100 years'
      where public_id = ${futurePost.publicId}
    `;

    const feed = await viewer.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const postIds = feed.body.posts.map((post: PostResponse) => post.publicId);
    expect(postIds).toContain(currentPost.publicId);
    expect(postIds).not.toContain(futurePost.publicId);
  });

  it('6. shows public post of followed business account with proper business identity', async () => {
    const member = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'FollowerMember');
    const bizOwner = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'BizOwner');

    const biz = await createBusiness(
      bizOwner,
      'Amasya Kahvecisi',
      amasyaProvinceId,
      amasyaMerkezDistrictId,
    );
    await createBusinessPost(bizOwner, biz, 'Amasya Kahvecisi Taze Kavrum');

    // Follow business
    const followRes = await member.agent
      .post(`/api/v1/organizations/${biz.slug}/follow`)
      .set('Origin', ORIGIN);
    expect([200, 201]).toContain(followRes.status);

    const feed = await member.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const matched = feed.body.posts.find(
      (p: PostResponse) => p.body === 'Amasya Kahvecisi Taze Kavrum',
    );
    expect(matched).toBeDefined();
    expect(matched.organization).toBeDefined();
    expect(matched.organization?.name).toBe('Amasya Kahvecisi');
    expect(matched.organization?.slug).toBe(biz.slug);
  });

  it('7. hides post of unfollowed business account', async () => {
    const member = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'NonFollower');
    const bizOwner = await signedInAt(antalyaProvinceId, antalyaMuratpasaDistrictId, 'BizOwner2');

    const biz = await createBusiness(
      bizOwner,
      'Unfollowed Kitap Kafe',
      antalyaProvinceId,
      antalyaMuratpasaDistrictId,
    );
    await createBusinessPost(bizOwner, biz, 'Unfollowed Business Post');

    const feed = await member.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    const postBodies = feed.body.posts.map((p: PostResponse) => p.body);
    expect(postBodies).not.toContain('Unfollowed Business Post');
  });

  it('8. stops showing business post after unfollow', async () => {
    const member = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'UnfollowingMember');
    const bizOwner = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'BizOwner3');

    const biz = await createBusiness(
      bizOwner,
      'Amasya Elma Kafe',
      amasyaProvinceId,
      amasyaMerkezDistrictId,
    );
    await createBusinessPost(bizOwner, biz, 'Amasya Elma Special');

    // Follow
    await member.agent.post(`/api/v1/organizations/${biz.slug}/follow`).set('Origin', ORIGIN);

    const feedBefore = await member.agent.get('/api/v1/feed?limit=20');
    expect(feedBefore.body.posts.map((p: PostResponse) => p.body)).toContain('Amasya Elma Special');

    // Unfollow
    const unfollowRes = await member.agent
      .delete(`/api/v1/organizations/${biz.slug}/follow`)
      .set('Origin', ORIGIN);
    expect([200, 204]).toContain(unfollowRes.status);

    const feedAfter = await member.agent.get('/api/v1/feed?limit=20');
    expect(feedAfter.body.posts.map((p: PostResponse) => p.body)).not.toContain(
      'Amasya Elma Special',
    );
  });

  it('9. hides draft or deleted business posts', async () => {
    const member = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'Member9');
    const bizOwner = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'BizOwner9');

    const biz = await createBusiness(
      bizOwner,
      'Pastane 9',
      amasyaProvinceId,
      amasyaMerkezDistrictId,
    );
    const createdPost = await createBusinessPost(bizOwner, biz, 'Deleted Pastane Post');

    await member.agent.post(`/api/v1/organizations/${biz.slug}/follow`).set('Origin', ORIGIN);

    // Soft delete post with deleted_at timestamp to satisfy constraint
    await created.db.sql`
      update posts set status = 'deleted', deleted_at = now() where public_id = ${createdPost.publicId}
    `;

    const feed = await member.agent.get('/api/v1/feed?limit=20');
    expect(feed.body.posts.map((p: PostResponse) => p.body)).not.toContain('Deleted Pastane Post');
  });

  it('10. deduplicates eligible post to single entry', async () => {
    const member = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'Member10');
    const bizOwner = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'BizOwner10');

    const biz = await createBusiness(
      bizOwner,
      'Dedupe Bistro',
      amasyaProvinceId,
      amasyaMerkezDistrictId,
    );
    await createBusinessPost(bizOwner, biz, 'Dedupe Bistro Special');

    await member.agent.post(`/api/v1/organizations/${biz.slug}/follow`).set('Origin', ORIGIN);

    const feed = await member.agent.get('/api/v1/feed?limit=20');
    const occurrences = feed.body.posts.filter(
      (p: PostResponse) => p.body === 'Dedupe Bistro Special',
    );
    expect(occurrences.length).toBe(1);
  });

  it('11. returns unified feed in strictly chronological order', async () => {
    const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const member = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'ChronoMember');
    const bizOwner = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'ChronoBizOwner');
    const otherMember = await signedInAt(amasyaProvinceId, amasyaMerzifonDistrictId, 'ChronoOther');

    const biz = await createBusiness(
      bizOwner,
      'Chrono Cafe',
      amasyaProvinceId,
      amasyaMerkezDistrictId,
    );
    await member.agent.post(`/api/v1/organizations/${biz.slug}/follow`).set('Origin', ORIGIN);

    const post1 = await createMemberPost(otherMember, `Chrono Member 10:00 ${stamp}`);
    const post2 = await createBusinessPost(bizOwner, biz, `Chrono Business 10:03 ${stamp}`);
    const post3 = await createMemberPost(member, `Chrono Member 10:05 ${stamp}`);

    // Use past timestamps: future posts are intentionally excluded from the feed.
    const chronologyNow = Date.now();
    await created.db
      .sql`update posts set published_at = ${new Date(chronologyNow - 3000).toISOString()}::timestamptz where public_id = ${post1.publicId}`;
    await created.db
      .sql`update posts set published_at = ${new Date(chronologyNow - 2000).toISOString()}::timestamptz where public_id = ${post2.publicId}`;
    await created.db
      .sql`update posts set published_at = ${new Date(chronologyNow - 1000).toISOString()}::timestamptz where public_id = ${post3.publicId}`;

    const feed = await member.agent.get('/api/v1/feed?limit=20');
    const relevantBodies = feed.body.posts
      .map((p: PostResponse) => p.body)
      .filter((b: string | null) => b && b.includes(stamp));

    expect(relevantBodies).toEqual([
      `Chrono Member 10:05 ${stamp}`,
      `Chrono Business 10:03 ${stamp}`,
      `Chrono Member 10:00 ${stamp}`,
    ]);
  });

  it('12. supports deterministic cursor pagination without duplicates or missing posts', async () => {
    const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const member = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'PageMember');
    const otherMember = await signedInAt(amasyaProvinceId, amasyaMerzifonDistrictId, 'PageOther');
    const bizOwner = await signedInAt(amasyaProvinceId, amasyaMerkezDistrictId, 'PageBiz');

    const biz = await createBusiness(
      bizOwner,
      'Page Cafe',
      amasyaProvinceId,
      amasyaMerkezDistrictId,
    );
    await member.agent.post(`/api/v1/organizations/${biz.slug}/follow`).set('Origin', ORIGIN);

    const p1 = await createMemberPost(otherMember, `Pagination 1 ${stamp}`);
    const p2 = await createBusinessPost(bizOwner, biz, `Pagination 2 ${stamp}`);
    const p3 = await createMemberPost(member, `Pagination 3 ${stamp}`);
    const p4 = await createMemberPost(otherMember, `Pagination 4 ${stamp}`);

    // Keep fixtures newer than prior posts, but never in the future.
    const paginationNow = Date.now();
    await created.db
      .sql`update posts set published_at = ${new Date(paginationNow - 4).toISOString()}::timestamptz where public_id = ${p1.publicId}`;
    await created.db
      .sql`update posts set published_at = ${new Date(paginationNow - 3).toISOString()}::timestamptz where public_id = ${p2.publicId}`;
    await created.db
      .sql`update posts set published_at = ${new Date(paginationNow - 2).toISOString()}::timestamptz where public_id = ${p3.publicId}`;
    await created.db
      .sql`update posts set published_at = ${new Date(paginationNow - 1).toISOString()}::timestamptz where public_id = ${p4.publicId}`;

    // Page 1
    const page1 = await member.agent.get('/api/v1/feed?limit=2');
    expect(page1.status).toBe(200);
    expect(page1.body.posts.length).toBe(2);
    expect(page1.body.posts[0].body).toBe(`Pagination 4 ${stamp}`);
    expect(page1.body.posts[1].body).toBe(`Pagination 3 ${stamp}`);
    expect(page1.body.nextCursor).toBeTruthy();

    // Page 2
    const page2 = await member.agent.get(`/api/v1/feed?limit=2&cursor=${page1.body.nextCursor}`);
    expect(page2.status).toBe(200);
    expect(page2.body.posts.length).toBe(2);
    expect(page2.body.posts[0].body).toBe(`Pagination 2 ${stamp}`);
    expect(page2.body.posts[1].body).toBe(`Pagination 1 ${stamp}`);

    const allPublicIds = [...page1.body.posts, ...page2.body.posts].map(
      (p: PostResponse) => p.publicId,
    );
    expect(new Set(allPublicIds).size).toBe(4);
  });
});
