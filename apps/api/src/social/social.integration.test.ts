import { registerMember } from '../auth/test-register-member.js';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { grantEventPosting } from '../posts/test-event-posting.js';

const ORIGIN = 'http://127.0.0.1:3000';

function unique(prefix: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    email: `${prefix}_${id}@example.com`,
    username: `${prefix}_${id.slice(0, 12)}`,
  };
}

function registerBody(prefix: string) {
  const ids = unique(prefix);
  return {
    email: ids.email,
    password: 'ValidPass12',
    username: ids.username,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

describe('API social integration', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let izmirProvinceId: string;
  let konakDistrictId: string;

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
      AUTH_RATE_LIMIT_CHANGE_PASSWORD_MAX: '50',
    });
    created = await createApiApp(env);
    // Own the listener for the whole suite: otherwise Supertest closes it after the
    // first request while parallel registration fixtures are still logging in.
    await created.app.listen(0, '127.0.0.1');
    await seedTurkiyeLocations(created.db);

    const rows = await created.db.sql`
      select
        p.id as province_id,
        p.slug as province_slug,
        d.id as district_id,
        d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug = 'muratpasa')
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id as string;
        muratpasaDistrictId = row.district_id as string;
      }
      if (row.province_slug === 'izmir') {
        izmirProvinceId = row.province_id as string;
        konakDistrictId = row.district_id as string;
      }
    }
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function register(prefix: string) {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const response = await registerMember(created, agent, body);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return { agent, body, userId: response.body.user.id as string };
  }

  async function registerAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
    overrides: Record<string, unknown> = {},
  ) {
    const user = await register(prefix);
    if (Object.keys(overrides).length > 0) {
      const update = await user.agent
        .patch('/api/v1/profile/me')
        .set('Origin', ORIGIN)
        .send(overrides);
      expect(update.status).toBe(200);
    }
    const location = await user.agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    const granted = await grantEventPosting(created.db, {
      userId: user.userId,
      provinceId,
      districtId,
    });
    return { ...user, eventPublicId: granted.eventPublicId };
  }

  async function sendRequest(from: Awaited<ReturnType<typeof register>>, toUsername: string) {
    const response = await from.agent
      .post(`/api/v1/users/${toUsername}/friend-request`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(201);
    return response.body.request.publicId as string;
  }

  async function acceptRequest(to: Awaited<ReturnType<typeof register>>, publicId: string) {
    const response = await to.agent
      .post(`/api/v1/friend-requests/${publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(200);
  }

  async function befriend(
    requester: Awaited<ReturnType<typeof register>>,
    recipient: Awaited<ReturnType<typeof register>>,
  ) {
    await acceptRequest(recipient, await sendRequest(requester, recipient.body.username));
  }

  async function createPost(
    user: Awaited<ReturnType<typeof registerAt>>,
    body: string,
    visibility: 'same_city' | 'friends' = 'same_city',
  ) {
    const response = await user.agent.post('/api/v1/posts').set('Origin', ORIGIN).send({
      body,
      scope: 'province',
      visibility,
      eventPublicId: user.eventPublicId,
      showInFeed: true,
    });
    expect(response.status).toBe(201);
    return response.body.post as { publicId: string; body: string };
  }

  it('rejects self friend request', async () => {
    const alice = await register('self');
    const response = await alice.agent
      .post(`/api/v1/users/${alice.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('SELF_RELATION_NOT_ALLOWED');
  });

  it('creates first request and prevents duplicate or reverse pending request races', async () => {
    const alice = await register('dup_a');
    const bob = await register('dup_b');

    const [first, duplicate, reverse] = await Promise.all([
      alice.agent.post(`/api/v1/users/${bob.body.username}/friend-request`).set('Origin', ORIGIN),
      alice.agent.post(`/api/v1/users/${bob.body.username}/friend-request`).set('Origin', ORIGIN),
      bob.agent.post(`/api/v1/users/${alice.body.username}/friend-request`).set('Origin', ORIGIN),
    ]);
    expect(first.status).toBe(201);
    expect(first.body.request.publicId).toBeTruthy();
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.request.publicId).toBe(first.body.request.publicId);
    expect(reverse.status).toBe(201);
    expect(reverse.body.request.publicId).toBe(first.body.request.publicId);
  });

  it('allows requester cancellation only', async () => {
    const alice = await register('cancel_a');
    const bob = await register('cancel_b');
    const requestResponse = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    const publicId = requestResponse.body.request.publicId as string;

    const notRequester = await bob.agent
      .delete(`/api/v1/friend-requests/${publicId}`)
      .set('Origin', ORIGIN);
    expect(notRequester.status).toBe(404);

    const cancelled = await alice.agent
      .delete(`/api/v1/friend-requests/${publicId}`)
      .set('Origin', ORIGIN);
    expect(cancelled.status).toBe(200);

    const aliceProfile = await alice.agent.get(`/api/v1/users/${bob.body.username}`);
    expect(aliceProfile.status).toBe(200);
    expect(aliceProfile.body.user.friendshipStatus).toBe('none');
    expect(aliceProfile.body.user.outgoingRequestPublicId).toBeNull();

    const bobIncoming = await bob.agent.get('/api/v1/friend-requests/incoming');
    expect(bobIncoming.status).toBe(200);
    expect(
      (bobIncoming.body.requests as { publicId: string }[]).some(
        (item) => item.publicId === publicId,
      ),
    ).toBe(false);

    const again = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    expect(again.status).toBe(201);
    expect(again.body.request.publicId).not.toBe(publicId);

    const duplicateCancel = await alice.agent
      .delete(`/api/v1/friend-requests/${publicId}`)
      .set('Origin', ORIGIN);
    expect(duplicateCancel.status).toBe(404);
  });

  it('allows only recipient to accept or reject', async () => {
    const alice = await register('accept_a');
    const bob = await register('accept_b');
    const carol = await register('accept_c');
    const requestResponse = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    const publicId = requestResponse.body.request.publicId as string;

    const stranger = await carol.agent
      .post(`/api/v1/friend-requests/${publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(stranger.status).toBe(404);

    const requester = await alice.agent
      .post(`/api/v1/friend-requests/${publicId}/reject`)
      .set('Origin', ORIGIN);
    expect(requester.status).toBe(404);

    const accepted = await bob.agent
      .post(`/api/v1/friend-requests/${publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(accepted.status).toBe(200);
  });

  it('allows only recipient to reject a pending request', async () => {
    const alice = await register('reject_a');
    const bob = await register('reject_b');
    const publicId = await sendRequest(alice, bob.body.username);

    const rejected = await bob.agent
      .post(`/api/v1/friend-requests/${publicId}/reject`)
      .set('Origin', ORIGIN);
    expect(rejected.status).toBe(200);

    const afterReject = await bob.agent
      .post(`/api/v1/friend-requests/${publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(afterReject.status).toBe(404);
  });

  it('accept creates one friendship, repeated accept is safe, and remove ends friendship', async () => {
    const alice = await register('once_a');
    const bob = await register('once_b');
    const requestResponse = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    const publicId = requestResponse.body.request.publicId as string;

    const accepted = await bob.agent
      .post(`/api/v1/friend-requests/${publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(accepted.status).toBe(200);

    const repeated = await bob.agent
      .post(`/api/v1/friend-requests/${publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(repeated.status).toBe(404);

    const count = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count
      from friendships
      where user_low_id = least(${alice.userId}::uuid, ${bob.userId}::uuid)
        and user_high_id = greatest(${alice.userId}::uuid, ${bob.userId}::uuid)
    `;
    expect(Number(count[0]?.count ?? 0)).toBe(1);

    const removed = await alice.agent
      .delete(`/api/v1/friends/${bob.body.username}`)
      .set('Origin', ORIGIN);
    expect(removed.status).toBe(200);

    const afterRemove = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count
      from friendships
      where user_low_id = least(${alice.userId}::uuid, ${bob.userId}::uuid)
        and user_high_id = greatest(${alice.userId}::uuid, ${bob.userId}::uuid)
    `;
    expect(Number(afterRemove[0]?.count ?? 0)).toBe(0);
  });

  it('block ends friendship and pending requests, rejects new request, then unblock allows requests', async () => {
    const alice = await register('block_a');
    const bob = await register('block_b');
    const carol = await register('block_c');
    const requestResponse = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    await bob.agent
      .post(`/api/v1/friend-requests/${requestResponse.body.request.publicId}/accept`)
      .set('Origin', ORIGIN);

    const blocked = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/block`)
      .set('Origin', ORIGIN);
    expect(blocked.status).toBe(200);

    const pendingForCarol = await sendRequest(carol, alice.body.username);
    const blockCarol = await alice.agent
      .post(`/api/v1/users/${carol.body.username}/block`)
      .set('Origin', ORIGIN);
    expect(blockCarol.status).toBe(200);
    const pendingRows = await created.db.sql<{ status: string }[]>`
      select status from friend_requests where public_id = ${pendingForCarol}
    `;
    expect(pendingRows[0]?.status).toBe('cancelled');

    const blockedRequest = await bob.agent
      .post(`/api/v1/users/${alice.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    expect(blockedRequest.status).toBe(409);

    const unblocked = await alice.agent
      .delete(`/api/v1/users/${bob.body.username}/block`)
      .set('Origin', ORIGIN);
    expect(unblocked.status).toBe(200);

    const afterUnblock = await bob.agent
      .post(`/api/v1/users/${alice.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    expect(afterUnblock.status).toBe(201);
  });

  it('supports unblock, mute and unmute without exposing mute to the other user', async () => {
    const alice = await register('mute_a');
    const bob = await register('mute_b');

    const muted = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/mute`)
      .set('Origin', ORIGIN);
    expect(muted.status).toBe(200);
    const aliceView = await alice.agent.get(`/api/v1/users/${bob.body.username}`);
    const bobView = await bob.agent.get(`/api/v1/users/${alice.body.username}`);
    expect(aliceView.body.user.viewer.mutedByViewer).toBe(true);
    expect(bobView.body.user.viewer.mutedByViewer).toBe(false);

    const unmuted = await alice.agent
      .delete(`/api/v1/users/${bob.body.username}/mute`)
      .set('Origin', ORIGIN);
    expect(unmuted.status).toBe(200);
    const afterUnmute = await alice.agent.get(`/api/v1/users/${bob.body.username}`);
    expect(afterUnmute.body.user.viewer.mutedByViewer).toBe(false);
  });

  it('public profile hides private fields, applies last-name and friend-list privacy, and sets no-store', async () => {
    const alice = await registerAt('profile_a');
    const bob = await registerAt('profile_b', antalyaProvinceId, muratpasaDistrictId, {
      hideLastName: true,
      bio: 'Visible bio',
    });
    await created.db.sql`
      update user_profiles set friend_list_visibility = 'friends' where user_id = ${bob.userId}
    `;

    const nonFriend = await alice.agent.get(`/api/v1/users/${bob.body.username}`);
    expect(nonFriend.status).toBe(200);
    expect(nonFriend.headers['cache-control']).toContain('no-store');
    expect(nonFriend.body.user).not.toHaveProperty('email');
    expect(nonFriend.body.user).not.toHaveProperty('birthDate');
    expect(nonFriend.body.user).not.toHaveProperty('session');
    expect(nonFriend.body.user.lastName).toBeNull();
    expect(nonFriend.body.user.friendCount).toBeNull();

    await befriend(alice, bob);
    const friend = await alice.agent.get(`/api/v1/users/${bob.body.username}`);
    expect(friend.body.user.friendCount).toBe(1);

    await created.db.sql`
      update user_profiles set friend_list_visibility = 'private' where user_id = ${bob.userId}
    `;
    const privateList = await alice.agent.get(`/api/v1/users/${bob.body.username}`);
    expect(privateList.body.user.friendCount).toBeNull();
  });

  it('friend and request cursor pagination does not duplicate or lose rows', async () => {
    const server = created.app.getHttpServer() as Server;
    const address = server.address();
    expect(server.listening).toBe(true);
    const alice = await register('page_a');
    const friends = await Promise.all([0, 1, 2, 3, 4].map((index) => register(`page_f_${index}`)));
    for (const friend of friends) {
      await befriend(alice, friend);
    }

    const friendPage1 = await alice.agent.get('/api/v1/friends?limit=2');
    const friendPage2 = await alice.agent.get(
      `/api/v1/friends?limit=2&cursor=${friendPage1.body.nextCursor}`,
    );
    const friendPage3 = await alice.agent.get(
      `/api/v1/friends?limit=2&cursor=${friendPage2.body.nextCursor}`,
    );
    const friendUsernames = [
      ...friendPage1.body.friends,
      ...friendPage2.body.friends,
      ...friendPage3.body.friends,
    ].map((friend: { username: string }) => friend.username);
    const expectedFriendUsernames = friends.map((friend) => friend.body.username).sort();
    expect(new Set(friendUsernames).size).toBe(expectedFriendUsernames.length);
    expect(friendUsernames.sort()).toEqual(expectedFriendUsernames);

    const recipient = await register('page_r');
    const requesters = await Promise.all(
      [0, 1, 2, 3, 4].map((index) => register(`page_q_${index}`)),
    );
    const requestIds = [];
    for (const requester of requesters) {
      requestIds.push(await sendRequest(requester, recipient.body.username));
    }
    await created.db.sql`
      update friend_requests
      set created_at = '2035-05-05T05:05:05.000Z'::timestamptz
      where public_id = any(${requestIds}::uuid[])
    `;
    const requestPage1 = await recipient.agent.get('/api/v1/friend-requests/incoming?limit=2');
    const requestPage2 = await recipient.agent.get(
      `/api/v1/friend-requests/incoming?limit=2&cursor=${requestPage1.body.nextCursor}`,
    );
    const requestPage3 = await recipient.agent.get(
      `/api/v1/friend-requests/incoming?limit=2&cursor=${requestPage2.body.nextCursor}`,
    );
    const seenRequestIds = [
      ...requestPage1.body.requests,
      ...requestPage2.body.requests,
      ...requestPage3.body.requests,
    ].map((request: { publicId: string }) => request.publicId);
    expect(new Set(seenRequestIds).size).toBe(requestIds.length);
    expect(seenRequestIds.sort()).toEqual(requestIds.sort());
    expect(server.listening).toBe(true);
    expect(server.address()).toEqual(address);
  });

  it('allows friends-only detail across provinces while enforcing unfriend and block constraints', async () => {
    const alice = await registerAt('vis_a');
    const bob = await registerAt('vis_b');
    const carol = await registerAt('vis_c');
    const izmirFriend = await registerAt('vis_i', izmirProvinceId, konakDistrictId);
    await befriend(alice, bob);
    await befriend(alice, izmirFriend);

    const post = await createPost(alice, 'friends only', 'friends');
    const ownerDetail = await alice.agent.get(`/api/v1/posts/${post.publicId}`);
    const friendDetail = await bob.agent.get(`/api/v1/posts/${post.publicId}`);
    const nonFriendDetail = await carol.agent.get(`/api/v1/posts/${post.publicId}`);
    const otherProvinceFriendDetail = await izmirFriend.agent.get(`/api/v1/posts/${post.publicId}`);
    expect(ownerDetail.status).toBe(200);
    expect(friendDetail.status).toBe(200);
    expect(nonFriendDetail.status).toBe(404);
    expect(otherProvinceFriendDetail.status).toBe(200);

    await bob.agent.delete(`/api/v1/friends/${alice.body.username}`).set('Origin', ORIGIN);
    const afterUnfriend = await bob.agent.get(`/api/v1/posts/${post.publicId}`);
    expect(afterUnfriend.status).toBe(404);

    await befriend(alice, bob);
    const visibleAgain = await bob.agent.get(`/api/v1/posts/${post.publicId}`);
    expect(visibleAgain.status).toBe(200);
    await alice.agent.post(`/api/v1/users/${bob.body.username}/block`).set('Origin', ORIGIN);
    const blockedProfile = await bob.agent.get(`/api/v1/users/${alice.body.username}`);
    const blockedPost = await bob.agent.get(`/api/v1/posts/${post.publicId}`);
    expect(blockedProfile.status).toBe(200);
    expect(blockedProfile.body.user.viewer.blocksViewer).toBe(true);
    expect(blockedProfile.body.user.bio).toBeNull();
    expect(blockedPost.status).toBe(404);
  });

  it('sets no-store on social read and write endpoints', async () => {
    const alice = await register('cache_a');
    const bob = await register('cache_b');
    const profile = await alice.agent.get(`/api/v1/users/${bob.body.username}`);
    const requestResponse = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/friend-request`)
      .set('Origin', ORIGIN);
    const incoming = await bob.agent.get('/api/v1/friend-requests/incoming?limit=10');
    const friends = await alice.agent.get('/api/v1/friends?limit=10');
    const block = await alice.agent
      .post(`/api/v1/users/${bob.body.username}/block`)
      .set('Origin', ORIGIN);

    expect(profile.headers['cache-control']).toContain('no-store');
    expect(requestResponse.headers['cache-control']).toContain('no-store');
    expect(incoming.headers['cache-control']).toContain('no-store');
    expect(friends.headers['cache-control']).toContain('no-store');
    expect(block.headers['cache-control']).toContain('no-store');
  });
  it('changes friend-list privacy through account settings and enforces it on direct API reads', async () => {
    const owner = await registerAt('prefs_owner');
    const viewer = await registerAt('prefs_viewer');
    await befriend(owner, viewer);
    const path = `/api/v1/users/${owner.body.username}/friends`;
    await viewer.agent.get(path).expect(200);
    const updated = await owner.agent
      .patch('/api/v1/profile/me')
      .set('Origin', ORIGIN)
      .send({ friendListVisibility: 'private' })
      .expect(200);
    expect(updated.body.user.profile.friendListVisibility).toBe('private');
    await viewer.agent.get(path).expect(404);
    expect(
      (await viewer.agent.get(`/api/v1/users/${owner.body.username}`)).body.user.friendCount,
    ).toBeNull();
    await owner.agent.get(path).expect(200);
    expect(
      (await owner.agent.get('/api/v1/auth/session')).body.user.profile.friendListVisibility,
    ).toBe('private');
    await owner.agent
      .patch('/api/v1/profile/me')
      .set('Origin', ORIGIN)
      .send({ friendListVisibility: 'friends' })
      .expect(200);
    await viewer.agent.get(path).expect(200);
    await owner.agent
      .patch('/api/v1/profile/me')
      .set('Origin', ORIGIN)
      .send({ friendListVisibility: 'invalid' })
      .expect(400);
  });
});
