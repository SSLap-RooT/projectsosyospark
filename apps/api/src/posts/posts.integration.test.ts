import { registerMember } from '../auth/test-register-member.js';
import { createTestIpAllocator } from '../auth/test-client-ip.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { ObjectStorageService } from './object-storage.service.js';
import { grantEventPosting } from './test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';
// Dosyaya ait IP bloğu; gerekçe `auth/test-client-ip.ts`.
const nextAuthIp = createTestIpAllocator(12);

type Agent = ReturnType<typeof request.agent>;

interface SignedInUser {
  agent: Agent;
  userId: string;
  eventPublicId?: string;
}

interface PostResponse {
  publicId: string;
  body: string | null;
  media: { id: string; url: string }[];
  likeCount: number;
  commentCount: number;
  likedByViewer: boolean;
}

interface CommentResponse {
  publicId: string;
  body: string;
  viewerCanEdit: boolean;
  viewerCanDelete: boolean;
}

interface PostMediaLimits {
  standard_post_media_limit: number;
  premium_post_media_limit: number;
}

function unique() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    email: `post_${id}@example.com`,
    username: `p_${id.slice(0, 12)}`,
  };
}

function registerBody(firstName = 'Ada') {
  const ids = unique();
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

function pngImage(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgEpHjEpFjgFAABk4A8YCCZIUAAAAASUVORK5CYII=',
    'base64',
  );
}

function jpegImage(): Buffer {
  return Buffer.from(
    '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCbAFAH/9k=',
    'base64',
  );
}

/**
 * A real 2x2 lossy WebP: the upload guard now accepts WebP because phone galleries
 * hand it over directly, so the fixture has to carry a valid RIFF/WEBP signature.
 */
function webpImage(): Buffer {
  return Buffer.from(
    'UklGRjwAAABXRUJQVlA4IDAAAAAQAgCdASoCAAIAAUAmJaACdLoB+AH4AAPIAP7u/5/+oLfJnnz2//r0QeIN+dkAAAA=',
    'base64',
  );
}

