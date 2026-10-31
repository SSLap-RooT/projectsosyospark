import { registerMember } from '../auth/test-register-member.js';
import { groupInterestFixture } from './test-group-interests.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p09${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type GroupSummary = {
  publicId: string;
  slug: string;
  status: string;
  memberCount: number;
  postCount: number;
};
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

describe('API groups integration technical acceptance', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;
  let kepezDistrictId: string;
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
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '1000',
    });
    created = await createApiApp(env);
    await created.app.init();
    await seedTurkiyeLocations(created.db);
    await created.db.sql`
      insert into group_categories (slug, name_key, position)
      values
        ('local-life', 'groups.categories.localLife', 10),
        ('sports', 'groups.categories.sports', 20),
        ('culture', 'groups.categories.culture', 30),
        ('parents', 'groups.categories.parents', 40),
        ('help-and-solidarity', 'groups.categories.helpAndSolidarity', 50),
        ('hobbies', 'groups.categories.hobbies', 60)
      on conflict (slug) do update
      set name_key = excluded.name_key, position = excluded.position,
          active = true, updated_at = now()
    `;

    const rows = await created.db.sql`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez'))
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id as string;
        if (row.district_slug === 'muratpasa') muratpasaDistrictId = row.district_id as string;
        if (row.district_slug === 'kepez') kepezDistrictId = row.district_id as string;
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

  let ipCounter = Date.now() % 50_000_000;
  function nextAuthIp(): string {
    ipCounter += 1;
    const octet1 = (Math.floor(ipCounter / 65536) % 200) + 10;
    const octet2 = (Math.floor(ipCounter / 256) % 250) + 1;
    const octet3 = (ipCounter % 250) + 1;
    return `${octet1}.${octet2}.${octet3}.1`;
  }

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return {
      agent,
      userId: register.body.user.id as string,
      username: body.username,
    };
  }

  async function signedInWithoutLocation(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
    return {
      agent,
      userId: register.body.user.id as string,
      username: body.username,
    };
  }

  async function makePlatformRole(params: {
    userId: string;
    role: 'super_admin' | 'province_admin' | 'district_admin';
    provinceId?: string | null;
    districtId?: string | null;
    active?: boolean;
    revoked?: boolean;
  }) {
    await created.db.sql`
      insert into platform_role_assignments (
        user_id, role, province_id, district_id, active, revoked_at
      )
      values (
        ${params.userId},
        ${params.role},
        ${params.provinceId ?? null},
        ${params.districtId ?? null},
        ${params.active ?? true},
        ${params.revoked ? '2026-01-01T00:00:00.000Z' : null}
      )
    `;
  }

  async function createGroup(
    owner: SignedInUser,
    name = nextGroupName('Group'),
    scope: 'province' | 'district' = 'district',
  ): Promise<GroupSummary> {
    const response = await owner.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name,
        description: `${name} description`,
        ...(await groupInterestFixture(created)),
        categorySlug: 'local-life',
        scope,
      });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.group as GroupSummary;
  }

  async function submitGroup(owner: SignedInUser, slug: string): Promise<GroupSummary> {
    const response = await owner.agent.post(`/api/v1/groups/${slug}/submit`).set('Origin', ORIGIN);
    expect(response.status).toBe(201);
    return response.body.group as GroupSummary;
  }

  async function approve(admin: SignedInUser, publicId: string): Promise<GroupSummary> {
    const response = await admin.agent
      .post(`/api/v1/admin/groups/${publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(response.status).toBe(201);
    return response.body.group as GroupSummary;
  }

  async function createApprovedGroup(
    owner: SignedInUser,
    admin: SignedInUser,
    name = nextGroupName('Active Group'),
    scope: 'province' | 'district' = 'district',
  ): Promise<GroupSummary> {
    const group = await submitGroup(owner, (await createGroup(owner, name, scope)).slug);
    return approve(admin, group.publicId);
  }

  async function superAdmin(prefix = 'sa'): Promise<SignedInUser> {
    const admin = await signedInAt(prefix);
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    return admin;
  }

  async function joinGroup(user: SignedInUser, slug: string): Promise<GroupSummary> {
    const response = await user.agent.post(`/api/v1/groups/${slug}/join`).set('Origin', ORIGIN);
    expect(response.status).toBe(201);
    return response.body.group as GroupSummary;
  }

  async function groupCounts(publicId: string) {
    const rows = await created.db.sql<{ member_count: number; post_count: number }[]>`
      select member_count, post_count from groups where public_id = ${publicId}
    `;
    return rows[0]!;
  }

  async function activeRole(publicId: string, username: string) {
    const rows = await created.db.sql<{ role: string }[]>`
      select gm.role
      from group_memberships gm
      join groups g on g.id = gm.group_id
      join user_profiles up on up.user_id = gm.user_id
      where g.public_id = ${publicId} and up.username = ${username} and gm.status = 'active'
      limit 1
    `;
    return rows[0]?.role ?? null;
  }

  async function transitionHistory(publicId: string) {
    return created.db.sql<
      { from_status: string | null; to_status: string; reason: string | null }[]
    >`
      select h.from_status, h.to_status, h.reason
      from group_status_history h
      join groups g on g.id = h.group_id
      where g.public_id = ${publicId}
      order by h.created_at asc, h.id asc
    `;
  }

  async function setGroupStatus(publicId: string, status: string) {
    await created.db.sql`update groups set status = ${status} where public_id = ${publicId}`;
  }

  async function uploadImage(user: SignedInUser) {
    const response = await user.agent
      .post('/api/v1/posts/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(response.status).toBe(201);
    return response.body.mediaToken as string;
  }

  async function createGroupPost(
    user: SignedInUser,
    slug: string,
    body: string,
    mediaTokens: string[] = [],
  ) {
    const response = await user.agent
      .post(`/api/v1/groups/${slug}/posts`)
      .set('Origin', ORIGIN)
      .send({ body, scope: 'district', mediaTokens });
    expect(response.status).toBe(201);
    return response.body.post as {
      publicId: string;
      body: string | null;
      media: { id: string; url: string }[];
    };
  }

  it('1-8. enforces platform admin scope and rejects client-side privilege claims', async () => {
    const antalyaOwner = await signedInAt('ao');
    const izmirOwner = await signedInAt('io', izmirProvinceId, konakDistrictId);
    const normal = await signedInAt('nu');
    const superUser = await signedInAt('su');
    const antalyaProvinceAdmin = await signedInAt('pa');
    const izmirProvinceAdmin = await signedInAt('ip', izmirProvinceId, konakDistrictId);
    const districtAdmin = await signedInAt('da');
    const wrongDistrictAdmin = await signedInAt('wd', antalyaProvinceId, kepezDistrictId);
    const inactiveAdmin = await signedInAt('ia');
    const revokedAdmin = await signedInAt('ra');
    await makePlatformRole({ userId: superUser.userId, role: 'super_admin' });
    await makePlatformRole({
      userId: antalyaProvinceAdmin.userId,
      role: 'province_admin',
      provinceId: antalyaProvinceId,
    });
    await makePlatformRole({
      userId: izmirProvinceAdmin.userId,
      role: 'province_admin',
      provinceId: izmirProvinceId,
    });
    await makePlatformRole({
      userId: districtAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    await makePlatformRole({
      userId: wrongDistrictAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: kepezDistrictId,
    });
    await makePlatformRole({
      userId: inactiveAdmin.userId,
      role: 'super_admin',
      active: false,
      revoked: true,
    });
    await makePlatformRole({
      userId: revokedAdmin.userId,
      role: 'province_admin',
      provinceId: antalyaProvinceId,
      active: false,
      revoked: true,
    });

    const antalyaGroup = await submitGroup(antalyaOwner, (await createGroup(antalyaOwner)).slug);
    const izmirGroup = await submitGroup(izmirOwner, (await createGroup(izmirOwner)).slug);
    const izmirWrongScopeGroup = await submitGroup(
      izmirOwner,
      (await createGroup(izmirOwner)).slug,
    );
    const districtGroup = await submitGroup(antalyaOwner, (await createGroup(antalyaOwner)).slug);
    const wrongDistrictGroup = await submitGroup(
      antalyaOwner,
      (await createGroup(antalyaOwner)).slug,
    );
    await created.db.sql`
      update groups set district_id = ${kepezDistrictId}
      where public_id = ${wrongDistrictGroup.publicId}
    `;

    const normalApprove = await normal.agent
      .post(`/api/v1/admin/groups/${antalyaGroup.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(normalApprove.status).toBe(403);
    expect(normalApprove.body.code).toBe('ADMIN_FORBIDDEN');

    expect((await approve(superUser, izmirGroup.publicId)).status).toBe('active');
    expect((await approve(antalyaProvinceAdmin, antalyaGroup.publicId)).status).toBe('active');

    const provinceWrong = await antalyaProvinceAdmin.agent
      .post(`/api/v1/admin/groups/${izmirWrongScopeGroup.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(provinceWrong.status).toBe(403);
    expect(provinceWrong.body.code).toBe('ADMIN_FORBIDDEN');

    expect((await approve(districtAdmin, districtGroup.publicId)).status).toBe('active');
    const districtWrong = await districtAdmin.agent
      .post(`/api/v1/admin/groups/${wrongDistrictGroup.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(districtWrong.status).toBe(403);
    expect(districtWrong.body.code).toBe('ADMIN_FORBIDDEN');

    const inactive = await inactiveAdmin.agent
      .post(`/api/v1/admin/groups/${wrongDistrictGroup.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(inactive.status).toBe(403);
    expect(inactive.body.code).toBe('ADMIN_FORBIDDEN');
    const revoked = await revokedAdmin.agent
      .post(`/api/v1/admin/groups/${wrongDistrictGroup.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(revoked.status).toBe(403);
    expect(revoked.body.code).toBe('ADMIN_FORBIDDEN');

    const clientClaim = await normal.agent
      .post(`/api/v1/admin/groups/${wrongDistrictGroup.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({
        role: 'super_admin',
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
      });
    expect(clientClaim.status).toBe(400);

    const listForIzmirAdmin = await izmirProvinceAdmin.agent.get('/api/v1/admin/groups/pending');
    expect(listForIzmirAdmin.status).toBe(200);
    expect(
      listForIzmirAdmin.body.groups.some(
        (item: { publicId: string }) => item.publicId === wrongDistrictGroup.publicId,
      ),
    ).toBe(false);
  });

  it('9-18. records and enforces the group state machine', async () => {
    const owner = await signedInAt('sm');
    const admin = await superAdmin('smad');

    const draft = await createGroup(owner, nextGroupName('State Draft'));
    expect(draft.status).toBe('draft');
    expect(await activeRole(draft.publicId, owner.username)).toBe('owner');
    expect((await transitionHistory(draft.publicId)).map((row) => row.to_status)).toEqual([
      'draft',
    ]);

    const draftApprove = await admin.agent
      .post(`/api/v1/admin/groups/${draft.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(draftApprove.status).toBe(404);

    const pending = await submitGroup(owner, draft.slug);
    expect(pending.status).toBe('pending_approval');
    expect((await approve(admin, pending.publicId)).status).toBe('active');

    const activeApproveAgain = await admin.agent
      .post(`/api/v1/admin/groups/${pending.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(activeApproveAgain.status).toBe(404);

    const rejectedPending = await submitGroup(
      owner,
      (await createGroup(owner, nextGroupName('Reject'))).slug,
    );
    const reject = await admin.agent
      .post(`/api/v1/admin/groups/${rejectedPending.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'category mismatch' });
    expect(reject.status).toBe(201);
    expect(reject.body.group.status).toBe('rejected');
    expect(reject.body.group.rejectionReason).toBe('category mismatch');
    expect(await transitionHistory(rejectedPending.publicId)).toContainEqual({
      from_status: 'pending_approval',
      to_status: 'rejected',
      reason: 'category mismatch',
    });

    const changesPending = await submitGroup(
      owner,
      (await createGroup(owner, nextGroupName('Changes'))).slug,
    );
    const changes = await admin.agent
      .post(`/api/v1/admin/groups/${changesPending.publicId}/request-changes`)
      .set('Origin', ORIGIN)
      .send({ reason: 'add details' });
    expect(changes.status).toBe(201);
    expect(changes.body.group.status).toBe('changes_requested');

    const edited = await owner.agent
      .patch(`/api/v1/groups/${changes.body.group.slug}`)
      .set('Origin', ORIGIN)
      .send({ description: 'Updated description after change request' });
    expect(edited.status).toBe(200);
    const resubmitted = await submitGroup(owner, changes.body.group.slug);
    expect(resubmitted.status).toBe('pending_approval');

    const submitActive = await owner.agent
      .post(`/api/v1/groups/${pending.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submitActive.status).toBe(404);

    const visible = await owner.agent.get('/api/v1/groups');
    expect(visible.status).toBe(200);
    expect(
      visible.body.groups.some(
        (item: { publicId: string }) => item.publicId === rejectedPending.publicId,
      ),
    ).toBe(false);
    expect(
      visible.body.groups.some(
        (item: { publicId: string }) => item.publicId === changesPending.publicId,
      ),
    ).toBe(false);
  });

  it('19-33. enforces membership, role boundaries and member_count consistency', async () => {
    const owner = await signedInAt('ro');
    const adminUser = await signedInAt('ad');
    const moderator = await signedInAt('mo');
    const member = await signedInAt('me');
    const otherMember = await signedInAt('om');
    const outsider = await signedInAt('ou');
    const platformAdmin = await superAdmin('rsa');
    const group = await createApprovedGroup(owner, platformAdmin, nextGroupName('Roles'));

    const outsiderMembers = await outsider.agent.get(`/api/v1/groups/${group.slug}/members`);
    expect(outsiderMembers.status).toBe(200);
    expect(
      outsiderMembers.body.members.some(
        (item: { username: string }) => item.username === owner.username,
      ),
    ).toBe(true);

    const outsiderRoleChange = await outsider.agent
      .patch(`/api/v1/groups/${group.slug}/members/${owner.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'member' });
    expect(outsiderRoleChange.status).toBe(404);

    expect((await joinGroup(member, group.slug)).memberCount).toBe(2);
    const activeMemberList = await member.agent.get(`/api/v1/groups/${group.slug}/members`);
    expect(activeMemberList.status).toBe(200);
    expect(
      activeMemberList.body.members.some(
        (item: { username: string }) => item.username === owner.username,
      ),
    ).toBe(true);

    expect((await joinGroup(member, group.slug)).memberCount).toBe(2);
    await member.agent.delete(`/api/v1/groups/${group.slug}/membership`).set('Origin', ORIGIN);
    expect((await groupCounts(group.publicId)).member_count).toBe(1);
    expect((await joinGroup(member, group.slug)).memberCount).toBe(2);
    await joinGroup(adminUser, group.slug);
    await joinGroup(moderator, group.slug);
    await joinGroup(otherMember, group.slug);
    expect((await groupCounts(group.publicId)).member_count).toBe(5);

    const ownerLeave = await owner.agent
      .delete(`/api/v1/groups/${group.slug}/membership`)
      .set('Origin', ORIGIN);
    expect(ownerLeave.status).toBe(409);

    const makeAdmin = await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${adminUser.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'admin' });
    expect(makeAdmin.status).toBe(200);
    expect(await activeRole(group.publicId, adminUser.username)).toBe('admin');

    const makeModerator = await adminUser.agent
      .patch(`/api/v1/groups/${group.slug}/members/${moderator.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'moderator' });
    expect(makeModerator.status).toBe(200);

    const adminMakeOwner = await adminUser.agent
      .patch(`/api/v1/groups/${group.slug}/members/${otherMember.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'owner' });
    expect(adminMakeOwner.status).toBe(400);

    const adminDemoteOwner = await adminUser.agent
      .patch(`/api/v1/groups/${group.slug}/members/${owner.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'member' });
    expect(adminDemoteOwner.status).toBe(404);

    const adminRemoveOwner = await adminUser.agent
      .delete(`/api/v1/groups/${group.slug}/members/${owner.username}`)
      .set('Origin', ORIGIN);
    expect(adminRemoveOwner.status).toBe(404);

    const moderatorRoleChange = await moderator.agent
      .patch(`/api/v1/groups/${group.slug}/members/${otherMember.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'moderator' });
    expect(moderatorRoleChange.status).toBe(404);

    const memberRoleChange = await member.agent
      .patch(`/api/v1/groups/${group.slug}/members/${otherMember.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'moderator' });
    expect(memberRoleChange.status).toBe(404);

    const selfEscalate = await member.agent
      .patch(`/api/v1/groups/${group.slug}/members/${member.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'admin' });
    expect(selfEscalate.status).toBe(404);

    const otherGroup = await createApprovedGroup(
      outsider,
      platformAdmin,
      nextGroupName('Other Roles'),
    );
    const crossGroupRemove = await owner.agent
      .delete(`/api/v1/groups/${group.slug}/members/${outsider.username}`)
      .set('Origin', ORIGIN);
    expect(crossGroupRemove.status).toBe(404);
    expect(await activeRole(otherGroup.publicId, outsider.username)).toBe('owner');

    const beforeRemove = (await groupCounts(group.publicId)).member_count;
    const removeMember = await adminUser.agent
      .delete(`/api/v1/groups/${group.slug}/members/${otherMember.username}`)
      .set('Origin', ORIGIN);
    expect(removeMember.status).toBe(200);
    expect((await groupCounts(group.publicId)).member_count).toBe(beforeRemove - 1);

    await setGroupStatus(group.publicId, 'suspended');
    const suspendedJoin = await outsider.agent
      .post(`/api/v1/groups/${group.slug}/join`)
      .set('Origin', ORIGIN);
    expect(suspendedJoin.status).toBe(404);
    await setGroupStatus(group.publicId, 'archived');
    const archivedJoin = await outsider.agent
      .post(`/api/v1/groups/${group.slug}/join`)
      .set('Origin', ORIGIN);
    expect(archivedJoin.status).toBe(404);
    expect((await groupCounts(group.publicId)).member_count).toBeGreaterThanOrEqual(1);
  });

  it('23. prevents the last owner from being removed or demoted by any owner path', async () => {
    const owner = await signedInAt('lo');
    const admin = await superAdmin('loa');
    const group = await createApprovedGroup(owner, admin, nextGroupName('Last Owner'));

    const demoteSelf = await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${owner.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'admin' });
    expect(demoteSelf.status).toBe(404);
    expect(await activeRole(group.publicId, owner.username)).toBe('owner');

    const removeSelf = await owner.agent
      .delete(`/api/v1/groups/${group.slug}/members/${owner.username}`)
      .set('Origin', ORIGIN);
    expect(removeSelf.status).toBe(404);
    expect((await groupCounts(group.publicId)).member_count).toBe(1);
  });

  it('34-38. applies ViewerScope visibility and LOCATION_REQUIRED safely', async () => {
    const owner = await signedInAt('vs');
    const sameProvince = await signedInAt('vsp', antalyaProvinceId, kepezDistrictId);
    const sameDistrict = await signedInAt('vsd');
    const otherProvince = await signedInAt('vso', izmirProvinceId, konakDistrictId);
    const noLocation = await signedInWithoutLocation('vsl');
    const admin = await superAdmin('vsa');

    const provinceGroup = await createApprovedGroup(
      owner,
      admin,
      nextGroupName('Province Visible'),
      'province',
    );
    const districtGroup = await createApprovedGroup(
      owner,
      admin,
      nextGroupName('District Hidden'),
      'district',
    );

    const provinceList = await sameProvince.agent.get(
      '/api/v1/groups?provinceId=ignored&districtId=ignored',
    );
    expect(provinceList.status).toBe(200);
    expect(
      provinceList.body.groups.some(
        (item: { publicId: string }) => item.publicId === provinceGroup.publicId,
      ),
    ).toBe(true);
    expect(
      provinceList.body.groups.some(
        (item: { publicId: string }) => item.publicId === districtGroup.publicId,
      ),
    ).toBe(false);

    const districtList = await sameDistrict.agent.get('/api/v1/groups');
    expect(
      districtList.body.groups.some(
        (item: { publicId: string }) => item.publicId === districtGroup.publicId,
      ),
    ).toBe(true);

    const restrictedMembers = await sameProvince.agent.get(
      `/api/v1/groups/${districtGroup.slug}/members`,
    );
    expect(restrictedMembers.status).toBe(404);

    const otherList = await otherProvince.agent.get(
      '/api/v1/groups?provinceId=' + antalyaProvinceId,
    );
    expect(otherList.status).toBe(200);
    expect(
      otherList.body.groups.some(
        (item: { publicId: string }) => item.publicId === provinceGroup.publicId,
      ),
    ).toBe(false);

    const noScope = await noLocation.agent.get('/api/v1/groups');
    expect(noScope.status).toBe(409);
    expect(noScope.body.code).toBe('LOCATION_REQUIRED');
  });

  it('39-55. enforces group post policy, pagination, media ownership, counters and no-store', async () => {
    const owner = await signedInAt('po');
    const member = await signedInAt('pm');
    const plainMember = await signedInAt('ppm');
    const nonMember = await signedInAt('pn');
    const moderator = await signedInAt('pmod');
    const groupAdmin = await signedInAt('pga');
    const platformAdmin = await superAdmin('psa');
    const group = await createApprovedGroup(owner, platformAdmin, nextGroupName('Posts'));
    await joinGroup(member, group.slug);
    await joinGroup(plainMember, group.slug);
    await joinGroup(moderator, group.slug);
    await joinGroup(groupAdmin, group.slug);
    await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${moderator.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'moderator' });
    await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${groupAdmin.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'admin' });

    const nonMemberCreate = await nonMember.agent
      .post(`/api/v1/groups/${group.slug}/posts`)
      .set('Origin', ORIGIN)
      .send({ body: 'blocked', scope: 'district' });
    expect(nonMemberCreate.status).toBe(404);

    await setGroupStatus(group.publicId, 'suspended');
    const inactivePost = await member.agent
      .post(`/api/v1/groups/${group.slug}/posts`)
      .set('Origin', ORIGIN)
      .send({ body: 'blocked suspended', scope: 'district' });
    expect(inactivePost.status).toBe(404);
    await setGroupStatus(group.publicId, 'active');

    const clientSpoof = await member.agent
      .post(`/api/v1/groups/${group.slug}/posts`)
      .set('Origin', ORIGIN)
      .send({
        body: 'spoof',
        scope: 'district',
        groupId: group.publicId,
        authorUserId: nonMember.userId,
      });
    expect(clientSpoof.status).toBe(400);

    const strangerToken = await uploadImage(nonMember);
    const stolenMedia = await member.agent
      .post(`/api/v1/groups/${group.slug}/posts`)
      .set('Origin', ORIGIN)
      .send({ body: 'stolen', scope: 'district', mediaTokens: [strangerToken] });
    expect(stolenMedia.status).toBe(400);

    const ownToken = await uploadImage(member);
    const withMedia = await createGroupPost(member, group.slug, 'with media', [ownToken]);
    expect(withMedia.media).toHaveLength(1);
    const pagePosts = await Promise.all(
      [0, 1, 2, 3, 4].map((index) => createGroupPost(member, group.slug, `page ${index}`)),
    );
    const deletedPost = await createGroupPost(member, group.slug, 'deleted later');
    const fixedBase = new Date('2026-02-01T00:00:00.000Z');
    for (const [index, post] of pagePosts.entries()) {
      await created.db.sql`
        update posts
        set published_at = ${new Date(fixedBase.getTime() + index * 1000).toISOString()}
        where public_id = ${post.publicId}
      `;
    }

    const groupFeedOne = await member.agent.get(`/api/v1/groups/${group.slug}/posts?limit=3`);
    expect(groupFeedOne.status).toBe(200);
    expect(groupFeedOne.headers['cache-control']).toContain('no-store');
    expect(groupFeedOne.body.posts.length).toBe(3);
    const groupFeedTwo = await member.agent.get(
      `/api/v1/groups/${group.slug}/posts?limit=3&cursor=${encodeURIComponent(groupFeedOne.body.nextCursor)}`,
    );
    const pagedIds = [...groupFeedOne.body.posts, ...groupFeedTwo.body.posts].map(
      (post: { publicId: string }) => post.publicId,
    );
    expect(new Set(pagedIds).size).toBe(pagedIds.length);

    const mainFeed = await member.agent.get('/api/v1/feed');
    expect(mainFeed.status).toBe(200);
    expect(
      mainFeed.body.posts.some(
        (post: { publicId: string }) => post.publicId === withMedia.publicId,
      ),
    ).toBe(false);

    const detail = await member.agent.get(`/api/v1/posts/${withMedia.publicId}`);
    expect(detail.status).toBe(200);
    const media = await member.agent.get(
      `/api/v1/posts/${withMedia.publicId}/media/${withMedia.media[0]!.id}`,
    );
    expect(media.status).toBe(200);

    const nonMemberDetail = await nonMember.agent.get(`/api/v1/posts/${withMedia.publicId}`);
    expect(nonMemberDetail.status).toBe(200);
    const nonMemberLike = await nonMember.agent
      .post(`/api/v1/posts/${withMedia.publicId}/like`)
      .set('Origin', ORIGIN);
    expect(nonMemberLike.status).toBe(404);
    const nonMemberComment = await nonMember.agent
      .post(`/api/v1/posts/${withMedia.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'blocked' });
    expect(nonMemberComment.status).toBe(404);

    const like = await member.agent
      .post(`/api/v1/posts/${withMedia.publicId}/like`)
      .set('Origin', ORIGIN);
    expect(like.status).toBe(200);
    const comment = await member.agent
      .post(`/api/v1/posts/${withMedia.publicId}/comments`)
      .set('Origin', ORIGIN)
      .send({ body: 'allowed' });
    expect(comment.status).toBe(201);

    const normalHide = await plainMember.agent
      .patch(`/api/v1/groups/${group.slug}/posts/${withMedia.publicId}/hide`)
      .set('Origin', ORIGIN);
    expect(normalHide.status).toBe(404);

    const deleteOwn = await member.agent
      .delete(`/api/v1/posts/${deletedPost.publicId}`)
      .set('Origin', ORIGIN);
    expect(deleteOwn.status).toBe(200);
    const deletedDetail = await groupAdmin.agent.get(`/api/v1/posts/${deletedPost.publicId}`);
    expect(deletedDetail.status).toBe(404);

    await member.agent.delete(`/api/v1/groups/${group.slug}/membership`).set('Origin', ORIGIN);
    const endedLike = await member.agent
      .post(`/api/v1/posts/${withMedia.publicId}/like`)
      .set('Origin', ORIGIN);
    expect(endedLike.status).toBe(404);

    const modHide = await moderator.agent
      .patch(`/api/v1/groups/${group.slug}/posts/${withMedia.publicId}/hide`)
      .set('Origin', ORIGIN);
    expect(modHide.status).toBe(200);

    const hiddenFeed = await groupAdmin.agent.get(`/api/v1/groups/${group.slug}/posts`);
    expect(
      hiddenFeed.body.posts.some(
        (post: { publicId: string }) => post.publicId === withMedia.publicId,
      ),
    ).toBe(false);
    const hiddenDetail = await groupAdmin.agent.get(`/api/v1/posts/${withMedia.publicId}`);
    expect(hiddenDetail.status).toBe(404);
    const hiddenMedia = await groupAdmin.agent.get(
      `/api/v1/posts/${withMedia.publicId}/media/${withMedia.media[0]!.id}`,
    );
    expect(hiddenMedia.status).toBe(404);

    const counts = await groupCounts(group.publicId);
    expect(counts.post_count).toBe(7);
  });

  it('shows a group manager their own group posts without exposing them to the public feed', async () => {
    const admin = await superAdmin('feedadm');
    const owner = await signedInAt('feedown');
    const stranger = await signedInAt('feedstr');
    const group = await createApprovedGroup(owner, admin, nextGroupName('Manager Feed'));
    const post = await createGroupPost(owner, group.slug, `Manager post ${RUN_ID}`);
    const ownFeed = await owner.agent.get('/api/v1/feed');
    expect(ownFeed.status).toBe(200);
    expect(ownFeed.body.posts.map((item: { publicId: string }) => item.publicId)).toContain(
      post.publicId,
    );
    const strangerFeed = await stranger.agent.get('/api/v1/feed');
    expect(
      strangerFeed.body.posts.map((item: { publicId: string }) => item.publicId),
    ).not.toContain(post.publicId);
    await setGroupStatus(group.publicId, 'suspended');
    const suspendedFeed = await owner.agent.get('/api/v1/feed');
    expect(
      suspendedFeed.body.posts.map((item: { publicId: string }) => item.publicId),
    ).not.toContain(post.publicId);
  });

  it('profile timelines include group posts only for active in-scope members and preserve block/status rules', async () => {
    const admin = await superAdmin('profileadm');
    const owner = await signedInAt('profileown');
    const member = await signedInAt('profilemem');
    const outsider = await signedInAt('profilestr');
    const otherDistrict = await signedInAt('profiledist', antalyaProvinceId, kepezDistrictId);
    const otherProvince = await signedInAt('profileprov', izmirProvinceId, konakDistrictId);
    const group = await createApprovedGroup(owner, admin, nextGroupName('Profile Timeline'));
    await joinGroup(member, group.slug);
    const first = await createGroupPost(owner, group.slug, `First profile group post ${RUN_ID}`);
    const second = await createGroupPost(owner, group.slug, `Second profile group post ${RUN_ID}`);
    const path = `/api/v1/posts/profile/${owner.username}`;
    const ids = (response: { body: { posts: { publicId: string }[] } }) =>
      response.body.posts.map((post) => post.publicId);

    const own = await owner.agent.get(path);
    expect(own.status).toBe(200);
    expect(ids(own)).toEqual(expect.arrayContaining([first.publicId, second.publicId]));
    const page = await member.agent.get(`${path}?limit=1`);
    expect(page.status).toBe(200);
    expect(page.headers['cache-control']).toContain('no-store');
    expect(page.body.posts).toHaveLength(1);
    expect(page.body.nextCursor).toBeTruthy();
    const next = await member.agent.get(
      `${path}?limit=1&cursor=${encodeURIComponent(page.body.nextCursor)}`,
    );
    expect(new Set([...ids(page), ...ids(next)])).toEqual(
      new Set([first.publicId, second.publicId]),
    );
    expect(ids(await outsider.agent.get(path))).toEqual([]);

    // Active memberships from a prior location must not bypass current geo scope.
    for (const reader of [otherDistrict, otherProvince]) {
      await created.db.sql`
        insert into group_memberships (group_id, user_id, role, status, joined_at, created_at, updated_at)
        values ((select id from groups where public_id = ${group.publicId}), ${reader.userId}, 'member', 'active', now(), now(), now())
      `;
      expect(ids(await reader.agent.get(path))).toEqual([]);
    }
    for (const status of ['left', 'removed', 'banned']) {
      await created.db
        .sql`update group_memberships set status = ${status}, ended_at = now() where user_id = ${member.userId}`;
      expect(ids(await member.agent.get(path))).toEqual([]);
    }
    await created.db
      .sql`update group_memberships set status = 'active', ended_at = null where user_id = ${member.userId}`;
    await created.db
      .sql`insert into user_blocks (blocker_user_id, blocked_user_id) values (${member.userId}, ${owner.userId})`;
    expect(ids(await member.agent.get(path))).toEqual([]);
    await created.db
      .sql`delete from user_blocks where blocker_user_id = ${member.userId} and blocked_user_id = ${owner.userId}`;
    await setGroupStatus(group.publicId, 'suspended');
    expect(ids(await owner.agent.get(path))).toEqual([]);
    expect(ids(await member.agent.get(path))).toEqual([]);
  });

  it('late-joining member can read historical group posts', async () => {
    const admin = await superAdmin('histadm');
    const owner = await signedInAt('histown');
    const lateMember = await signedInAt('histlate');
    const group = await createApprovedGroup(owner, admin, nextGroupName('History Group'));
    const historical = await createGroupPost(owner, group.slug, `Historical post ${RUN_ID}`);

    await joinGroup(lateMember, group.slug);
    const feed = await lateMember.agent.get(`/api/v1/groups/${group.slug}/posts`);
    expect(feed.status).toBe(200);
    expect(
      (feed.body.posts as { publicId: string; body: string | null }[]).some(
        (post) => post.publicId === historical.publicId && post.body === historical.body,
      ),
    ).toBe(true);

    const detail = await lateMember.agent.get(`/api/v1/posts/${historical.publicId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.post.publicId).toBe(historical.publicId);
  });

  it('56 and 58. keeps category seed idempotent and reports the phase migration as applied', async () => {
    const before = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count from group_categories
    `;
    await created.db.sql`
      insert into group_categories (slug, name_key, position)
      values
        ('local-life', 'groups.categories.localLife', 10),
        ('sports', 'groups.categories.sports', 20),
        ('culture', 'groups.categories.culture', 30),
        ('parents', 'groups.categories.parents', 40),
        ('help-and-solidarity', 'groups.categories.helpAndSolidarity', 50),
        ('hobbies', 'groups.categories.hobbies', 60)
      on conflict (slug) do update
      set name_key = excluded.name_key,
          position = excluded.position,
          active = true,
          updated_at = now()
    `;
    const after = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count from group_categories
    `;
    expect(after[0]?.count).toBe(before[0]?.count);

    const migration = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count
      from drizzle.__drizzle_migrations
      where hash is not null
    `;
    expect(Number(migration[0]?.count ?? 0)).toBeGreaterThanOrEqual(1);
  });

  it('loads my groups for owners, members and empty accounts without leaking drafts', async () => {
    const anonymous = request.agent(created.app.getHttpServer());
    expect((await anonymous.get('/api/v1/groups/mine')).status).toBe(401);

    const owner = await signedInAt('mineo');
    const member = await signedInAt('minem');
    const stranger = await signedInAt('mines');
    const empty = await signedInAt('minee');
    const admin = await superAdmin('minea');

    const draft = await createGroup(owner, nextGroupName('Mine Draft'));
    const active = await createApprovedGroup(owner, admin, nextGroupName('Mine Active'));
    await joinGroup(member, active.slug);

    const ownerMine = await owner.agent.get('/api/v1/groups/mine?limit=30');
    expect(ownerMine.status).toBe(200);
    expect(ownerMine.headers['cache-control']).toContain('no-store');
    const ownerIds = (ownerMine.body.groups as { publicId: string; status: string }[]).map(
      (group) => group.publicId,
    );
    expect(ownerIds).toContain(draft.publicId);
    expect(ownerIds).toContain(active.publicId);

    const memberMine = await member.agent.get('/api/v1/groups/mine?limit=30');
    expect(memberMine.status).toBe(200);
    const memberIds = (memberMine.body.groups as { publicId: string }[]).map(
      (group) => group.publicId,
    );
    expect(memberIds).toContain(active.publicId);
    expect(memberIds).not.toContain(draft.publicId);

    const strangerMine = await stranger.agent.get('/api/v1/groups/mine?limit=30');
    expect(strangerMine.status).toBe(200);
    const strangerIds = (strangerMine.body.groups as { publicId: string }[]).map(
      (group) => group.publicId,
    );
    expect(strangerIds).not.toContain(draft.publicId);
    expect(strangerIds).not.toContain(active.publicId);

    const emptyMine = await empty.agent.get('/api/v1/groups/mine?limit=30');
    expect(emptyMine.status).toBe(200);
    expect(emptyMine.body.groups).toEqual([]);
    expect(emptyMine.body.nextCursor).toBeNull();
  });
});
