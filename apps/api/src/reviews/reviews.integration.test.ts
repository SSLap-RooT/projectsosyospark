import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { registerMember } from '../auth/test-register-member.js';

const ORIGIN = 'http://127.0.0.1:3000';
const run = `rev${randomUUID().replaceAll('-', '').slice(0, 9)}`;
type User = { id: string; agent: ReturnType<typeof request.agent> };

describe('verified attendance review HTTP integration', () => {
  let created: CreatedApi;
  let province: string;
  let district: string;
  let otherDistrict: string;
  let author: User;
  let peer: User;
  let owner: User;
  let admin: User;
  let outsider: User;
  let business: { id: string; slug: string };
  let category: string;
  let seq = 0;
  async function user(name: string, elsewhere = false): Promise<User> {
    const agent = request.agent(created.app.getHttpServer());
    const username = `${run}${name}`.slice(0, 24);
    const response = await registerMember(
      created,
      agent,
      {
        username,
        email: `${username}@example.com`,
        password: 'ReviewPass12',
        firstName: 'Ada',
        lastName: 'Hidden',
        hideLastName: true,
        birthDate: '1990-01-01',
        termsAccepted: true,
        privacyAccepted: true,
      },
      `198.51.100.${++seq}`,
    );
    expect(response.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: province, districtId: elsewhere ? otherDistrict : district });
    expect(location.status).toBe(201);
    return { agent, id: response.body.user.id as string };
  }
  async function fixture(
    options: {
      user?: User;
      verified?: boolean;
      future?: boolean;
      host?: boolean;
      source?: string;
    } = {},
  ) {
    const participant = options.user ?? author;
    const slug = `${run}-event-${++seq}`;
    const start = options.future
      ? new Date(Date.now() + 3600000)
      : new Date(Date.UTC(2000, 0, seq));
    const end = new Date(start.getTime() + 1800000);
    const [event] = await created.db.sql<{ id: string }[]>`insert into events
      (slug,title,description,category_id,organizer_type,organizer_user_id,province_id,district_id,scope,status,capacity,starts_at,ends_at,registration_deadline,attendance_mode)
      values (${slug},${slug},'Review integration fixture',${category},'user',${owner.id},${province},${district},'district','published',10,${start.toISOString()},${end.toISOString()},${start.toISOString()},'event_code') returning id`;
    if (!event) throw new Error('Missing event fixture');
    let assignmentId: string | null = null;
    if (options.host !== false) {
      const [host] = await created.db.sql<{ id: string }[]>`insert into event_host_assignments
        (event_id,organization_profile_id,assigned_by_user_id,reserved_capacity_snapshot,official_venue_snapshot)
        values (${event.id},${business.id},${owner.id},10,'{}') returning id`;
      assignmentId = host!.id;
    }
    const [participation] = await created.db.sql<
      { id: string }[]
    >`insert into event_participations (event_id,user_id,status)
      values (${event.id},${participant.id},'checked_in') returning id`;
    await created.db
      .sql`insert into event_check_ins (event_id,participation_id,checked_in_by_user_id,attendance_level,verification_source,official_host_assignment_id)
      values (${event.id},${participation!.id},${owner.id},${options.verified === false ? 'self_present' : 'verified'},${options.source ?? (options.verified === false ? 'none' : 'event_qr')},${assignmentId})`;
    return {
      id: event.id,
      slug,
      participationId: participation!.id,
      assignmentId,
      path: `/api/v1/events/${slug}/reviews`,
    };
  }
  beforeAll(async () => {
    created = await createApiApp(
      loadApiEnv({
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
        LOG_LEVEL: 'error',
      }),
    );
    await created.app.listen(0, '127.0.0.1');
    await seedTurkiyeLocations(created.db);
    const locations = await created.db.sql<
      { province: string; district: string; slug: string }[]
    >`select p.id as province,d.id as district,d.slug from provinces p join districts d on d.province_id=p.id where p.slug='antalya' and d.slug in ('muratpasa','kepez')`;
    province = locations[0]!.province;
    district = locations.find((l) => l.slug === 'muratpasa')!.district;
    otherDistrict = locations.find((l) => l.slug === 'kepez')!.district;
    author = await user('author');
    peer = await user('peer');
    owner = await user('owner');
    admin = await user('admin');
    outsider = await user('outside', true);
    await created.db
      .sql`insert into platform_role_assignments (user_id,role) values (${admin.id},'super_admin')`;
    await created.db
      .sql`insert into event_categories (slug,name_key,position) values ('community','events.categories.community',10) on conflict (slug) do nothing`;
    const [cat] = await created.db.sql<
      { id: string }[]
    >`select id from event_categories where slug='community'`;
    category = cat!.id;
    const [org] = await created.db.sql<
      { id: string }[]
    >`insert into organizations (type,legal_name,status,owner_user_id) values ('business',${run},'active',${owner.id}) returning id`;
    const slug = `${run}-business`;
    const [profile] = await created.db.sql<
      { id: string }[]
    >`insert into organization_profiles (organization_id,slug,display_name,province_id,district_id,status) values (${org!.id},${slug},'Verified host',${province},${district},'active') returning id`;
    business = { id: profile!.id, slug };
  });
  afterAll(async () => {
    if (created) {
      await created.app.close();
      await created.db.close();
    }
  });

  it('publishes independent event and business reviews, hides surname and never caches authenticated responses', async () => {
    const event = await fixture();
    const before = await author.agent.get(event.path);
    expect(before.status, JSON.stringify(before.body)).toBe(200);
    expect(before.headers['cache-control']).toContain('no-store');
    expect(before.body.eligibility).toMatchObject({
      canReviewEvent: true,
      canReviewBusiness: true,
    });
    const posted = await author.agent
      .post(event.path)
      .set('Origin', ORIGIN)
      .send({ target: 'event', rating: 5, body: 'Excellent event' });
    expect(posted.status, JSON.stringify(posted.body)).toBe(201);
    expect(posted.body.review.author.displayName).toBe('Ada');
    const middle = await author.agent.get(event.path);
    expect(middle.body.ownReviews.business).toBeNull();
    const businessReview = await author.agent
      .post(event.path)
      .set('Origin', ORIGIN)
      .send({ target: 'business', rating: 4, body: 'Helpful venue staff' });
    expect(businessReview.status, JSON.stringify(businessReview.body)).toBe(201);
    expect(businessReview.body.review.business.slug).toBe(business.slug);
    const list = await peer.agent.get(`/api/v1/organizations/${business.slug}/reviews?limit=3`);
    expect(list.status).toBe(200);
    expect(list.body.reviews.map((r: { publicId: string }) => r.publicId)).toContain(
      businessReview.body.review.publicId,
    );
    const after = await peer.agent.get(event.path);
    expect(after.body.summary).toEqual({ count: 1, average: 5 });
    expect(after.body.reviews[0].viewerCanEdit).toBe(false);
  });
  it('denies unverified, missing, cancelled and future participation, even for an administrator', async () => {
    const self = await fixture({ verified: false });
    expect(
      (
        await author.agent
          .post(self.path)
          .set('Origin', ORIGIN)
          .send({ target: 'event', rating: 3, body: 'Not verified' })
      ).status,
    ).toBe(403);
    const future = await fixture({ future: true, user: admin });
    await created.db.sql`update events set status='completed' where id=${future.id}`;
    expect(
      (
        await admin.agent
          .post(future.path)
          .set('Origin', ORIGIN)
          .send({ target: 'event', rating: 3, body: 'Still future' })
      ).status,
    ).toBe(403);
    const cancelled = await fixture();
    await created.db
      .sql`update event_participations set status='cancelled_by_participant' where id=${cancelled.participationId}`;
    expect(
      (
        await author.agent
          .post(cancelled.path)
          .set('Origin', ORIGIN)
          .send({ target: 'event', rating: 3, body: 'Cancelled' })
      ).status,
    ).toBe(403);
    const normal = await fixture();
    expect(
      (
        await peer.agent
          .post(normal.path)
          .set('Origin', ORIGIN)
          .send({ target: 'event', rating: 3, body: 'No attendance' })
      ).status,
    ).toBe(403);
    expect((await outsider.agent.get(normal.path)).status).toBe(404);
    expect((await request(created.app.getHttpServer()).get(normal.path)).status).toBe(401);
    expect(
      (
        await author.agent
          .post(normal.path)
          .set('Origin', 'https://invalid.example')
          .send({ target: 'event', rating: 3, body: 'Bad origin' })
      ).status,
    ).toBe(403);
  });
  it('rejects forged targets and out-of-range inputs, and permits event-only submission', async () => {
    const event = await fixture({ host: false });
    for (const body of [
      { target: 'event', rating: 6, body: 'Too high' },
      { target: 'event', rating: 5, body: '😊😊' },
      { target: 'event', rating: 5, body: 'Good', userId: peer.id },
      { target: 'business', rating: 5, body: 'Good', organizationProfileId: business.id },
    ])
      expect((await author.agent.post(event.path).set('Origin', ORIGIN).send(body)).status).toBe(
        400,
      );
    expect(
      (
        await author.agent
          .post(event.path)
          .set('Origin', ORIGIN)
          .send({ target: 'business', rating: 5, body: 'No host' })
      ).status,
    ).toBe(403);
    expect(
      (
        await author.agent
          .post(event.path)
          .set('Origin', ORIGIN)
          .send({ target: 'event', rating: 5, body: 'Good event' })
      ).status,
    ).toBe(201);
  });
  it('serializes duplicate submissions and only lets the author edit, delete and restore their review', async () => {
    const event = await fixture();
    const input = { target: 'event', rating: 4, body: 'Original review' };
    const pair = await Promise.all([
      author.agent.post(event.path).set('Origin', ORIGIN).send(input),
      author.agent.post(event.path).set('Origin', ORIGIN).send(input),
    ]);
    expect(pair.map((r) => r.status).sort()).toEqual([201, 409]);
    const id = pair.find((r) => r.status === 201)!.body.review.publicId as string;
    expect(
      (
        await peer.agent
          .patch(`/api/v1/reviews/${id}`)
          .set('Origin', ORIGIN)
          .send({ rating: 1, body: 'Not my review' })
      ).status,
    ).toBe(404);
    expect((await peer.agent.delete(`/api/v1/reviews/${id}`).set('Origin', ORIGIN)).status).toBe(
      404,
    );
    const edit = await author.agent
      .patch(`/api/v1/reviews/${id}`)
      .set('Origin', ORIGIN)
      .send({ rating: 2, body: 'Edited review' });
    expect(edit.status).toBe(200);
    expect(edit.body.review.body).toBe('Edited review');
    expect((await author.agent.delete(`/api/v1/reviews/${id}`).set('Origin', ORIGIN)).status).toBe(
      200,
    );
    expect((await peer.agent.get(event.path)).body.summary.count).toBe(0);
    const restored = await author.agent.post(event.path).set('Origin', ORIGIN).send(input);
    expect(restored.status).toBe(201);
    expect(restored.body.review.publicId).toBe(id);
  });
  it('supports confidential member and business reports, stores original evidence and prevents restoration after moderation', async () => {
    const event = await fixture();
    const createdReview = await author.agent
      .post(event.path)
      .set('Origin', ORIGIN)
      .send({ target: 'business', rating: 1, body: 'Original reported review' });
    expect(createdReview.status).toBe(201);
    const id = createdReview.body.review.publicId as string;
    const report = { targetType: 'review', targetPublicId: id, reasonCode: 'harassment' };
    expect(
      (await peer.agent.post('/api/v1/reports').set('Origin', ORIGIN).send(report)).status,
    ).toBe(201);
    // A business account managing its venue may report even after changing its personal district.
    await created.db.sql`update users set account_kind='business' where id=${owner.id}`;
    await created.db
      .sql`update user_locations set district_id=${otherDistrict} where user_id=${owner.id} and is_active=true`;
    const businessReport = await owner.agent
      .post('/api/v1/reports')
      .set('Origin', ORIGIN)
      .send(report);
    expect(businessReport.status, JSON.stringify(businessReport.body)).toBe(201);
    expect(businessReport.body.report).not.toHaveProperty('evidence');
    await author.agent
      .patch(`/api/v1/reviews/${id}`)
      .set('Origin', ORIGIN)
      .send({ rating: 5, body: 'Edited after report' });
    const reportId = businessReport.body.report.publicId as string;
    const evidence = await admin.agent.get(`/api/v1/admin/moderation/reports/${reportId}`);
    expect(evidence.status).toBe(200);
    expect(evidence.body.report.evidence).toMatchObject({
      type: 'review',
      body: 'Original reported review',
      rating: 1,
    });
    const resolved = await admin.agent
      .post(`/api/v1/admin/moderation/reports/${reportId}/resolve`)
      .set('Origin', ORIGIN)
      .send({ action: 'remove_review', resolutionNote: 'Violation verified' });
    expect(resolved.status, JSON.stringify(resolved.body)).toBe(201);
    expect(
      (
        await author.agent
          .patch(`/api/v1/reviews/${id}`)
          .set('Origin', ORIGIN)
          .send({ rating: 5, body: 'Restore via edit' })
      ).status,
    ).toBe(404);
    expect(
      (
        await author.agent
          .post(event.path)
          .set('Origin', ORIGIN)
          .send({ target: 'business', rating: 5, body: 'Restore via create' })
      ).status,
    ).toBe(403);
    expect(
      (await peer.agent.get(`/api/v1/organizations/${business.slug}/reviews`)).body.reviews.map(
        (r: { publicId: string }) => r.publicId,
      ),
    ).not.toContain(id);
  });
  it('keeps business reviews tied to the check-in host snapshot after a host replacement', async () => {
    const event = await fixture();
    await created.db
      .sql`update event_host_assignments set status='replaced',cancelled_at=now(),cancellation_reason='Fixture replacement' where id=${event.assignmentId!}`;
    const response = await author.agent
      .post(event.path)
      .set('Origin', ORIGIN)
      .send({ target: 'business', rating: 4, body: 'The attended host' });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(response.body.review.business.slug).toBe(business.slug);
  });
  it('does not attribute a legacy check-in to a host assigned after the attendance', async () => {
    const event = await fixture({ host: false });
    await created.db
      .sql`update event_check_ins set checked_in_at=now()-interval '1 day' where participation_id=${event.participationId}`;
    await created.db
      .sql`insert into event_host_assignments (event_id,organization_profile_id,assigned_by_user_id,reserved_capacity_snapshot,official_venue_snapshot)
      values (${event.id},${business.id},${owner.id},10,'{}')`;
    const response = await author.agent.get(event.path);
    expect(response.status).toBe(200);
    expect(response.body.eligibility).toMatchObject({
      canReviewEvent: true,
      canReviewBusiness: false,
    });
    expect(
      (
        await author.agent
          .post(event.path)
          .set('Origin', ORIGIN)
          .send({ target: 'business', rating: 5, body: 'Incorrect future host' })
      ).status,
    ).toBe(403);
  });

  it('excludes blocked reviewers from public summaries and never serves cancelled-event reviews', async () => {
    const event = await fixture();
    await author.agent
      .post(event.path)
      .set('Origin', ORIGIN)
      .send({ target: 'event', rating: 5, body: 'Visible until blocked' });
    await created.db
      .sql`insert into user_blocks (blocker_user_id,blocked_user_id) values (${peer.id},${author.id})`;
    expect((await peer.agent.get(event.path)).body.summary.count).toBe(0);
    await created.db
      .sql`delete from user_blocks where blocker_user_id=${peer.id} and blocked_user_id=${author.id}`;
    await created.db
      .sql`update events set status='cancelled',cancelled_at=now(),cancellation_reason='Fixture cancellation' where id=${event.id}`;
    expect((await author.agent.get(event.path)).status).toBe(404);
  });
});
