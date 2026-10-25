import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import { registerMember } from '../auth/test-register-member.js';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { groupInterestFixture } from '../groups/test-group-interests.js';

const origin = 'http://127.0.0.1:3000';
const runId = randomUUID().slice(0, 8);
type Member = { agent: ReturnType<typeof request.agent>; id: string; username: string };

describe('admin governance and group interest boundaries', () => {
  let created: CreatedApi;
  let provinceId: string;
  let districtId: string;
  let otherDistrictId: string;
  let root: Member;
  let regional: Member;
  let member: Member;
  let sequence = 0;

  async function account() {
    sequence += 1;
    const username = `ag${runId}${sequence}`;
    const agent = request.agent(created.app.getHttpServer());
    const registered = await registerMember(created, agent, {
      email: `${username}@example.com`,
      password: 'ValidPass12',
      username,
      firstName: 'Ada',
      lastName: 'Test',
      birthDate: '1990-01-15',
      hideLastName: false,
      termsAccepted: true,
      privacyAccepted: true,
    });
    expect(registered.status).toBe(200);
    expect(
      (
        await agent
          .post('/api/v1/profile/location')
          .set('Origin', origin)
          .send({ provinceId, districtId })
      ).status,
    ).toBe(201);
    return { agent, id: registered.body.user.id as string, username };
  }
  async function group(owner: Member, selection: Awaited<ReturnType<typeof groupInterestFixture>>) {
    const response = await owner.agent
      .post('/api/v1/groups')
      .set('Origin', origin)
      .send({
        name: `Governance ${runId} ${++sequence}`,
        description: 'Safe group interest and governance integration fixture',
        scope: 'district',
        ...selection,
      });
    expect(response.status).toBe(201);
    return response.body.group as {
      publicId: string;
      slug: string;
      interestReviewRequired: boolean;
      interests: { publicId: string }[];
    };
  }
  beforeAll(async () => {
    created = await createApiApp(
      loadApiEnv({
        ...process.env,
        SESSION_COOKIE_SECURE: 'false',
        PASSWORD_ARGON2_MEMORY_KIB: '4096',
        PASSWORD_ARGON2_TIME_COST: '1',
        AUTH_RATE_LIMIT_REGISTER_IP_MAX: '2000',
        AUTH_RATE_LIMIT_LOGIN_IP_MAX: '2000',
        AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '2000',
      }),
    );
    await created.app.listen(0, '127.0.0.1');
    await seedTurkiyeLocations(created.db);
    const locations = await created.db.sql<
      { province_id: string; id: string; slug: string }[]
    >`select d.province_id, d.id, d.slug from districts d join provinces p on p.id = d.province_id where p.slug = 'antalya' and d.slug in ('muratpasa', 'kepez')`;
    provinceId = locations.find((location) => location.slug === 'muratpasa')!.province_id;
    districtId = locations.find((location) => location.slug === 'muratpasa')!.id;
    otherDistrictId = locations.find((location) => location.slug === 'kepez')!.id;
    root = await account();
    regional = await account();
    member = await account();
    await created.db
      .sql`insert into platform_role_assignments(user_id, role) values (${root.id}, 'super_admin')`;
    await created.db
      .sql`insert into platform_role_assignments(user_id, role, province_id, district_id) values (${regional.id}, 'district_admin', ${provinceId}, ${districtId})`;
  });
  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
  });

  it('reactivates archived groups only through scoped platform management and records the decision once', async () => {
    const owner = await account();
    const selection = await groupInterestFixture(created, `reactivate-${runId}`);
    const local = await group(owner, selection);
    const foreign = await group(owner, selection);
    await created.db
      .sql`update groups set status = 'active' where public_id = any(${[local.publicId, foreign.publicId]}::uuid[])`;
    await created.db
      .sql`update groups set district_id = ${otherDistrictId} where public_id = ${foreign.publicId}`;
    for (const item of [local, foreign]) {
      const archived = await root.agent
        .delete(`/api/v1/admin/groups/${item.publicId}`)
        .set('Origin', origin)
        .send({ reason: 'Archive for administrative review' });
      expect(archived.status).toBe(200);
      expect(archived.body.group.status).toBe('archived');
    }
    const path = `/api/v1/admin/groups/${local.publicId}/reactivate`;
    expect(
      (await owner.agent.post(path).set('Origin', origin).send({ reason: 'Owner request' })).status,
    ).toBe(403);
    expect((await root.agent.post(path).set('Origin', origin).send({ reason: '  ' })).status).toBe(
      400,
    );
    expect(
      (
        await root.agent
          .post(`/api/v1/admin/groups/${local.publicId}/approve`)
          .set('Origin', origin)
          .send({})
      ).status,
    ).toBe(404);
    expect(
      (
        await regional.agent
          .post(`/api/v1/admin/groups/${foreign.publicId}/reactivate`)
          .set('Origin', origin)
          .send({ reason: 'Outside region' })
      ).status,
    ).toBe(403);
    const restored = await regional.agent
      .post(path)
      .set('Origin', origin)
      .send({ reason: '  Review completed  ' });
    expect(restored.status).toBe(201);
    expect(restored.body.group).toMatchObject({
      status: 'active',
      memberCount: 1,
      interests: expect.arrayContaining([
        expect.objectContaining({ publicId: selection.interestPublicIds[0] }),
      ]),
    });
    expect(
      (await root.agent.post(path).set('Origin', origin).send({ reason: 'Already active' })).status,
    ).toBe(409);
    const history = await created.db.sql<
      { from_status: string; to_status: string; actor_user_id: string; reason: string }[]
    >`
      select from_status, to_status, actor_user_id, reason from group_status_history
      where group_id = (select id from groups where public_id = ${local.publicId}) and from_status = 'archived'
    `;
    expect(history).toEqual([
      {
        from_status: 'archived',
        to_status: 'active',
        actor_user_id: regional.id,
        reason: 'Review completed',
      },
    ]);
    const audit = await created.db.sql<{ metadata: Record<string, unknown> }[]>`
      select metadata from admin_audit_events where target_public_id = ${local.publicId} and action = 'group.reactivate'
    `;
    expect(audit).toHaveLength(1);
    expect(audit[0]!.metadata).toMatchObject({
      reason: 'Review completed',
      fromStatus: 'archived',
      toStatus: 'active',
    });
    const parallel = await Promise.all(
      [1, 2].map(() =>
        root.agent
          .post(`/api/v1/admin/groups/${foreign.publicId}/reactivate`)
          .set('Origin', origin)
          .send({ reason: 'Super administrator review' }),
      ),
    );
    expect(parallel.map((result) => result.status).sort()).toEqual([201, 409]);
    await created.db
      .sql`update groups set status = 'suspended' where public_id = ${local.publicId}`;
    expect(
      (await root.agent.post(path).set('Origin', origin).send({ reason: 'Suspension is separate' }))
        .status,
    ).toBe(409);
  });

  it('returns organization submission and actual decision dates without inventing a pending decision', async () => {
    const owner = await account();
    const submittedAt = '2026-10-01T09:15:00.000Z';
    const [organization] = await created.db.sql<{ id: string; public_id: string }[]>`
      insert into organizations(type, legal_name, status, owner_user_id, submitted_at)
      values ('business', ${`Date fixture ${runId}`}, 'pending_approval', ${owner.id}, ${submittedAt}) returning id, public_id
    `;
    await created.db.sql`
      insert into organization_profiles(organization_id, slug, display_name, province_id, district_id, status, submitted_at)
      values (${organization!.id}, ${`date-fixture-${runId}`}, 'Date fixture', ${provinceId}, ${districtId}, 'pending_approval', '2026-10-01T10:00:00Z')
    `;
    const path = `/api/v1/admin/organizations/${organization!.public_id}`;
    const pending = await root.agent
      .get('/api/v1/admin/organizations/pending')
      .query({ limit: 50 });
    expect(pending.status).toBe(200);
    expect(
      pending.body.organizations.find(
        (item: { publicId: string }) => item.publicId === organization!.public_id,
      ),
    ).toMatchObject({
      submittedAt,
      approvedAt: null,
      decidedAt: null,
    });
    const rejected = await root.agent
      .post(`${path}/reject`)
      .set('Origin', origin)
      .send({ reason: 'Registration review incomplete' });
    expect(rejected.status).toBe(201);
    const [decision] = await created.db.sql<{ created_at: Date | string }[]>`
      select created_at from organization_status_history where organization_id = ${organization!.id} and to_status = 'rejected' order by created_at desc limit 1
    `;
    expect(rejected.body.organization).toMatchObject({
      submittedAt,
      approvedAt: null,
      decidedAt: new Date(decision!.created_at).toISOString(),
      rejectionReason: 'Registration review incomplete',
    });
    const resubmittedAt = '2026-10-02T11:00:00.000Z';
    await created.db
      .sql`update organizations set status = 'pending_approval', submitted_at = ${resubmittedAt} where id = ${organization!.id}`;
    await created.db
      .sql`update organization_profiles set status = 'pending_approval' where organization_id = ${organization!.id}`;
    const resubmitted = await root.agent
      .get('/api/v1/admin/organizations/pending')
      .query({ limit: 50 });
    expect(
      resubmitted.body.organizations.find(
        (item: { publicId: string }) => item.publicId === organization!.public_id,
      ),
    ).toMatchObject({
      submittedAt: resubmittedAt,
      decidedAt: null,
    });
  });

  it('requires a valid active single-category selection and keeps local fallback within the district', async () => {
    const selected = await groupInterestFixture(created, `selected-${runId}`);
    const other = await groupInterestFixture(created, `other-${runId}`);
    const body = {
      name: `Invalid ${runId}`,
      description: 'Valid group description for selection validation',
      scope: 'district',
    };
    expect(
      (await member.agent.post('/api/v1/groups').set('Origin', origin).send(body)).status,
    ).toBe(400);
    for (const interestPublicIds of [
      [],
      [...selected.interestPublicIds, ...selected.interestPublicIds],
      other.interestPublicIds,
    ]) {
      expect(
        (
          await member.agent
            .post('/api/v1/groups')
            .set('Origin', origin)
            .send({ ...body, ...selected, interestPublicIds })
        ).status,
      ).toBe(400);
    }
    const matching = await group(member, selected);
    const fallback = await group(member, other);
    const foreign = await group(member, selected);
    await created.db
      .sql`update group_categories set slug = ${`legacy-${runId}`} where id = (select category_id from groups where public_id = ${matching.publicId})`;
    await created.db
      .sql`update groups set status = 'active' where public_id = any(${[matching.publicId, fallback.publicId, foreign.publicId]}::uuid[])`;
    await created.db
      .sql`update groups set district_id = ${otherDistrictId} where public_id = ${foreign.publicId}`;
    await created.db
      .sql`insert into user_interests(user_id, interest_id) select ${member.id}, id from interests where public_id = ${selected.interestPublicIds[0]!}`;
    const recommendations = await member.agent
      .get('/api/v1/groups')
      .query({ recommended: true, category: `selected-${runId}`, limit: 30 });
    expect(recommendations.status).toBe(200);
    expect(recommendations.body.groups.map((item: { publicId: string }) => item.publicId)).toEqual([
      matching.publicId,
    ]);
    expect(matching.interestReviewRequired).toBe(false);
    expect(matching.interests.map((interest) => interest.publicId)).toEqual(
      selected.interestPublicIds,
    );
    await created.db.sql`delete from user_interests where user_id = ${member.id}`;
    const local = await member.agent.get('/api/v1/groups').query({ recommended: true, limit: 30 });
    const localIds = local.body.groups.map((item: { publicId: string }) => item.publicId);
    expect(localIds).toContain(matching.publicId);
    expect(localIds).toContain(fallback.publicId);
    expect(localIds).not.toContain(foreign.publicId);
    await created.db
      .sql`update groups set interest_review_required = true where public_id = ${matching.publicId}`;
    const reviewQueue = await root.agent
      .get('/api/v1/admin/groups')
      .query({ reviewRequired: true, limit: 30 });
    expect(reviewQueue.status).toBe(200);
    expect(
      reviewQueue.body.groups.every(
        (item: { interestReviewRequired: boolean }) => item.interestReviewRequired,
      ),
    ).toBe(true);
    const repaired = await root.agent
      .patch(`/api/v1/admin/groups/${matching.publicId}`)
      .set('Origin', origin)
      .send(selected);
    expect(repaired.status).toBe(200);
    expect(repaired.body.group.interestReviewRequired).toBe(false);
    await created.db
      .sql`update interests set active = false where public_id = ${selected.interestPublicIds[0]!}`;
    const [flagged] = await created.db.sql<
      { interest_review_required: boolean }[]
    >`select interest_review_required from groups where public_id = ${matching.publicId}`;
    expect(flagged!.interest_review_required).toBe(true);
  });

  it('matches upcoming and active events before local fallback without crossing district boundaries', async () => {
    const viewer = await account();
    const selection = await groupInterestFixture(created, `events-${runId}`);
    const [interest] = await created.db.sql<
      { id: string }[]
    >`select id from interests where public_id = ${selection.interestPublicIds[0]!}`;
    await created.db
      .sql`insert into user_interests(user_id, interest_id) values (${viewer.id}, ${interest!.id})`;
    const [category] = await created.db.sql<
      { id: string }[]
    >`insert into event_categories(slug, name_key) values (${`events-${runId}`}, ${`Integration events ${runId}`}) returning id`;
    await created.db
      .sql`insert into recommendation_interest_links(interest_id, event_category_id) values (${interest!.id}, ${category!.id})`;
    const [otherCategory] = await created.db.sql<
      { id: string }[]
    >`insert into event_categories(slug, name_key) values (${`other-events-${runId}`}, ${`Other integration events ${runId}`}) returning id`;
    const identifiers: { public_id: string; timing: string; kind: string }[] = [];
    for (const timing of ['upcoming', 'active']) {
      for (const kind of ['matching', 'fallback', 'foreign']) {
        const [event] = await created.db.sql<{ public_id: string }[]>`
          insert into events(slug, title, description, category_id, organizer_type, organizer_user_id, province_id, district_id,
            scope, status, capacity, starts_at, ends_at, registration_deadline, venue_name)
          values (${`interest-${runId}-${timing}-${kind}`}, 'Interest event fixture', 'Safe recommendation integration fixture',
            ${kind === 'fallback' ? otherCategory!.id : category!.id}, 'user', ${viewer.id}, ${provinceId}, ${kind === 'foreign' ? otherDistrictId : districtId},
            'district', 'published', 10, now() + ${timing === 'active' ? '-1 hour' : '1 day'}::interval,
            now() + ${timing === 'active' ? '1 hour' : '2 days'}::interval, now() - interval '2 hours', 'Local park') returning public_id
        `;
        identifiers.push({ public_id: event!.public_id, timing, kind });
      }
      const result = await viewer.agent
        .get('/api/v1/events')
        .query({ recommended: true, timing, limit: 30 });
      expect(result.status, JSON.stringify(result.body)).toBe(200);
      expect(result.body.events.map((event: { publicId: string }) => event.publicId)).toEqual([
        identifiers.find((event) => event.timing === timing && event.kind === 'matching')!
          .public_id,
      ]);
    }
    await created.db.sql`delete from user_interests where user_id = ${viewer.id}`;
    const fallback = await viewer.agent
      .get('/api/v1/events')
      .query({ recommended: true, timing: 'active', category: `events-${runId}`, limit: 30 });
    expect(fallback.status).toBe(200);
    expect(fallback.body.events.map((event: { publicId: string }) => event.publicId)).toEqual([
      identifiers.find((event) => event.timing === 'active' && event.kind === 'matching')!
        .public_id,
    ]);
  });

  it('lists direct regional assignments and revokes real authorization immediately without deleting accounts', async () => {
    const manager = await account();
    const [assignment] = await created.db.sql<
      { id: string }[]
    >`insert into platform_role_assignments(user_id, role, province_id) values (${manager.id}, 'province_admin', ${provinceId}) returning id`;
    const listing = await root.agent
      .get('/api/v1/admin/community-assignments')
      .query({ q: manager.username });
    expect(listing.status).toBe(200);
    expect(listing.body.assignments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ publicId: assignment!.id, source: 'platform', active: true }),
      ]),
    );
    expect(
      (
        await regional.agent
          .get('/api/v1/admin/community-assignments')
          .query({ role: 'province_representative' })
      ).status,
    ).toBe(403);
    expect((await member.agent.get('/api/v1/admin/community-assignments')).status).toBe(403);
    expect((await manager.agent.get('/api/v1/admin/dashboard')).status).toBe(200);
    expect(
      (
        await root.agent
          .post(`/api/v1/admin/community-assignments/${assignment!.id}/revoke`)
          .set('Origin', origin)
          .send({ source: 'platform', reason: 'Authority review completed' })
      ).status,
    ).toBe(201);
    expect((await manager.agent.get('/api/v1/admin/dashboard')).status).toBe(403);
    expect((await manager.agent.get('/api/v1/profile/me')).status).toBe(200);
    const history = await root.agent
      .get('/api/v1/admin/community-assignments')
      .query({ q: manager.username, includeRevoked: true });
    expect(history.body.assignments[0].active).toBe(false);
  });

  it('preserves group owners and restores only platform-managed group permissions', async () => {
    const owner = await account();
    const representative = await account();
    const owned = await group(owner, await groupInterestFixture(created, `roles-${runId}`));
    await created.db.sql`update groups set status = 'active' where public_id = ${owned.publicId}`;
    for (const target of [owner, representative]) {
      const assigned = await root.agent
        .post('/api/v1/admin/community-applications/assign')
        .set('Origin', origin)
        .send({
          userId: target.id,
          role: 'group_representative',
          groupSlug: owned.slug,
          reason: 'Appointed by platform',
        });
      expect(assigned.status).toBe(201);
      const listing = await root.agent
        .get('/api/v1/admin/community-assignments')
        .query({ q: target.username, role: 'group_representative' });
      const assignment = listing.body.assignments[0] as {
        publicId: string;
        groupRoleManaged: boolean;
      };
      expect(assignment.groupRoleManaged).toBe(target !== owner);
      expect(
        (
          await root.agent
            .post(`/api/v1/admin/community-assignments/${assignment.publicId}/revoke`)
            .set('Origin', origin)
            .send({ reason: 'Representative term ended' })
        ).status,
      ).toBe(201);
      const [membership] = await created.db.sql<
        { role: string }[]
      >`select gm.role from group_memberships gm join groups g on g.id = gm.group_id where g.public_id = ${owned.publicId} and gm.user_id = ${target.id}`;
      expect(membership!.role).toBe(target === owner ? 'owner' : 'member');
    }
  });

  it('enforces one primary interest and allows only scoped platform administrators to add or remove News', async () => {
    const owner = await account();
    const primary = await groupInterestFixture(created, `single-${runId}`);
    const newsCategory = await groupInterestFixture(created, `media-${runId}`);
    const [news] = await created.db.sql<
      { id: string; public_id: string; group_admin_only: boolean }[]
    >`
      insert into interests(category_id, slug, name, active)
      select id, 'news', 'Haberler', true from interest_categories where public_id = ${newsCategory.interestCategoryPublicId}
      on conflict(slug) do update set active = true returning id, public_id, group_admin_only
    `;
    expect(news!.group_admin_only).toBe(true);
    const payload = {
      name: `Single interest ${runId}`,
      description: 'Group with one primary interest and optional administrator news',
      scope: 'district',
    };
    for (const selection of [
      {
        ...primary,
        interestPublicIds: [...primary.interestPublicIds, ...newsCategory.interestPublicIds],
      },
      { ...newsCategory, interestPublicIds: [news!.public_id] },
      { ...primary, newsInterestPublicId: news!.public_id },
    ])
      expect(
        (
          await owner.agent
            .post('/api/v1/groups')
            .set('Origin', origin)
            .send({ ...payload, ...selection })
        ).status,
      ).toBe(400);
    const owned = await group(owner, primary);
    expect(
      (
        await owner.agent
          .patch(`/api/v1/groups/${owned.slug}`)
          .set('Origin', origin)
          .send({ categorySlug: 'news' })
      ).status,
    ).toBe(400);
    expect(
      (
        await owner.agent
          .patch(`/api/v1/groups/${owned.slug}`)
          .set('Origin', origin)
          .send({ newsInterestPublicId: news!.public_id })
      ).status,
    ).toBe(400);
    const assigned = await root.agent
      .patch(`/api/v1/admin/groups/${owned.publicId}`)
      .set('Origin', origin)
      .send({ newsInterestPublicId: news!.public_id });
    expect(assigned.status).toBe(200);
    expect(assigned.body.group.interests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ publicId: news!.public_id, adminAssigned: true }),
      ]),
    );
    expect(assigned.body.group.interests).toHaveLength(2);
    const replacement = await groupInterestFixture(created, `replacement-${runId}`);
    const changed = await owner.agent
      .patch(`/api/v1/groups/${owned.slug}`)
      .set('Origin', origin)
      .send(replacement);
    expect(changed.status).toBe(200);
    expect(changed.body.group.interests).toHaveLength(2);
    expect(changed.body.group.interests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ publicId: news!.public_id, adminAssigned: true }),
        expect.objectContaining({
          publicId: replacement.interestPublicIds[0],
          adminAssigned: false,
        }),
      ]),
    );
    expect(
      (
        await root.agent
          .patch(`/api/v1/admin/groups/${owned.publicId}`)
          .set('Origin', origin)
          .send({ newsInterestPublicId: replacement.interestPublicIds[0] })
      ).status,
    ).toBe(400);
    const removed = await root.agent
      .patch(`/api/v1/admin/groups/${owned.publicId}`)
      .set('Origin', origin)
      .send({ newsInterestPublicId: null });
    expect(removed.status).toBe(200);
    expect(removed.body.group.interests).toHaveLength(1);
    await created.db
      .sql`update groups set district_id = ${otherDistrictId} where public_id = ${owned.publicId}`;
    expect(
      (
        await regional.agent
          .patch(`/api/v1/admin/groups/${owned.publicId}`)
          .set('Origin', origin)
          .send({ newsInterestPublicId: news!.public_id })
      ).status,
    ).toBe(403);
    await created.db
      .sql`update interests set name = ${`Renamed ${runId}`}, slug = ${`renamed-news-${runId}`} where id = ${news!.id}`;
    const [renamed] = await created.db.sql<
      { group_admin_only: boolean }[]
    >`select group_admin_only from interests where id = ${news!.id}`;
    expect(renamed!.group_admin_only).toBe(true);
  });

  it('records safe before/after and denials, enforces scope and keeps request records immutable', async () => {
    const owned = await group(
      await account(),
      await groupInterestFixture(created, `audit-${runId}`),
    );
    const changed = await regional.agent
      .patch(`/api/v1/admin/groups/${owned.publicId}`)
      .set('Origin', origin)
      .send({ name: `Reviewed ${runId}` });
    expect(changed.status).toBe(200);
    await created.db
      .sql`update groups set district_id = ${otherDistrictId} where public_id = ${owned.publicId}`;
    expect(
      (
        await regional.agent
          .patch(`/api/v1/admin/groups/${owned.publicId}`)
          .set('Origin', origin)
          .send({ name: 'Foreign change denied' })
      ).status,
    ).toBe(403);
    const audit = await root.agent
      .get('/api/v1/admin/audit')
      .query({ actorUserId: regional.id, source: 'request', regionalOnly: true, limit: 50 });
    expect(audit.status).toBe(200);
    const changes = audit.body.events.filter(
      (event: { targetPublicId: string }) => event.targetPublicId === owned.publicId,
    ) as { publicId: string; actorRole: string; metadata: Record<string, unknown> }[];
    expect(changes).toHaveLength(2);
    expect(changes.every((event) => event.actorRole === 'district_admin')).toBe(true);
    const success = changes.find((event) => event.metadata.outcome === 'success')!;
    expect(success.metadata.before).toMatchObject({ name: expect.stringContaining('Governance') });
    expect(success.metadata.after).toMatchObject({ name: `Reviewed ${runId}` });
    expect(
      changes.find((event) => event.metadata.outcome === 'denied')!.metadata.before,
    ).toBeNull();
    expect(
      (await regional.agent.get('/api/v1/admin/audit').query({ regionalOnly: true })).status,
    ).toBe(403);
    expect((await root.agent.get('/api/v1/admin/audit').query({ cursor: 'invalid' })).status).toBe(
      400,
    );
    await expect(
      created.db
        .sql`update admin_request_audit_events set metadata = '{}' where public_id = ${success.publicId}`,
    ).rejects.toThrow();
    await expect(
      created.db.sql`delete from admin_request_audit_events where public_id = ${success.publicId}`,
    ).rejects.toThrow();
    const first = await root.agent
      .get('/api/v1/admin/audit')
      .query({ actorUserId: regional.id, source: 'request', limit: 1 });
    expect(first.body.nextCursor).toBeTruthy();
    const second = await root.agent.get('/api/v1/admin/audit').query({
      actorUserId: regional.id,
      source: 'request',
      limit: 1,
      cursor: first.body.nextCursor,
    });
    expect(second.status).toBe(200);
    expect(second.body.events[0].publicId).not.toBe(first.body.events[0].publicId);
  });
});