describe('API posts integration technical acceptance', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let kepezDistrictId: string;
  let izmirProvinceId: string;
  let konakDistrictId: string;
  let originalPostMediaLimits: PostMediaLimits;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      NODE_ENV: 'test',
      APP_ORIGIN: ORIGIN,
      CORS_ORIGIN: ORIGIN,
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

    const [postMediaLimits] = await created.db.sql<PostMediaLimits[]>`
      select standard_post_media_limit, premium_post_media_limit
      from premium_entitlement_settings
      where id = true
    `;
    if (!postMediaLimits) {
      throw new Error('Premium entitlement settings must exist');
    }
    originalPostMediaLimits = postMediaLimits;
    await created.db.sql`
      update premium_entitlement_settings
      set standard_post_media_limit = 4,
          premium_post_media_limit = 4,
          updated_at = now()
      where id = true
    `;

    const rows = await created.db.sql`
      select
        p.id as province_id,
        p.slug as province_slug,
        d.id as district_id,
        d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez'))
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;

    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id as string;
        if (row.district_slug === 'muratpasa') {
          muratpasaDistrictId = row.district_id as string;
        }
        if (row.district_slug === 'kepez') {
          kepezDistrictId = row.district_id as string;
        }
      }
      if (row.province_slug === 'izmir') {
        izmirProvinceId = row.province_id as string;
        konakDistrictId = row.district_id as string;
      }
    }
  });

  afterAll(async () => {
    if (created && originalPostMediaLimits) {
      await created.db.sql`
        update premium_entitlement_settings
        set standard_post_media_limit = ${originalPostMediaLimits.standard_post_media_limit},
            premium_post_media_limit = ${originalPostMediaLimits.premium_post_media_limit},
            updated_at = now()
        where id = true
      `;
    }
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(
    provinceId: string,
    districtId: string,
    firstName = 'Ada',
    grantPosting = true,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const register = await registerMember(created, agent, registerBody(firstName), nextAuthIp());
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    const user: SignedInUser = { agent, userId: register.body.user.id as string };
    if (grantPosting) {
      const granted = await grantEventPosting(created.db, {
        userId: user.userId,
        provinceId,
        districtId,
      });
      user.eventPublicId = granted.eventPublicId;
    }
    return user;
  }

  async function signedInWithoutLocation(firstName = 'NoScope'): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const register = await registerMember(created, agent, registerBody(firstName), nextAuthIp());
    expect(register.status).toBe(200);
    return { agent, userId: register.body.user.id as string };
  }

  async function createTextPost(
    user: SignedInUser,
    body: string,
    scope: 'province' | 'district' = 'district',
    eventPublicId = user.eventPublicId,
  ): Promise<PostResponse> {
    const response = await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body,
      scope,
      visibility: 'same_city',
      eventPublicId,
      showInFeed: true,
    });
    expect(response.status).toBe(201);
    return response.body.post as PostResponse;
  }

  async function grantAdminRole(
    userId: string,
    role: 'super_admin' | 'province_admin' | 'district_admin',
    provinceId?: string,
    districtId?: string,
  ) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${userId}, ${role}, ${provinceId ?? null}, ${districtId ?? null})
    `;
  }

  async function createManyFeedPosts(
    user: SignedInUser,
    bodies: string[],
  ): Promise<PostResponse[]> {
    const createdPosts: PostResponse[] = [];
    let eventPublicId = user.eventPublicId;
    let usedOnEvent = 0;
    for (const body of bodies) {
      if (!eventPublicId || usedOnEvent >= 2) {
        const extra = await grantEventPosting(created.db, {
          userId: user.userId,
          provinceId: antalyaProvinceId,
          districtId: muratpasaDistrictId,
        });
        eventPublicId = extra.eventPublicId;
        usedOnEvent = 0;
      }
      createdPosts.push(await createTextPost(user, body, 'district', eventPublicId));
      usedOnEvent += 1;
    }
    return createdPosts;
  }

  function eventPostBody(
    user: SignedInUser,
    extra: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return {
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: user.eventPublicId,
      showInFeed: true,
      ...extra,
    };
  }

  async function uploadImage(
    agent: Agent,
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/png',
    body: Buffer = pngImage(),
  ): Promise<string> {
    const response = await agent
      .post('/api/v1/posts/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', mimeType)
      .send(body);
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toContain('no-store');
    return response.body.mediaToken as string;
  }

  it('1. creates a text-only post', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'text only');
    expect(post.body).toBe('text only');
    expect(post.media).toHaveLength(0);
  });

  it('opens tagged recipients from notifications and limits friends across cities and open-to-members changes', async () => {
    const owner = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'Owner', false);
    const local = await signedInAt(antalyaProvinceId, kepezDistrictId, 'Local', false);
    const remote = await signedInAt(izmirProvinceId, konakDistrictId, 'Friend', false);
    const stranger = await signedInAt(izmirProvinceId, konakDistrictId, 'Stranger', false);
    const sql = created.db.sql;
    const suffix = unique().username.replaceAll('_', '-');
    const [category] =
      await sql`insert into interest_categories(slug,name) values(${'cat-' + suffix},'Category') returning id`;
    const [interest] =
      await sql`insert into interests(category_id,slug,name) values(${category!.id},${'tag-' + suffix},'Tag') returning id,public_id`;
    await sql`insert into user_interests(user_id,interest_id) values(${owner.userId},${interest!.id})`;
    await sql`insert into friendships(user_low_id,user_high_id) values (least(${owner.userId}::uuid,${remote.userId}::uuid),greatest(${owner.userId}::uuid,${remote.userId}::uuid))`;
    const name = async (user: SignedInUser) =>
      (await user.agent.get('/api/v1/profile/me')).body.user.profile.username as string;
    const cityPost = async (body: string, visibility: string, friendTagUserIds: string[] = []) => {
      const response = await owner.agent
        .post('/api/v1/posts')
        .set('Origin', ORIGIN)
        .send({
          body,
          visibility,
          friendTagUserIds,
          scope: 'district',
          interestPublicId: interest!.public_id,
          showInFeed: true,
        })
        .expect(201);
      return response.body.post.publicId as string;
    };
    const feed = async (user: SignedInUser) =>
      (await user.agent.get('/api/v1/feed?limit=30').expect(200)).body.posts.map(
        (p: PostResponse) => p.publicId,
      );
    const tagged = await cityPost(
      `Hi @${await name(local)} @${await name(stranger)}`,
      'same_city',
      [remote.userId],
    );
    for (const person of [local, remote]) {
      const notices = await person.agent.get('/api/v1/notifications').expect(200);
      const notice = notices.body.notifications.find(
        (n: { type: string }) => n.type === 'post_mentioned',
      );
      expect(notice).toMatchObject({ entityType: 'post', entityPublicId: tagged });
      await person.agent.get('/api/v1/posts/' + notice.entityPublicId).expect(200);
      await person.agent.get('/api/v1/posts/' + tagged + '/comments').expect(200);
      await person.agent
        .post('/api/v1/posts/' + tagged + '/like')
        .set('Origin', ORIGIN)
        .expect(200);
    }
    expect(await feed(local)).not.toContain(tagged);
    expect(await feed(remote)).toContain(tagged);
    expect(
      (await stranger.agent.get('/api/v1/notifications')).body.notifications,
    ).not.toContainEqual(expect.objectContaining({ entityPublicId: tagged }));
    await stranger.agent.get('/api/v1/posts/' + tagged).expect(404);
    const city = await cityPost('City only', 'same_city');
    expect(await feed(remote)).not.toContain(city);
    await remote.agent.get('/api/v1/posts/' + city).expect(404);
    await sql`insert into friendships(user_low_id,user_high_id) values (least(${owner.userId}::uuid,${local.userId}::uuid),greatest(${owner.userId}::uuid,${local.userId}::uuid))`;
    expect(await feed(local)).toContain(city);
    const friends = await cityPost('Friends only', 'friends');
    expect(await feed(remote)).toContain(friends);
    expect(await feed(stranger)).not.toContain(friends);
    const profilePath = '/api/v1/posts/profile/' + (await name(owner));
    const onProfile = async (user: SignedInUser) =>
      (await user.agent.get(profilePath).expect(200)).body.posts.map(
        (p: PostResponse) => p.publicId,
      );
    expect(await onProfile(local)).toContain(friends);
    expect(await onProfile(owner)).toContain(friends);
    await sql`delete from friendships where user_low_id=least(${owner.userId}::uuid,${local.userId}::uuid) and user_high_id=greatest(${owner.userId}::uuid,${local.userId}::uuid)`;
    expect(await onProfile(local)).not.toContain(friends);
    expect(await feed(local)).not.toContain(friends);
    await local.agent.get('/api/v1/posts/' + friends).expect(404);
    await sql`insert into friendships(user_low_id,user_high_id) values (least(${owner.userId}::uuid,${local.userId}::uuid),greatest(${owner.userId}::uuid,${local.userId}::uuid))`;
    const path = '/api/v1/posts/' + friends;
    await stranger.agent.get(path).expect(404);
    await remote.agent
      .post(path + '/open-to-members')
      .set('Origin', ORIGIN)
      .expect(404);
    await owner.agent
      .post(path + '/open-to-members')
      .set('Origin', ORIGIN)
      .expect(200);
    expect((await stranger.agent.get(path).expect(200)).body.post.membersOnly).toBe(true);
    await stranger.agent.get('/api/v1/public/posts/' + friends).expect(404);
    expect(await feed(remote)).toContain(friends);
    await sql`delete from friendships where user_low_id=least(${owner.userId}::uuid,${remote.userId}::uuid) and user_high_id=greatest(${owner.userId}::uuid,${remote.userId}::uuid)`;
    await remote.agent.get('/api/v1/posts/' + tagged).expect(404);
    expect(await feed(remote)).not.toContain(tagged);
    await sql`insert into user_blocks(blocker_user_id,blocked_user_id) values (${owner.userId},${local.userId})`;
    await local.agent.get(path).expect(404);
    await local.agent.get('/api/v1/posts/' + tagged).expect(404);
    expect(await feed(local)).not.toContain(friends);
  });

  it('reviews profile proposals in current regional scope without changing unrelated settings', async () => {
    const member = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'Original', false);
    const manager = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'Manager', false);
    const outside = await signedInAt(antalyaProvinceId, kepezDistrictId, 'Other', false);
    const admin = await signedInAt(izmirProvinceId, konakDistrictId, 'Super', false);
    await grantAdminRole(manager.userId, 'district_admin', antalyaProvinceId, muratpasaDistrictId);
    await grantAdminRole(outside.userId, 'district_admin', antalyaProvinceId, kepezDistrictId);
    await grantAdminRole(admin.userId, 'super_admin');
    const path = '/api/v1/admin/users/profile-changes/';
    const me = '/api/v1/profile/me';
    const username = unique().username;
    const proposal = { firstName: 'New', lastName: 'Family', username };
    const result = await member.agent
      .patch(me)
      .set('Origin', ORIGIN)
      .send({ ...proposal, bio: 'immediate' })
      .expect(200);
    expect(result.body.user.pendingProfileChange).toMatchObject(proposal);
    expect(result.body.user.profile).toMatchObject({ firstName: 'Original', bio: 'immediate' });
    await member.agent.get(path + 'pending').expect(403);
    const queue = async (user: SignedInUser) =>
      (await user.agent.get(path + 'pending').expect(200)).body.requests as {
        id: string;
        proposed: { username: string };
      }[];
    const request = (await queue(manager)).find((row) => row.proposed.username === username)!;
    expect(request.proposed).toMatchObject(proposal);
    expect(await queue(outside)).not.toContainEqual(expect.objectContaining({ id: request.id }));
    const decide = (user: SignedInUser, id: string, decision = 'approve') =>
      user.agent
        .post(path + id)
        .set('Origin', ORIGIN)
        .send({ decision });
    await decide(outside, request.id).expect(404);
    await decide(manager, request.id).expect(201);
    await decide(admin, request.id).expect(404);
    const refreshed = (await member.agent.get(me)).body.user;
    expect(refreshed.profile).toMatchObject(proposal);
    expect(refreshed.pendingProfileChange).toBeNull();
    await member.agent.patch(me).set('Origin', ORIGIN).send({ firstName: 'Review' }).expect(200);
    const [pending] = await created.db
      .sql`select id from pending_profile_changes where user_id=${member.userId}`;
    await decide(admin, pending!.id, 'reject').expect(201);
    expect((await member.agent.get(me)).body.user.profile.firstName).toBe('New');
    const [audit] = await created.db
      .sql`select count(*)::int as n from admin_audit_events where target_public_id=${member.userId} and action in ('profile.change_approved','profile.change_rejected')`;
    expect(audit!.n).toBe(2);
    const province = await signedInAt(antalyaProvinceId, kepezDistrictId, 'Province', false);
    await grantAdminRole(province.userId, 'province_admin', antalyaProvinceId);
    const fresh = unique().username;
    await member.agent.patch(me).set('Origin', ORIGIN).send({ username: fresh }).expect(200);
    const oldId = (await queue(province)).find((row) => row.proposed.username === fresh)!.id;
    await member.agent
      .patch(me)
      .set('Origin', ORIGIN)
      .send({ username: fresh, firstName: 'Updated' })
      .expect(200);
    await decide(province, oldId).expect(404);
    const replacement = (await queue(province)).find((row) => row.proposed.username === fresh)!.id;
    await created.db
      .sql`update user_profiles set username=${fresh}, normalized_username=${fresh.toLowerCase()} where user_id=${outside.userId}`;
    await decide(province, replacement).expect(409);
    expect((await member.agent.get(me)).body.user.profile).toMatchObject(proposal);
    await decide(province, replacement, 'reject').expect(201);
    expect((await member.agent.get(me)).body.user.pendingProfileChange).toBeNull();
  });

  it('offers three daily interest posts, persists profile selection and enforces concurrent quota and audience', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'FreePost', false);
    const suffix = unique().username.replaceAll('_', '-');
    const [category] = await created.db.sql`
      insert into interest_categories (slug, name) values (${`category-${suffix}`}, 'Quota test') returning id
    `;
    const rows = await created.db.sql`
      insert into interests (category_id, slug, name) values
      (${category!.id}, ${`hiking-${suffix}`}, 'Hiking'),
      (${category!.id}, ${`music-${suffix}`}, 'Music') returning public_id
    `;
    const first = rows[0]!.public_id as string;
    const second = rows[1]!.public_id as string;
    const select = await user.agent
      .put('/api/v1/survey/interests')
      .set('Origin', ORIGIN)
      .send({ interestPublicIds: [first, second] });
    expect(select.status).toBe(200);
    const replace = await user.agent
      .put('/api/v1/survey/interests')
      .set('Origin', ORIGIN)
      .send({ interestPublicIds: [second] });
    expect(replace.status).toBe(200);
    const profileInterests = await user.agent.get('/api/v1/survey/interests');
    expect(profileInterests.status).toBe(200);
    expect(
      profileInterests.body.interests.find(
        (interest: { publicId: string }) => interest.publicId === first,
      ).selected,
    ).toBe(false);
    expect(
      profileInterests.body.interests.find(
        (interest: { publicId: string }) => interest.publicId === second,
      ).selected,
    ).toBe(true);
    const before = await user.agent.get('/api/v1/posts/eligibility');
    expect(before.status).toBe(200);
    expect(before.body).toMatchObject({
      canPost: true,
      events: [],
      interestPostsToday: 0,
      interestPostsDailyLimit: 3,
    });
    expect(
      before.body.interests.map((interest: { publicId: string }) => interest.publicId),
    ).toEqual([second]);
    expect(
      (
        await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
          body: 'Unselected interest',
          scope: 'district',
          visibility: 'same_city',
          interestPublicId: first,
        })
      ).status,
    ).toBe(403);
    const mediaToken = await uploadImage(user.agent);
    const firstResponse = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({
        body: 'Interest media post',
        scope: 'district',
        visibility: 'same_city',
        interestPublicId: second,
        mediaTokens: [mediaToken],
        showInFeed: true,
      });
    expect(firstResponse.status).toBe(201);
    const responses = [
      firstResponse,
      ...(await Promise.all(
        [2, 3, 4].map((index) =>
          user.agent
            .post('/api/v1/posts')
            .set('Origin', ORIGIN)
            .send({
              body: `Free interest post ${index}`,
              scope: 'district',
              visibility: 'same_city',
              interestPublicId: second,
              showInFeed: true,
            }),
        ),
      )),
    ];
    expect(responses.map((response) => response.status).sort()).toEqual([201, 201, 201, 403]);
    expect(responses.find((response) => response.status === 403)?.body.code).toBe(
      'INTEREST_POST_DAILY_LIMIT_EXCEEDED',
    );
    const after = await user.agent.get('/api/v1/posts/eligibility');
    expect(after.status).toBe(200);
    expect(after.body).toMatchObject({
      canPost: false,
      interestPostsToday: 3,
      interestPostsDailyLimit: 3,
    });
    const post = responses.find((response) => response.status === 201)!.body.post;
    expect(post.interest).toMatchObject({ publicId: second, name: 'Music' });
    const [authorProfile] = await created.db
      .sql`select username from user_profiles where user_id=${user.userId}`;
    const reader = await signedInAt(
      antalyaProvinceId,
      muratpasaDistrictId,
      'InterestReader',
      false,
    );
    expect((await user.agent.get(`/api/v1/posts/${post.publicId}`)).status).toBe(200);
    expect((await reader.agent.get(`/api/v1/posts/${post.publicId}`)).status).toBe(404);
    expect((await reader.agent.get(post.media[0].url)).status).toBe(404);
    const hiddenProfile = await reader.agent.get(
      `/api/v1/posts/profile/${authorProfile!.username}`,
    );
    expect(hiddenProfile.status).toBe(200);
    expect(hiddenProfile.body.posts.map((item: PostResponse) => item.publicId)).not.toContain(
      post.publicId,
    );
    const deniedLike = await reader.agent
      .post(`/api/v1/posts/${post.publicId}/like`)
      .set('Origin', ORIGIN);
    expect(deniedLike.status).toBe(404);
    const deniedComments = await reader.agent.get(`/api/v1/posts/${post.publicId}/comments`);
    expect(deniedComments.status).toBe(404);
    const hiddenFeed = await reader.agent.get('/api/v1/feed?limit=30');
    expect(hiddenFeed.status).toBe(200);
    expect(hiddenFeed.body.posts.map((item: PostResponse) => item.publicId)).not.toContain(
      post.publicId,
    );
    expect(
      (
        await reader.agent
          .put('/api/v1/survey/interests')
          .set('Origin', ORIGIN)
          .send({ interestPublicIds: [first] })
      ).status,
    ).toBe(200);
    expect((await reader.agent.get(`/api/v1/posts/${post.publicId}`)).status).toBe(404);
    expect(
      (
        await reader.agent
          .put('/api/v1/survey/interests')
          .set('Origin', ORIGIN)
          .send({ interestPublicIds: [second] })
      ).status,
    ).toBe(200);
    expect((await reader.agent.get(`/api/v1/posts/${post.publicId}`)).status).toBe(200);
    const visibleFeed = await reader.agent.get('/api/v1/feed?limit=30');
    expect(visibleFeed.status).toBe(200);
    expect(visibleFeed.body.posts.map((item: PostResponse) => item.publicId)).toContain(
      post.publicId,
    );
    expect((await reader.agent.get(post.media[0].url)).status).toBe(200);
    const visibleProfile = await reader.agent.get(
      `/api/v1/posts/profile/${authorProfile!.username}`,
    );
    expect(visibleProfile.status).toBe(200);
    expect(visibleProfile.body.posts.map((item: PostResponse) => item.publicId)).toContain(
      post.publicId,
    );
    expect(
      (
        await reader.agent
          .put('/api/v1/survey/interests')
          .set('Origin', ORIGIN)
          .send({ interestPublicIds: [first] })
      ).status,
    ).toBe(200);
    expect((await reader.agent.get(`/api/v1/posts/${post.publicId}`)).status).toBe(404);
    await user.agent
      .put('/api/v1/survey/interests')
      .set('Origin', ORIGIN)
      .send({ interestPublicIds: [first, second] });
    expect(
      (
        await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
          body: 'Different interest, same daily quota',
          scope: 'district',
          visibility: 'same_city',
          interestPublicId: first,
        })
      ).status,
    ).toBe(403);
    await created.db
      .sql`update posts set created_at=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' - interval '1 second' where author_user_id=${user.userId}`;
    const nextDay = await user.agent.get('/api/v1/posts/eligibility');
    expect(nextDay.body).toMatchObject({
      canPost: true,
      interestPostsToday: 0,
      interestPostsDailyLimit: 3,
    });
  });

  it('applies premium and super-admin configured daily interest allowances immediately', async () => {
    const standard = await signedInAt(
      antalyaProvinceId,
      muratpasaDistrictId,
      'StandardQuota',
      false,
    );
    const premium = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'PremiumQuota', false);
    const admin = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'QuotaAdmin', false);
    await grantAdminRole(admin.userId, 'super_admin');
    const [plan] = await created.db.sql`select id from premium_plans limit 1`;
    await created.db.sql`insert into user_premium_subscriptions
      (user_id,plan_id,status,starts_at,expires_at,grant_source,granted_by_user_id,grant_reason)
      values (${premium.userId},${plan!.id},'active',now()-interval '2 days',now()+interval '1 day','admin',${admin.userId},'Quota test fixture')`;
    const settings = await admin.agent.get('/api/v1/admin/premium/settings');
    expect(settings.status).toBe(200);
    expect(settings.body.settings).toMatchObject({
      standardInterestPostDailyLimit: 3,
      premiumInterestPostDailyLimit: 6,
    });
    expect(
      (await standard.agent.get('/api/v1/posts/eligibility')).body.interestPostsDailyLimit,
    ).toBe(3);
    expect(
      (await premium.agent.get('/api/v1/posts/eligibility')).body.interestPostsDailyLimit,
    ).toBe(6);
    const [premiumInterest] = await created.db
      .sql`select id,public_id from interests where active=true limit 1`;
    await created.db
      .sql`insert into user_interests (user_id,interest_id) values (${premium.userId},${premiumInterest!.id}) on conflict do nothing`;
    const premiumResponses = await Promise.all(
      Array.from({ length: 7 }, (_, index) =>
        premium.agent
          .post('/api/v1/posts')
          .set('Origin', ORIGIN)
          .send({
            body: `Premium interest post ${index}`,
            scope: 'district',
            visibility: 'same_city',
            interestPublicId: premiumInterest!.public_id,
          }),
      ),
    );
    expect(premiumResponses.map((response) => response.status).sort()).toEqual([
      201, 201, 201, 201, 201, 201, 403,
    ]);
    await created.db
      .sql`update posts set created_at=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' - interval '1 second' where author_user_id=${premium.userId}`;
    const payload = { standardInterestPostDailyLimit: 0, premiumInterestPostDailyLimit: 2 };
    expect(
      (
        await standard.agent
          .patch('/api/v1/admin/premium/settings')
          .set('Origin', ORIGIN)
          .send(payload)
      ).status,
    ).toBe(403);
    expect(
      (
        await admin.agent
          .patch('/api/v1/admin/premium/settings')
          .set('Origin', ORIGIN)
          .send({ standardInterestPostDailyLimit: -1 })
      ).status,
    ).toBe(400);
    try {
      const updated = await admin.agent
        .patch('/api/v1/admin/premium/settings')
        .set('Origin', ORIGIN)
        .send(payload);
      expect(updated.status).toBe(200);
      expect(updated.body.settings).toMatchObject(payload);
      const [interest] = await created.db
        .sql`select id,public_id from interests where active=true limit 1`;
      for (const member of [standard, premium]) {
        await created.db
          .sql`insert into user_interests (user_id,interest_id) values (${member.userId},${interest!.id}) on conflict do nothing`;
      }
      const standardEligibility = await standard.agent.get('/api/v1/posts/eligibility');
      expect(standardEligibility.body).toMatchObject({
        canPost: false,
        interestPostsDailyLimit: 0,
      });
      expect(
        (await premium.agent.get('/api/v1/posts/eligibility')).body.interestPostsDailyLimit,
      ).toBe(2);
      const create = (member: SignedInUser) =>
        member.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
          body: 'Configured quota',
          scope: 'district',
          visibility: 'same_city',
          interestPublicId: interest!.public_id,
        });
      expect((await create(standard)).status).toBe(403);
      expect((await create(premium)).status).toBe(201);
      expect((await create(premium)).status).toBe(201);
      expect((await create(premium)).status).toBe(403);
      await created.db
        .sql`update user_premium_subscriptions set expires_at=now()-interval '1 day' where user_id=${premium.userId}`;
      expect(
        (await premium.agent.get('/api/v1/posts/eligibility')).body.interestPostsDailyLimit,
      ).toBe(0);
      const audit = await created.db
        .sql`select id from admin_audit_events where actor_user_id=${admin.userId} and action='premium.settings.update'`;
      expect(audit.length).toBeGreaterThan(0);
    } finally {
      await created.db
        .sql`update premium_entitlement_settings set standard_interest_post_daily_limit=3,premium_interest_post_daily_limit=6 where id=true`;
    }
  });

  it('1a. denies feed post creation without a verified event check-in', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'NoCheckin', false);
    const response = await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body: 'blocked',
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: '00000000-0000-4000-8000-000000000099',
    });
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('POSTING_EVENT_NOT_FOUND');
  });

  it('1b. denies feed post creation for participation without check-in', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'OnlyJoined', false);
    const registered = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
      attendance: 'registered',
    });
    const response = await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body: 'still blocked',
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: registered.eventPublicId,
    });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('POSTING_EVENT_ATTENDANCE_REQUIRED');
  });

  it('1c. allows feed post creation for a checked-in user', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'CheckedIn');
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { body: 'allowed', visibility: 'friends' }));
    expect(response.status).toBe(201);
    expect(response.body.post.body).toBe('allowed');
    expect(response.body.post.visibility).toBe('friends');
  });

  it('1e. rejects self-present attendance until it is verified', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'SelfPresent', false);
    const granted = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
      attendance: 'self_present',
    });
    user.eventPublicId = granted.eventPublicId;
    const eligibility = await user.agent.get('/api/v1/posts/eligibility');
    expect(eligibility.status).toBe(200);
    expect(eligibility.body.canPost).toBe(false);
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { body: 'unverified attendance is blocked' }));
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('POSTING_EVENT_ATTENDANCE_REQUIRED');
  });

  it('1f. eligibility stays locked for registered-only participation', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'EligJoin', false);
    await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
      attendance: 'registered',
    });
    const eligibility = await user.agent.get('/api/v1/posts/eligibility');
    expect(eligibility.status).toBe(200);
    expect(eligibility.body.canPost).toBe(false);
    expect(eligibility.body.reason).toBe('event_attendance_required');
  });

  it('1d. rejects public visibility on new feed posts', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'NoPublic');
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { body: 'public bypass', visibility: 'public' }));
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('2. creates an image-only post', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const mediaToken = await uploadImage(user.agent);
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { body: null, mediaTokens: [mediaToken] }));
    expect(response.status).toBe(201);
    expect(response.body.post.body).toBeNull();
    expect(response.body.post.media).toHaveLength(1);
  });

  it('3. rejects creating a post when body and media are both empty', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { body: '   ', mediaTokens: [] }));
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('4. accepts four images on a post', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const tokens = await Promise.all([0, 1, 2, 3].map(() => uploadImage(user.agent)));
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { mediaTokens: tokens }));
    expect(response.status).toBe(201);
    expect(response.body.post.media).toHaveLength(4);
  });

  it('5. rejects the fifth image on a post', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const tokens = await Promise.all([0, 1, 2, 3, 4].map(() => uploadImage(user.agent)));
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { mediaTokens: tokens }));
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  // WebP used to be rejected here; Android galleries hand it over directly, so it is
  // accepted now and GIF carries the "unsupported type" assertions instead.
  it('6. accepts JPEG, PNG and WebP images and rejects GIF input', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const tokens = await Promise.all([
      uploadImage(user.agent, 'image/jpeg', jpegImage()),
      uploadImage(user.agent, 'image/png', pngImage()),
      // Android galleries hand WebP files over directly; it used to be rejected.
      uploadImage(user.agent, 'image/webp', webpImage()),
    ]);
    expect(tokens).toHaveLength(3);
    const forbidden = await user.agent
      .post('/api/v1/posts/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/gif')
      .set('X-Upload-Filename', 'not-allowed.gif')
      .send(Buffer.from('GIF89a000000', 'ascii'));
    expect(forbidden.status).toBe(415);
    expect(forbidden.body.code).toBe('UPLOAD_FILE_TYPE_FORBIDDEN');
    const [event] = await created.db.sql<{ user_id: string; outcome: string; filename: string }[]>`
      select user_id, outcome::text, metadata->>'filename' as filename
      from security_events
      where user_id = ${user.userId} and event_type = 'media.invalid_format'
      order by created_at desc limit 1
    `;
    expect(event).toEqual({
      user_id: user.userId,
      outcome: 'denied',
      filename: 'not-allowed.gif',
    });
    const denied = await user.agent.get('/api/v1/admin/suspicious-uploads');
    expect(denied.status).toBe(403);
    await grantAdminRole(user.userId, 'super_admin');
    const listed = await user.agent.get('/api/v1/admin/suspicious-uploads');
    expect(listed.status).toBe(200);
    expect(listed.headers['cache-control']).toBe('no-store');
    const [profile] = await created.db.sql<{ username: string }[]>`
      select username from user_profiles where user_id = ${user.userId}
    `;
    expect(listed.body.events).toContainEqual(
      expect.objectContaining({
        userId: user.userId,
        username: profile!.username,
        filename: 'not-allowed.gif',
        outcome: 'denied',
      }),
    );
  });

  it('7. rejects invalid MIME types', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const response = await user.agent
      .post('/api/v1/posts/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/gif')
      .send(pngImage());
    expect(response.status).toBe(415);
  });

  it('8. rejects MIME and file signature mismatch', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const response = await user.agent
      .post('/api/v1/posts/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/jpeg')
      .send(pngImage());
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('MEDIA_MIME_MISMATCH');
  });

  it('9. rejects client supplied provinceId or districtId on create', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const provinceResponse = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { body: 'bad province', provinceId: izmirProvinceId }));
    const districtResponse = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { body: 'bad district', districtId: konakDistrictId }));
    expect(provinceResponse.status).toBe(400);
    expect(districtResponse.status).toBe(400);
    expect(provinceResponse.body.code).toBe('VALIDATION_FAILED');
    expect(districtResponse.body.code).toBe('VALIDATION_FAILED');
  });

  it('10. rejects feed and create for an authenticated user without ViewerScope', async () => {
    const user = await signedInWithoutLocation();
    const feed = await user.agent.get('/api/v1/feed');
    const create = await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body: 'no scope',
      scope: 'district',
      visibility: 'same_city',
      eventPublicId: '00000000-0000-4000-8000-000000000099',
    });
    expect(feed.status).toBe(409);
    expect(create.status).toBe(409);
    expect(feed.body.code).toBe('LOCATION_REQUIRED');
    expect(create.body.code).toBe('LOCATION_REQUIRED');
  });

  it('11. shows province scope posts in another district of the same province', async () => {
    const muratpasa = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const kepez = await signedInAt(antalyaProvinceId, kepezDistrictId);
    await createTextPost(muratpasa, 'province visibility', 'province');
    const feed = await kepez.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    expect(feed.body.posts.map((post: PostResponse) => post.body)).toContain('province visibility');
  });

  it('12. shows district scope posts in another district of the same province', async () => {
    const muratpasa = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const kepez = await signedInAt(antalyaProvinceId, kepezDistrictId);
    await createTextPost(muratpasa, 'district visibility', 'district');
    const feed = await kepez.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    expect(feed.body.posts.map((post: PostResponse) => post.body)).toContain('district visibility');
  });

  it('13. hides posts from another province', async () => {
    const antalya = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const izmir = await signedInAt(izmirProvinceId, konakDistrictId);
    await createTextPost(antalya, 'other province hidden', 'province');
    const feed = await izmir.agent.get('/api/v1/feed?limit=20');
    expect(feed.status).toBe(200);
    expect(feed.body.posts.map((post: PostResponse) => post.body)).not.toContain(
      'other province hidden',
    );
  });

  it('14. ignores URL query geo parameters and keeps ViewerScope as the access scope', async () => {
    const antalya = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const izmir = await signedInAt(izmirProvinceId, konakDistrictId);
    await createTextPost(izmir, 'query scope attack', 'province');
    const feed = await antalya.agent.get(
      `/api/v1/feed?provinceId=${izmirProvinceId}&districtId=${konakDistrictId}&limit=20`,
    );
    expect(feed.status).toBe(200);
    expect(feed.body.posts.map((post: PostResponse) => post.body)).not.toContain(
      'query scope attack',
    );
  });

  it('15. returns stable cursor pagination ordering for equal timestamps', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const posts = await createManyFeedPosts(
      user,
      [0, 1, 2, 3, 4].map((index) => `stable ${index}`),
    );
    const stablePublishedAt = new Date(Date.now() - 1000).toISOString();
    const olderPublishedAt = '2000-01-15T10:00:00.000Z';
    await created.db.sql`
      update posts
      set published_at = ${olderPublishedAt}::timestamptz
      where status = 'published'
        and province_id = ${antalyaProvinceId}
        and public_id <> all(${posts.map((post) => post.publicId)}::uuid[])
    `;
    await created.db.sql`
      update posts
      set published_at = ${stablePublishedAt}::timestamptz
      where public_id = any(${posts.map((post) => post.publicId)}::uuid[])
    `;

    const expected = [...posts]
      .map((post) => post.publicId)
      .sort()
      .reverse();
    const first = await user.agent.get('/api/v1/feed?limit=2');
    const second = await user.agent.get(`/api/v1/feed?limit=2&cursor=${first.body.nextCursor}`);
    const third = await user.agent.get(`/api/v1/feed?limit=2&cursor=${second.body.nextCursor}`);
    const received = [...first.body.posts, ...second.body.posts, ...third.body.posts]
      .filter((post: PostResponse) => expected.includes(post.publicId))
      .map((post: PostResponse) => post.publicId);
    expect(received).toEqual(expected);
  });

  it('16. does not duplicate or lose records across cursor pages', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const createdPosts = await createManyFeedPosts(
      user,
      [0, 1, 2, 3, 4, 5].map((index) => `page ${index}`),
    );
    const pagePublishedAt = new Date(Date.now() - 1000).toISOString();
    const olderPublishedAt = '2000-02-15T10:00:00.000Z';
    await created.db.sql`
      update posts
      set published_at = ${olderPublishedAt}::timestamptz
      where status = 'published'
        and province_id = ${antalyaProvinceId}
        and public_id <> all(${createdPosts.map((post) => post.publicId)}::uuid[])
    `;
    await created.db.sql`
      update posts
      set published_at = ${pagePublishedAt}::timestamptz
      where public_id = any(${createdPosts.map((post) => post.publicId)}::uuid[])
    `;
    const collected: string[] = [];
    let cursor: string | null = null;
    do {
      const response = await user.agent.get(
        `/api/v1/feed?limit=2${cursor ? `&cursor=${cursor}` : ''}`,
      );
      expect(response.status).toBe(200);
      collected.push(
        ...response.body.posts
          .filter((post: PostResponse) =>
            createdPosts.some((createdPost) => createdPost.publicId === post.publicId),
          )
          .map((post: PostResponse) => post.publicId),
      );
      cursor = response.body.nextCursor;
    } while (cursor && collected.length < createdPosts.length);

    expect(new Set(collected).size).toBe(createdPosts.length);
    expect(collected.sort()).toEqual(createdPosts.map((post) => post.publicId).sort());
  });

  it('17. lets a user delete their own post', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'own delete');
    const response = await user.agent
      .delete(`/api/v1/posts/${post.publicId}`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });

  it('18. does not let another user delete someone else’s post', async () => {
    const owner = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const other = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(owner, 'not yours');
    const response = await other.agent
      .delete(`/api/v1/posts/${post.publicId}`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(200);

    const detail = await owner.agent.get(`/api/v1/posts/${post.publicId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.post.body).toBe('not yours');
  });

  it('19. removes a deleted post from feed and detail endpoints', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'gone soon');
    await user.agent.delete(`/api/v1/posts/${post.publicId}`).set('Origin', ORIGIN);
    const feed = await user.agent.get('/api/v1/feed?limit=20');
    const detail = await user.agent.get(`/api/v1/posts/${post.publicId}`);
    expect(feed.body.posts.map((item: PostResponse) => item.publicId)).not.toContain(post.publicId);
    expect(detail.status).toBe(404);
  });

  it('20. hides hidden and deleted posts from normal users', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const hidden = await createTextPost(user, 'hidden row');
    const deleted = await createTextPost(user, 'deleted row');
    await created.db.sql`
      update posts
      set status = 'hidden'
      where public_id = ${hidden.publicId}
    `;
    await created.db.sql`
      update posts
      set status = 'deleted', deleted_at = now()
      where public_id = ${deleted.publicId}
    `;
    const feed = await user.agent.get('/api/v1/feed?limit=20');
    const bodies = feed.body.posts.map((post: PostResponse) => post.body);
    expect(bodies).not.toContain('hidden row');
    expect(bodies).not.toContain('deleted row');
    expect((await user.agent.get(`/api/v1/posts/${hidden.publicId}`)).status).toBe(404);
    expect((await user.agent.get(`/api/v1/posts/${deleted.publicId}`)).status).toBe(404);
  });

  it('21. enforces media ownership on post create', async () => {
    const owner = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const other = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const token = await uploadImage(owner.agent);
    const response = await other.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(other, { mediaTokens: [token] }));
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('MEDIA_NOT_FOUND');
  });

  it('22. does not create a partial post when storage upload fails', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const storage = created.app.get(ObjectStorageService);
    const putSpy = vi.spyOn(storage, 'putObject').mockRejectedValueOnce(new Error('storage down'));
    const before = await countPostsForUser(user.userId);
    const response = await user.agent
      .post('/api/v1/posts/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    const after = await countPostsForUser(user.userId);
    expect(response.status).toBe(500);
    expect(after).toBe(before);
    putSpy.mockRestore();
  });

  it('23. abandons pending uploads after a failed create transaction path', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const storage = created.app.get(ObjectStorageService);
    const deleteSpy = vi.spyOn(storage, 'deleteObject');
    const token = await uploadImage(user.agent);
    const response = await user.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(user, { mediaTokens: [token, token] }));
    const uploadRows = await created.db.sql`
      select status
      from post_media_uploads
      where id = ${token}
    `;
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('MEDIA_NOT_FOUND');
    expect(uploadRows[0]?.status).toBe('abandoned');
    expect(deleteSpy).toHaveBeenCalledTimes(1);
    deleteSpy.mockRestore();
  });

  it('24. preserves geo scope on the media endpoint', async () => {
    const antalya = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const izmir = await signedInAt(izmirProvinceId, konakDistrictId);
    const token = await uploadImage(antalya.agent);
    const create = await antalya.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send(eventPostBody(antalya, { mediaTokens: [token] }));
    const post = create.body.post as PostResponse;
    const ownerMedia = await antalya.agent.get(post.media[0]?.url ?? '');
    const outsiderMedia = await izmir.agent.get(post.media[0]?.url ?? '');
    expect(ownerMedia.status).toBe(200);
    expect(ownerMedia.headers['cache-control']).toContain('private, max-age=300');
    expect(ownerMedia.headers.vary).toContain('Cookie');
    expect(outsiderMedia.status).toBe(404);
  });

  it('25. sets Cache-Control no-store on authenticated post endpoints', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'cache headers');
    const feed = await user.agent.get('/api/v1/feed?limit=10');
    const detail = await user.agent.get(`/api/v1/posts/${post.publicId}`);
    const del = await user.agent.delete(`/api/v1/posts/${post.publicId}`).set('Origin', ORIGIN);
    expect(feed.headers['cache-control']).toContain('no-store');
    expect(detail.headers['cache-control']).toContain('no-store');
    expect(del.headers['cache-control']).toContain('no-store');
  });

  it('26. validates feed limit bounds and rejects invalid cursors', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const low = await user.agent.get('/api/v1/feed?limit=0');
    const high = await user.agent.get('/api/v1/feed?limit=31');
    const invalidCursor = await user.agent.get('/api/v1/feed?cursor=not-a-valid-cursor');
    expect(low.status).toBe(400);
    expect(high.status).toBe(400);
    expect(invalidCursor.status).toBe(400);
    expect(invalidCursor.body.code).toBe('FEED_CURSOR_INVALID');
  });

  it('27. likes and unlikes posts idempotently while keeping counters consistent', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'like me');
    const firstLike = await user.agent
      .post(`/api/v1/posts/${post.publicId}/like`)
      .set('Origin', ORIGIN);
    const secondLike = await user.agent
      .post(`/api/v1/posts/${post.publicId}/like`)
      .set('Origin', ORIGIN);
    const firstUnlike = await user.agent
      .delete(`/api/v1/posts/${post.publicId}/like`)
      .set('Origin', ORIGIN);
    const secondUnlike = await user.agent
      .delete(`/api/v1/posts/${post.publicId}/like`)
      .set('Origin', ORIGIN);

    expect(firstLike.status).toBe(200);
    expect(firstLike.body.post.likeCount).toBe(1);
    expect(firstLike.body.post.likedByViewer).toBe(true);
    expect(secondLike.body.post.likeCount).toBe(1);
    expect(firstUnlike.body.post.likeCount).toBe(0);
    expect(firstUnlike.body.post.likedByViewer).toBe(false);
    expect(secondUnlike.body.post.likeCount).toBe(0);
    expect(await countLikes(post.publicId)).toBe(0);
  });

  it('28. enforces the same-user like unique constraint', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'unique like');
    await user.agent.post(`/api/v1/posts/${post.publicId}/like`).set('Origin', ORIGIN);
    await user.agent.post(`/api/v1/posts/${post.publicId}/like`).set('Origin', ORIGIN);
    const rows = await created.db.sql`
      select count(*)::int as count
      from post_likes pl
      join posts p on p.id = pl.post_id
      where p.public_id = ${post.publicId}
    `;
    expect(rows[0]?.count).toBe(1);
  });

  it('29. rejects interactions for posts outside ViewerScope or hidden/deleted posts', async () => {
    const antalya = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const izmir = await signedInAt(izmirProvinceId, konakDistrictId);
    const otherProvince = await createTextPost(izmir, 'izmir interaction', 'province');
    const hidden = await createTextPost(antalya, 'hidden interaction');
    const deleted = await createTextPost(antalya, 'deleted interaction');
    await created.db.sql`update posts set status = 'hidden' where public_id = ${hidden.publicId}`;
    await created.db.sql`
      update posts set status = 'deleted', deleted_at = now() where public_id = ${deleted.publicId}
    `;

    const likeOther = await antalya.agent
      .post(`/api/v1/posts/${otherProvince.publicId}/like`)
      .set('Origin', ORIGIN);
    const commentOther = await antalya.agent
      .post(`/api/v1/posts/${otherProvince.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'nope' });
    const likeHidden = await antalya.agent
      .post(`/api/v1/posts/${hidden.publicId}/like`)
      .set('Origin', ORIGIN);
    const commentDeleted = await antalya.agent
      .post(`/api/v1/posts/${deleted.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'nope' });

    expect(likeOther.status).toBe(404);
    expect(commentOther.status).toBe(404);
    expect(likeHidden.status).toBe(404);
    expect(commentDeleted.status).toBe(404);
  });

  it('29a. notifies the owner of likes and comments with the acting user identity', async () => {
    const owner = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const actor = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(owner, 'notification target');
    const liked = await actor.agent
      .post(`/api/v1/posts/${post.publicId}/like`)
      .set('Origin', ORIGIN);
    expect(liked.status).toBe(200);
    const commented = await actor.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'notification comment' });
    expect(commented.status).toBe(201);
    const [profile] = await created.db.sql<{ username: string }[]>`
      select username from user_profiles where user_id = ${actor.userId}
    `;
    const notifications = await owner.agent.get('/api/v1/notifications');
    expect(notifications.status).toBe(200);
    for (const type of ['post_liked', 'post_commented']) {
      expect(notifications.body.notifications).toContainEqual(
        expect.objectContaining({
          type,
          entityPublicId: post.publicId,
          actor: expect.objectContaining({ userId: actor.userId, username: profile!.username }),
        }),
      );
    }
  });

  it('30. creates, validates, edits and soft-deletes own comments', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'comment target');
    const empty = await user.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: '   ' });
    const tooLong = await user.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'x'.repeat(1001) });
    const createdComment = await user.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: '  first comment  ' });
    const comment = createdComment.body.comment as CommentResponse;
    const edited = await user.agent
      .patch(`/api/v1/posts/${post.publicId}/comments/${comment.publicId}`)
      .set('Origin', ORIGIN)
      .send({ body: 'edited comment' });
    const deleted = await user.agent
      .delete(`/api/v1/posts/${post.publicId}/comments/${comment.publicId}`)
      .set('Origin', ORIGIN);
    const list = await user.agent.get(`/api/v1/posts/${post.publicId}/comments`);

    expect(empty.status).toBe(400);
    expect(tooLong.status).toBe(400);
    expect(createdComment.status).toBe(201);
    expect(createdComment.body.comment.body).toBe('first comment');
    expect(createdComment.body.post.commentCount).toBe(1);
    expect(edited.status).toBe(200);
    expect(edited.body.comment.body).toBe('edited comment');
    expect(deleted.status).toBe(200);
    expect(deleted.body.post.commentCount).toBe(0);
    expect(list.body.comments.map((item: CommentResponse) => item.publicId)).not.toContain(
      comment.publicId,
    );
    expect(await countPublishedComments(post.publicId)).toBe(0);
  });

  it('31. hides comment ownership failures behind the safe not-found response', async () => {
    const owner = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const other = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(owner, 'ownership target');
    const createdComment = await owner.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'owner comment' });
    const comment = createdComment.body.comment as CommentResponse;
    const edit = await other.agent
      .patch(`/api/v1/posts/${post.publicId}/comments/${comment.publicId}`)
      .set('Origin', ORIGIN)
      .send({ body: 'stolen' });
    const del = await other.agent
      .delete(`/api/v1/posts/${post.publicId}/comments/${comment.publicId}`)
      .set('Origin', ORIGIN);

    expect(edit.status).toBe(404);
    expect(del.status).toBe(404);
    expect(
      (await owner.agent.get(`/api/v1/posts/${post.publicId}/comments`)).body.comments,
    ).toHaveLength(1);
  });

  it('32. paginates comments without duplicates and preserves feed/detail counters', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'comment pages');
    await created.db.sql`
      update posts
      set published_at = ${new Date().toISOString()}::timestamptz
      where public_id = ${post.publicId}
    `;
    const comments = await Promise.all(
      [0, 1, 2, 3, 4].map((index) =>
        user.agent
          .post(`/api/v1/posts/${post.publicId}/comments`)
          .set('Origin', ORIGIN)
          .send({ body: `comment ${index}` }),
      ),
    );
    const stableCreatedAt = new Date(Date.now() + 102 * 365 * 24 * 60 * 60 * 1000);
    await created.db.sql`
      update post_comments
      set created_at = ${stableCreatedAt.toISOString()}::timestamptz
      where public_id = any(${comments.map((item) => item.body.comment.publicId)}::uuid[])
    `;
    const first = await user.agent.get(`/api/v1/posts/${post.publicId}/comments?limit=2`);
    const second = await user.agent.get(
      `/api/v1/posts/${post.publicId}/comments?limit=2&cursor=${first.body.nextCursor}`,
    );
    const third = await user.agent.get(
      `/api/v1/posts/${post.publicId}/comments?limit=2&cursor=${second.body.nextCursor}`,
    );
    const collected = [...first.body.comments, ...second.body.comments, ...third.body.comments].map(
      (comment: CommentResponse) => comment.publicId,
    );
    const feed = await user.agent.get('/api/v1/feed?limit=20');
    const detail = await user.agent.get(`/api/v1/posts/${post.publicId}`);

    expect(new Set(collected).size).toBe(5);
    expect(first.headers['cache-control']).toContain('no-store');
    expect(
      feed.body.posts.find((item: PostResponse) => item.publicId === post.publicId).commentCount,
    ).toBe(5);
    expect(detail.body.post.commentCount).toBe(5);
    expect(detail.body.post.likeCount).toBe(0);
    expect(detail.body.post.likedByViewer).toBe(false);
  });

  it('33. makes duplicate comment submit with a client mutation id idempotent', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'duplicate comment');
    const clientMutationId = '00000000-0000-4000-8000-000000000123';
    const first = await user.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'once', clientMutationId });
    const second = await user.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'once', clientMutationId });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.comment.publicId).toBe(first.body.comment.publicId);
    expect(second.body.post.commentCount).toBe(1);
    expect(await countPublishedComments(post.publicId)).toBe(1);
  });

  it('34. excludes hidden comments and rejects invalid comment cursors', async () => {
    const user = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const post = await createTextPost(user, 'hidden comment');
    const visible = await user.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'visible comment' });
    const hidden = await user.agent
      .post(`/api/v1/posts/${post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'hidden comment' });
    await created.db.sql`
      update post_comments
      set status = 'hidden'
      where public_id = ${hidden.body.comment.publicId}
    `;
    const list = await user.agent.get(`/api/v1/posts/${post.publicId}/comments`);
    const invalidCursor = await user.agent.get(
      `/api/v1/posts/${post.publicId}/comments?cursor=bad-cursor`,
    );

    expect(list.body.comments.map((item: CommentResponse) => item.publicId)).toEqual([
      visible.body.comment.publicId,
    ]);
    expect(invalidCursor.status).toBe(400);
    expect(invalidCursor.body.code).toBe('COMMENTS_CURSOR_INVALID');
  });

  it('35. lets platform admins soft-delete posts and comments only in their moderation scope', async () => {
    const owner = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const normalUser = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const superAdmin = await signedInAt(izmirProvinceId, konakDistrictId);
    const provinceAdmin = await signedInAt(antalyaProvinceId, kepezDistrictId);
    const districtAdmin = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const wrongDistrictAdmin = await signedInAt(antalyaProvinceId, kepezDistrictId);
    await grantAdminRole(superAdmin.userId, 'super_admin');
    await grantAdminRole(provinceAdmin.userId, 'province_admin', antalyaProvinceId);
    await grantAdminRole(
      districtAdmin.userId,
      'district_admin',
      antalyaProvinceId,
      muratpasaDistrictId,
    );
    await grantAdminRole(
      wrongDistrictAdmin.userId,
      'district_admin',
      antalyaProvinceId,
      kepezDistrictId,
    );

    const posts: PostResponse[] = [];
    for (const body of [
      'owner removal',
      'normal forbidden',
      'super removal',
      'province removal',
      'district removal',
      'wrong district preserved',
      'admin comment removal',
    ]) {
      const posting = await grantEventPosting(created.db, {
        userId: owner.userId,
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
      posts.push(await createTextPost(owner, body, 'district', posting.eventPublicId));
    }
    const commentResponse = await owner.agent
      .post(`/api/v1/posts/${posts[6]!.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'remove this comment' });
    const commentPublicId = commentResponse.body.comment.publicId as string;

    await owner.agent.delete(`/api/v1/posts/${posts[0]!.publicId}`).set('Origin', ORIGIN);
    await normalUser.agent.delete(`/api/v1/posts/${posts[1]!.publicId}`).set('Origin', ORIGIN);
    await superAdmin.agent.delete(`/api/v1/posts/${posts[2]!.publicId}`).set('Origin', ORIGIN);
    await provinceAdmin.agent.delete(`/api/v1/posts/${posts[3]!.publicId}`).set('Origin', ORIGIN);
    await districtAdmin.agent.delete(`/api/v1/posts/${posts[4]!.publicId}`).set('Origin', ORIGIN);
    await wrongDistrictAdmin.agent
      .delete(`/api/v1/posts/${posts[5]!.publicId}`)
      .set('Origin', ORIGIN);
    const commentDelete = await districtAdmin.agent
      .delete(`/api/v1/posts/${posts[6]!.publicId}/comments/${commentPublicId}`)
      .set('Origin', ORIGIN);

    const rows = await created.db.sql<
      { public_id: string; status: string; deleted_at: Date | null; comment_count: number }[]
    >`
      select public_id, status::text, deleted_at, comment_count
      from posts where public_id = any(${posts.map((post) => post.publicId)}::uuid[])
    `;
    const byId = new Map(rows.map((row) => [row.public_id, row]));
    expect(byId.get(posts[0]!.publicId)).toMatchObject({ status: 'deleted' });
    expect(byId.get(posts[1]!.publicId)).toMatchObject({ status: 'published' });
    expect(byId.get(posts[2]!.publicId)).toMatchObject({ status: 'deleted' });
    expect(byId.get(posts[3]!.publicId)).toMatchObject({ status: 'deleted' });
    expect(byId.get(posts[4]!.publicId)).toMatchObject({ status: 'deleted' });
    expect(byId.get(posts[5]!.publicId)).toMatchObject({ status: 'published' });
    expect(byId.get(posts[6]!.publicId)).toMatchObject({ status: 'published', comment_count: 0 });
    expect(byId.get(posts[0]!.publicId)?.deleted_at).not.toBeNull();
    expect(commentDelete.status).toBe(200);

    const [comment] = await created.db.sql<{ status: string; deleted_at: Date | null }[]>`
      select status::text, deleted_at from post_comments where public_id = ${commentPublicId}
    `;
    expect(comment).toMatchObject({ status: 'deleted' });
    expect(comment?.deleted_at).not.toBeNull();

    const audits = await created.db.sql<{ action: string; target_public_id: string }[]>`
      select action, target_public_id from admin_audit_events
      where target_public_id = any(${[
        posts[2]!.publicId,
        posts[3]!.publicId,
        posts[4]!.publicId,
        commentPublicId,
      ]}::text[])
    `;
    expect(audits).toEqual(
      expect.arrayContaining([
        { action: 'post.remove', target_public_id: posts[2]!.publicId },
        { action: 'post.remove', target_public_id: posts[3]!.publicId },
        { action: 'post.remove', target_public_id: posts[4]!.publicId },
        { action: 'comment.remove', target_public_id: commentPublicId },
      ]),
    );
  });

  async function countPostsForUser(userId: string): Promise<number> {
    const rows = await created.db.sql`
      select count(*)::int as count
      from posts
      where author_user_id = ${userId}
    `;
    return rows[0]?.count as number;
  }

  async function countLikes(publicId: string): Promise<number> {
    const rows = await created.db.sql`
      select count(*)::int as count
      from post_likes pl
      join posts p on p.id = pl.post_id
      where p.public_id = ${publicId}
    `;
    return rows[0]?.count as number;
  }

  async function countPublishedComments(publicId: string): Promise<number> {
    const rows = await created.db.sql`
      select count(*)::int as count
      from post_comments pc
      join posts p on p.id = pc.post_id
      where p.public_id = ${publicId}
        and pc.status = 'published'
    `;
    return rows[0]?.count as number;
  }
  it('lists visible post likes for other viewers, paginates and hides blocked identities', async () => {
    const owner = await signedInAt(antalyaProvinceId, muratpasaDistrictId);
    const first = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'First', false);
    const second = await signedInAt(antalyaProvinceId, muratpasaDistrictId, 'Second', false);
    const outside = await signedInAt(izmirProvinceId, konakDistrictId, 'Outside', false);
    const post = await createTextPost(owner, 'Likes directory');
    for (const user of [first, second])
      await user.agent
        .post(`/api/v1/posts/${post.publicId}/like`)
        .set('Origin', ORIGIN)
        .expect(200);
    const page = await owner.agent.get(`/api/v1/posts/${post.publicId}/likes?limit=1`).expect(200);
    expect(page.headers['cache-control']).toContain('no-store');
    expect(page.body.users).toHaveLength(1);
    expect(Object.keys(page.body.users[0]).sort()).toEqual([
      'avatarUrl',
      'displayName',
      'username',
    ]);
    const next = await owner.agent
      .get(
        `/api/v1/posts/${post.publicId}/likes?limit=1&cursor=${encodeURIComponent(page.body.nextCursor)}`,
      )
      .expect(200);
    expect(next.body.users).toHaveLength(1);
    expect(next.body.users[0].username).not.toBe(page.body.users[0].username);
    expect(next.body.nextCursor).toBeNull();
    await first.agent.get(`/api/v1/posts/${post.publicId}/likes`).expect(200);
    await outside.agent.get(`/api/v1/posts/${post.publicId}/likes`).expect(404);
    await request(created.app.getHttpServer())
      .get(`/api/v1/posts/${post.publicId}/likes`)
      .expect(401);
    const target = (await second.agent.get('/api/v1/auth/session')).body.user.profile
      .username as string;
    await owner.agent.post(`/api/v1/users/${target}/block`).set('Origin', ORIGIN).expect(200);
    const filtered = await owner.agent.get(`/api/v1/posts/${post.publicId}/likes`).expect(200);
    expect(filtered.body.users.some((user: { username: string }) => user.username === target)).toBe(
      false,
    );
    await owner.agent.get(`/api/v1/posts/${post.publicId}/likes?limit=51`).expect(400);
    await owner.agent.delete(`/api/v1/posts/${post.publicId}`).set('Origin', ORIGIN).expect(200);
    await owner.agent.get(`/api/v1/posts/${post.publicId}/likes`).expect(404);
  });
});
