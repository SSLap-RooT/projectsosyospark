import { registerMember } from '../auth/test-register-member.js';
import { groupInterestFixture } from './test-group-interests.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `gm${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type GroupSummary = { publicId: string; slug: string; status: string };
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;
let groupCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}_${RUN_ID}_${userCounter}`;
}

function nextGroupName(prefix: string): string {
  groupCounter += 1;
  return `${prefix} ${RUN_ID} ${groupCounter}`;
}

function registerBody(prefix: string) {
  const id = nextId(prefix).replace(/_/g, '');
  return {
    email: `${id}@example.com`,
    password: 'ValidPass12',
    username: id.slice(0, 24),
    firstName: 'Ada',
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

describe('API group management, bans, appearance and categories', () => {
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
      POST_MEDIA_MAX_BYTES: '4096',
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

    const existing = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count from group_categories
    `;
    if (Number(existing[0]?.count ?? 0) === 0) {
      await created.db.sql`
        insert into group_categories (slug, name_key, position)
        values
          ('local-life', 'groups.categories.localLife', 10),
          ('sports', 'groups.categories.sports', 20)
      `;
    }
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function superAdmin(prefix = 'sa'): Promise<SignedInUser> {
    const admin = await signedInAt(prefix);
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id, active)
      values (${admin.userId}, 'super_admin', null, null, true)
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
        name: nextGroupName('Managed'),
        description: 'Group management integration description',
        ...(await groupInterestFixture(created)),
        categorySlug: 'local-life',
        scope: 'district',
      });
    expect(createdGroup.status).toBe(201);
    const submitted = await owner.agent
      .post(`/api/v1/groups/${createdGroup.body.group.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submitted.status).toBe(201);
    const approved = await admin.agent
      .post(`/api/v1/admin/groups/${submitted.body.group.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approved.status).toBe(201);
    return approved.body.group as GroupSummary;
  }

  async function join(user: SignedInUser, slug: string) {
    const response = await user.agent.post(`/api/v1/groups/${slug}/join`).set('Origin', ORIGIN);
    expect(response.status).toBe(201);
  }

  async function setRole(owner: SignedInUser, slug: string, username: string, role: string) {
    const response = await owner.agent
      .patch(`/api/v1/groups/${slug}/members/${username}/role`)
      .set('Origin', ORIGIN)
      .send({ role });
    expect(response.status).toBe(200);
  }

  it('enforces owner, admin, moderator, member, outsider and last-owner management rules', async () => {
    const platform = await superAdmin('gsa');
    const owner = await signedInAt('own');
    const admin = await signedInAt('adm');
    const moderator = await signedInAt('mod');
    const member = await signedInAt('mem');
    const outsider = await signedInAt('out');
    const otherOwner = await signedInAt('oow');
    const otherAdmin = await signedInAt('oad');
    const group = await createApprovedGroup(owner, platform);
    const otherGroup = await createApprovedGroup(otherOwner, platform);

    await join(admin, group.slug);
    await join(moderator, group.slug);
    await join(member, group.slug);
    await join(otherAdmin, otherGroup.slug);
    await setRole(owner, group.slug, admin.username, 'admin');
    await setRole(owner, group.slug, moderator.username, 'moderator');
    await setRole(otherOwner, otherGroup.slug, otherAdmin.username, 'admin');

    const avatar = await owner.agent
      .post(`/api/v1/groups/${group.slug}/avatar`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(avatar.status).toBe(200);
    expect(avatar.body.group.avatarUrl).toBe(`/api/v1/groups/${group.slug}/avatar`);
    const cover = await admin.agent
      .post(`/api/v1/groups/${group.slug}/cover`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(cover.status).toBe(200);
    expect(cover.body.group.coverUrl).toBe(`/api/v1/groups/${group.slug}/cover`);

    const moderatorAvatar = await moderator.agent
      .post(`/api/v1/groups/${group.slug}/avatar`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(moderatorAvatar.status).toBe(404);
    const memberAvatar = await member.agent
      .post(`/api/v1/groups/${group.slug}/avatar`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(memberAvatar.status).toBe(404);
    const outsiderManage = await outsider.agent.get(`/api/v1/groups/${group.slug}/moderation`);
    expect(outsiderManage.status).toBe(404);
    const memberManage = await member.agent.get(`/api/v1/groups/${group.slug}/moderation`);
    expect(memberManage.status).toBe(404);
    const otherAdminManage = await otherAdmin.agent.get(`/api/v1/groups/${group.slug}/moderation`);
    expect(otherAdminManage.status).toBe(404);

    const memberPost = await member.agent
      .post(`/api/v1/groups/${group.slug}/posts`)
      .set('Origin', ORIGIN)
      .send({ body: 'group post for moderation', scope: 'district' });
    expect(memberPost.status).toBe(201);
    const comment = await member.agent
      .post(`/api/v1/posts/${memberPost.body.post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'group comment for moderation' });
    expect(comment.status).toBe(201);
    const hideOwnGroupComment = await moderator.agent
      .patch(`/api/v1/groups/${group.slug}/comments/${comment.body.comment.publicId}/hide`)
      .set('Origin', ORIGIN)
      .send({ reason: 'off topic' });
    expect(hideOwnGroupComment.status).toBe(200);

    const memberHide = await member.agent
      .patch(`/api/v1/groups/${group.slug}/posts/${memberPost.body.post.publicId}/hide`)
      .set('Origin', ORIGIN)
      .send({ reason: 'not allowed' });
    expect(memberHide.status).toBe(404);
    const moderatorHide = await moderator.agent
      .patch(`/api/v1/groups/${group.slug}/posts/${memberPost.body.post.publicId}/hide`)
      .set('Origin', ORIGIN)
      .send({ reason: 'off topic' });
    expect(moderatorHide.status).toBe(200);

    const otherPost = await otherOwner.agent
      .post(`/api/v1/groups/${otherGroup.slug}/posts`)
      .set('Origin', ORIGIN)
      .send({ body: 'other group post', scope: 'district' });
    expect(otherPost.status).toBe(201);
    const otherComment = await otherOwner.agent
      .post(`/api/v1/posts/${otherPost.body.post.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'other group comment' });
    expect(otherComment.status).toBe(201);
    const crossHide = await moderator.agent
      .patch(`/api/v1/groups/${group.slug}/comments/${otherComment.body.comment.publicId}/hide`)
      .set('Origin', ORIGIN)
      .send({ reason: 'wrong group' });
    expect(crossHide.status).toBe(404);
    const hideComment = await otherAdmin.agent
      .patch(
        `/api/v1/groups/${otherGroup.slug}/comments/${otherComment.body.comment.publicId}/hide`,
      )
      .set('Origin', ORIGIN)
      .send({ reason: 'cleanup' });
    expect(hideComment.status).toBe(200);

    const moderatorBan = await moderator.agent
      .post(`/api/v1/groups/${group.slug}/members/${member.username}/ban`)
      .set('Origin', ORIGIN)
      .send({ reason: 'not allowed' });
    expect(moderatorBan.status).toBe(404);
    const selfBan = await owner.agent
      .post(`/api/v1/groups/${group.slug}/members/${owner.username}/ban`)
      .set('Origin', ORIGIN)
      .send({});
    expect(selfBan.status).toBe(404);
    const banOwner = await admin.agent
      .post(`/api/v1/groups/${group.slug}/members/${owner.username}/ban`)
      .set('Origin', ORIGIN)
      .send({});
    expect(banOwner.status).toBe(404);
    const lastOwnerDemote = await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${owner.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'admin' });
    expect(lastOwnerDemote.status).toBe(404);
    const lastOwnerRemove = await owner.agent
      .delete(`/api/v1/groups/${group.slug}/members/${owner.username}`)
      .set('Origin', ORIGIN);
    expect(lastOwnerRemove.status).toBe(404);

    const ban = await admin.agent
      .post(`/api/v1/groups/${group.slug}/members/${member.username}/ban`)
      .set('Origin', ORIGIN)
      .send({ reason: 'spam' });
    expect(ban.status).toBe(201);
    const bannedMemberList = await member.agent.get(`/api/v1/groups/${group.slug}/members`);
    expect(bannedMemberList.status).toBe(404);

    const bans = await owner.agent.get(`/api/v1/groups/${group.slug}/bans`);
    expect(bans.status).toBe(200);
    expect(
      bans.body.bans.some((item: { username: string }) => item.username === member.username),
    ).toBe(true);
    const bannedList = await owner.agent.get(`/api/v1/groups/${group.slug}/members`).query({
      filter: 'banned',
    });
    expect(bannedList.status).toBe(200);
    expect(
      bannedList.body.members.some(
        (item: { username: string }) => item.username === member.username,
      ),
    ).toBe(true);

    const joinBanned = await member.agent
      .post(`/api/v1/groups/${group.slug}/join`)
      .set('Origin', ORIGIN);
    expect(joinBanned.status).toBe(403);
    expect(joinBanned.body.code).toBe('GROUP_MEMBER_BANNED');
    const postBanned = await member.agent
      .post(`/api/v1/groups/${group.slug}/posts`)
      .set('Origin', ORIGIN)
      .send({ body: 'banned cannot post', scope: 'district' });
    expect(postBanned.status).toBe(403);
    expect(postBanned.body.code).toBe('GROUP_MEMBER_BANNED');
    const chatBanned = await member.agent.get(`/api/v1/groups/${group.slug}/channels`);
    expect(chatBanned.status).toBe(403);

    const moderatorUnban = await moderator.agent
      .post(`/api/v1/groups/${group.slug}/members/${member.username}/unban`)
      .set('Origin', ORIGIN);
    expect(moderatorUnban.status).toBe(404);
    const unban = await owner.agent
      .post(`/api/v1/groups/${group.slug}/members/${member.username}/unban`)
      .set('Origin', ORIGIN);
    expect(unban.status).toBe(201);
    await join(member, group.slug);
  });

  it('preserves legacy category management while the active platform catalog controls creation', async () => {
    const platform = await superAdmin('csa');
    const member = await signedInAt('cat');
    const slug = `test-cat-${RUN_ID}`.toLowerCase();

    const forbidden = await member.agent
      .post('/api/v1/admin/group-categories')
      .set('Origin', ORIGIN)
      .send({ slug, nameKey: 'Test Category' });
    expect(forbidden.status).toBe(403);

    const createdCategory = await platform.agent
      .post('/api/v1/admin/group-categories')
      .set('Origin', ORIGIN)
      .send({ slug, nameKey: 'Test Category', position: 90 });
    expect(createdCategory.status).toBe(201);
    expect(
      createdCategory.body.categories.some(
        (item: { slug: string; active: boolean }) => item.slug === slug && item.active === true,
      ),
    ).toBe(true);

    const publicActive = await member.agent.get('/api/v1/groups/categories');
    expect(publicActive.status).toBe(200);
    expect(publicActive.body.categories.some((item: { slug: string }) => item.slug === slug)).toBe(
      true,
    );

    const owner = await signedInAt('cgo');
    const selection = await groupInterestFixture(created, slug);
    const group = await owner.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: nextGroupName('Category Keep'),
        description: 'Keeps inactive category relation',
        ...selection,
        categorySlug: slug,
        scope: 'district',
      });
    expect(group.status).toBe(201);
    expect(group.body.group.category.slug).toBe(slug);

    const renamed = await platform.agent
      .patch(`/api/v1/admin/group-categories/${slug}`)
      .set('Origin', ORIGIN)
      .send({ nameKey: 'Renamed Category' });
    expect(renamed.status).toBe(200);
    expect(
      renamed.body.categories.some(
        (item: { slug: string; nameKey: string }) =>
          item.slug === slug && item.nameKey === 'Renamed Category',
      ),
    ).toBe(true);

    const deactivated = await platform.agent
      .patch(`/api/v1/admin/group-categories/${slug}`)
      .set('Origin', ORIGIN)
      .send({ active: false });
    expect(deactivated.status).toBe(200);
    expect(
      deactivated.body.categories.some(
        (item: { slug: string; active: boolean }) => item.slug === slug && item.active === false,
      ),
    ).toBe(true);

    const publicAfter = await member.agent.get('/api/v1/groups/categories');
    expect(publicAfter.body.categories.some((item: { slug: string }) => item.slug === slug)).toBe(
      true,
    );
    await created.db
      .sql`update interest_categories set active = false where public_id = ${selection.interestCategoryPublicId}`;
    const inactiveCatalog = await member.agent.get('/api/v1/groups/categories');
    expect(
      inactiveCatalog.body.categories.some((item: { slug: string }) => item.slug === slug),
    ).toBe(false);

    const detail = await owner.agent.get(`/api/v1/groups/${group.body.group.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.group.category.slug).toBe(slug);
    expect(detail.body.group.interestReviewRequired).toBe(true);

    const createWithInactive = await owner.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: nextGroupName('Inactive Cat'),
        description: 'Should not accept inactive category',
        ...selection,
        categorySlug: slug,
        scope: 'district',
      });
    expect(createWithInactive.status).toBe(400);
  });
});
