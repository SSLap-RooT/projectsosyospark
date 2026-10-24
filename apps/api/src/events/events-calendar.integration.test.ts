import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `cal${randomUUID().slice(0, 8)}`;
const IN_RANGE_START = '2101-08-13T10:00:00.000Z';
const IN_RANGE_END = '2101-08-13T12:00:00.000Z';
const IN_RANGE_DEADLINE = '2101-08-13T09:00:00.000Z';
const OUT_RANGE_START = '2101-09-13T10:00:00.000Z';
const OUT_RANGE_END = '2101-09-13T12:00:00.000Z';
const OUT_RANGE_DEADLINE = '2101-09-13T09:00:00.000Z';
const FROM = '2101-08-01T00:00:00.000Z';
const TO = '2101-09-01T00:00:00.000Z';

type Agent = ReturnType<typeof request.agent>;

interface SignedInUser {
  agent: Agent;
  userId: string;
}

let userCounter = 0;
let eventCounter = 0;

function nextUser(prefix: string) {
  userCounter += 1;
  const id = `${prefix}_${RUN_ID}_${userCounter}`.replace(/_/g, '').slice(0, 24);
  return {
    email: `${id}@example.com`,
    password: 'ValidPass12',
    username: id,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function eventBody(overrides: Partial<Record<string, unknown>> = {}) {
  eventCounter += 1;
  const startsAt = Date.now() + 86_400_000;
  return {
    title: `Cal ${RUN_ID} ${eventCounter}`,
    description: `Calendar event ${RUN_ID} ${eventCounter} description`,
    categorySlug: 'community',
    organizerType: 'user',
    scope: 'district',
    capacity: 2,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + 7_200_000).toISOString(),
    registrationDeadline: new Date(startsAt).toISOString(),
    venueName: `Venue ${eventCounter}`,
    addressText: `Address ${eventCounter}`,
    publicParticipantList: true,
    ...overrides,
  };
}

describe('API event discover calendar', () => {
  let created: CreatedApi;
  let antalyaProvinceId = '';
  let muratpasaDistrictId = '';
  let izmirProvinceId = '';
  let konakDistrictId = '';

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

    const rows = await created.db.sql<
      { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
    >`
      select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
      from provinces p
      join districts d on d.province_id = p.id
      where (p.slug = 'antalya' and d.slug = 'muratpasa')
         or (p.slug = 'izmir' and d.slug = 'konak')
    `;
    for (const row of rows) {
      if (row.province_slug === 'antalya') {
        antalyaProvinceId = row.province_id;
        muratpasaDistrictId = row.district_id;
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

  async function signedInAt(
    prefix: string,
    provinceId = antalyaProvinceId,
    districtId = muratpasaDistrictId,
  ): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string };
  }

  async function makeSuperAdmin(userId: string) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${userId}, 'super_admin', null, null)
    `;
  }

  async function createPublishedEvent(
    owner: SignedInUser,
    admin: SignedInUser,
    dates = {
      startsAt: IN_RANGE_START,
      endsAt: IN_RANGE_END,
      registrationDeadline: IN_RANGE_DEADLINE,
    },
  ) {
    const createdEvent = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody());
    expect(createdEvent.status).toBe(201);
    const event = createdEvent.body.event as { publicId: string; slug: string };
    expect(
      (await owner.agent.post(`/api/v1/events/${event.slug}/submit`).set('Origin', ORIGIN)).status,
    ).toBe(201);
    const approve = await admin.agent
      .post(`/api/v1/admin/events/${event.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approve.status).toBe(201);
    // Calendar range fixtures intentionally span distant months. Create through
    // the member API first, then move only the fixture's dates in the test DB.
    await created.db.sql`
      update events set starts_at = ${dates.startsAt}, ends_at = ${dates.endsAt},
        registration_deadline = ${dates.registrationDeadline}
      where public_id = ${event.publicId}
    `;
    return approve.body.event as {
      publicId: string;
      slug: string;
      joinCta: string;
      provinceName: string;
      viewerCanJoin: boolean;
    };
  }

  it('returns published local events in range and hides draft, cancelled, other province, out-of-range', async () => {
    const owner = await signedInAt('calown');
    const admin = await signedInAt('caladm');
    await makeSuperAdmin(admin.userId);
    const local = await signedInAt('calloc');
    const izmir = await signedInAt('caliz', izmirProvinceId, konakDistrictId);

    const visible = await createPublishedEvent(owner, admin);
    const later = await createPublishedEvent(owner, admin, {
      startsAt: OUT_RANGE_START,
      endsAt: OUT_RANGE_END,
      registrationDeadline: OUT_RANGE_DEADLINE,
    });
    const draft = await owner.agent.post('/api/v1/events').set('Origin', ORIGIN).send(eventBody());
    expect(draft.status).toBe(201);
    await created.db.sql`
      update events set starts_at = ${IN_RANGE_START}, ends_at = ${IN_RANGE_END},
        registration_deadline = ${IN_RANGE_DEADLINE}
      where public_id = ${draft.body.event.publicId}
    `;
    const cancellable = await createPublishedEvent(owner, admin);
    const cancel = await admin.agent
      .post(`/api/v1/admin/events/${cancellable.publicId}/cancel`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Weather' });
    expect(cancel.status).toBe(201);

    const calendar = await local.agent.get(
      `/api/v1/events/discover-calendar?from=${encodeURIComponent(FROM)}&to=${encodeURIComponent(TO)}`,
    );
    expect(calendar.status).toBe(200);
    expect(calendar.headers['cache-control']).toContain('no-store');
    const ids = calendar.body.items.map((item: { publicId: string }) => item.publicId);
    expect(ids).toContain(visible.publicId);
    expect(ids).not.toContain(later.publicId);
    expect(ids).not.toContain(draft.body.event.publicId);
    expect(ids).not.toContain(cancellable.publicId);

    const agenda = await local.agent
      .get('/api/v1/events/discover-calendar/agenda')
      .query({ from: FROM, to: TO });
    expect(agenda.status).toBe(200);
    const agendaIds = agenda.body.events.map((item: { publicId: string }) => item.publicId);
    expect(agendaIds).toContain(visible.publicId);
    expect(agendaIds).not.toContain(later.publicId);
    expect(agendaIds).not.toContain(draft.body.event.publicId);
    expect(agendaIds).not.toContain(cancellable.publicId);

    const foreign = await izmir.agent.get(
      `/api/v1/events/discover-calendar?from=${encodeURIComponent(FROM)}&to=${encodeURIComponent(TO)}`,
    );
    expect(foreign.status).toBe(200);
    expect(foreign.body.items.map((item: { publicId: string }) => item.publicId)).not.toContain(
      visible.publicId,
    );

    const detail = await local.agent.get(`/api/v1/events/${visible.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.event.joinCta).toBe('join');
    expect(detail.body.event.provinceName).toBeTruthy();
    expect(detail.body.event.viewerCanJoin).toBe(true);

    const join = await local.agent
      .post(`/api/v1/events/${visible.slug}/join`)
      .set('Origin', ORIGIN);
    expect(join.status).toBe(201);
    expect(join.body.event.joinCta).toBe('joined');
    const duplicate = await local.agent
      .post(`/api/v1/events/${visible.slug}/join`)
      .set('Origin', ORIGIN);
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.event.joinCta).toBe('joined');

    const second = await signedInAt('cal2');
    const third = await signedInAt('cal3');
    expect(
      (await second.agent.post(`/api/v1/events/${visible.slug}/join`).set('Origin', ORIGIN)).status,
    ).toBe(201);
    const waitlist = await third.agent
      .post(`/api/v1/events/${visible.slug}/join`)
      .set('Origin', ORIGIN);
    expect(waitlist.status).toBe(201);
    expect(waitlist.body.event.joinCta).toBe('waitlisted');

    const cancelledDetail = await owner.agent.get(`/api/v1/events/${cancellable.slug}`);
    expect(cancelledDetail.status).toBe(200);
    expect(cancelledDetail.body.event.joinCta).toBe('cancelled');
  });

  it.each(['published', 'completed'] as const)(
    'keeps ended %s events in the calendar and agenda, readable but not editable',
    async (status) => {
      const owner = await signedInAt('pastown');
      const admin = await signedInAt('pastadm');
      await makeSuperAdmin(admin.userId);
      const local = await signedInAt('pastloc');
      const foreign = await signedInAt('pastfor', izmirProvinceId, konakDistrictId);
      const event = await createPublishedEvent(owner, admin);
      expect(
        (await local.agent.post(`/api/v1/events/${event.slug}/join`).set('Origin', ORIGIN)).status,
      ).toBe(201);
      await created.db.sql`
        update events set starts_at = '2000-05-01T10:00:00Z', ends_at = '2000-05-01T12:00:00Z',
          registration_deadline = '2000-05-01T09:00:00Z', status = ${status},
          completed_at = ${status === 'completed' ? '2000-05-01T12:00:00Z' : null}::timestamptz
        where public_id = ${event.publicId}
      `;
      const range = { from: '2000-05-01T00:00:00.000Z', to: '2000-05-02T00:00:00.000Z' };
      for (const path of [
        '/api/v1/events/discover-calendar',
        '/api/v1/events/discover-calendar/agenda',
      ]) {
        const response = await local.agent.get(path).query(range);
        expect(response.status).toBe(200);
        expect(response.headers['cache-control']).toContain('no-store');
        expect(response.body.items ?? response.body.events).toEqual(
          expect.arrayContaining([expect.objectContaining({ publicId: event.publicId, status })]),
        );
        const hidden = await foreign.agent.get(path).query(range);
        expect(hidden.status).toBe(200);
        expect(hidden.body.items ?? hidden.body.events).not.toEqual(
          expect.arrayContaining([expect.objectContaining({ publicId: event.publicId })]),
        );
      }
      const upcoming = await local.agent.get('/api/v1/events').query(range);
      expect(upcoming.status).toBe(200);
      expect(upcoming.body.events).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ publicId: event.publicId })]),
      );

      const joined = await local.agent
        .get('/api/v1/events/discover-calendar/agenda')
        .query({ ...range, joined: true, category: 'community' });
      expect(joined.status).toBe(200);
      expect(joined.body.events).toEqual(
        expect.arrayContaining([expect.objectContaining({ publicId: event.publicId })]),
      );
      const notJoined = await owner.agent
        .get('/api/v1/events/discover-calendar/agenda')
        .query({ ...range, joined: true });
      expect(notJoined.status).toBe(200);
      expect(notJoined.body.events).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ publicId: event.publicId })]),
      );
      const wrongCategory = await local.agent
        .get('/api/v1/events/discover-calendar/agenda')
        .query({ ...range, category: 'not-this-category' });
      expect(wrongCategory.status).toBe(200);
      expect(wrongCategory.body.events).toEqual([]);

      for (const viewer of [owner, admin, local]) {
        const detail = await viewer.agent.get(`/api/v1/events/${event.slug}`);
        expect(detail.status).toBe(200);
        expect(detail.body.event.viewerCanEdit).toBe(false);
        expect(detail.body.event.viewerCanJoin).toBe(false);
      }
      expect((await foreign.agent.get(`/api/v1/events/${event.slug}`)).status).toBe(404);
      for (const [actor, path] of [
        [owner, `/api/v1/events/${event.slug}`],
        [admin, `/api/v1/events/${event.slug}`],
        [admin, `/api/v1/admin/events/${event.publicId}`],
      ] as const) {
        const edit = await actor.agent.patch(path).set('Origin', ORIGIN).send({ title: 'Changed' });
        expect(edit.status).toBe(409);
        expect(edit.body.code).toBe('EVENT_ENDED_READ_ONLY');
      }
    },
  );

  it('uses the real end time rather than the start or end of the calendar day for upcoming events', async () => {
    const owner = await signedInAt('timeown');
    const admin = await signedInAt('timeadm');
    await makeSuperAdmin(admin.userId);
    const ended = await createPublishedEvent(owner, admin);
    const ongoing = await createPublishedEvent(owner, admin);
    const now = Date.now();
    const start = new Date(now - 2 * 60 * 60 * 1000).toISOString();
    const end = new Date(now - 60 * 1000).toISOString();
    const futureEnd = new Date(now + 60 * 60 * 1000).toISOString();
    await created.db.sql`
      update events set starts_at = ${start}, registration_deadline = ${start},
        ends_at = case when public_id = ${ended.publicId} then ${end}::timestamptz
          else ${futureEnd}::timestamptz end
      where public_id in (${ended.publicId}, ${ongoing.publicId})
    `;
    const response = await owner.agent.get('/api/v1/events').query({
      from: start,
      to: futureEnd,
    });
    expect(response.status).toBe(200);
    const ids = response.body.events.map((item: { publicId: string }) => item.publicId);
    expect(ids).toContain(ongoing.publicId);
    expect(ids).not.toContain(ended.publicId);
    const editable = await owner.agent
      .patch(`/api/v1/events/${ongoing.slug}`)
      .set('Origin', ORIGIN)
      .send({ title: 'Still running' });
    expect(editable.status).toBe(200);
    expect(editable.body.event.viewerCanEdit).toBe(true);
  });

  it('separates active and upcoming events before limiting, preserving region and publication rules', async () => {
    const owner = await signedInAt('railown');
    const admin = await signedInAt('railadm');
    await makeSuperAdmin(admin.userId);
    const foreign = await signedInAt('railfor', izmirProvinceId, konakDistrictId);
    const category = `rail-${RUN_ID}`;
    await created.db.sql`
      insert into event_categories (slug, name_key) values (${category}, ${category})
    `;
    async function createRailEvent(actor = owner) {
      const item = await createPublishedEvent(actor, admin);
      await created.db.sql`
        update events set category_id = (select id from event_categories where slug = ${category})
        where public_id = ${item.publicId}
      `;
      return item;
    }
    const [otherDistrict] = await created.db.sql<{ id: string }[]>`
      select id from districts where province_id = ${antalyaProvinceId} and id <> ${muratpasaDistrictId} limit 1
    `;
    expect(otherDistrict).toBeTruthy();
    const ongoing = [];
    const activeStart = new Date(Date.now() - 3_600_000).toISOString();
    const activeEnd = new Date(Date.now() + 7_200_000).toISOString();
    for (let index = 0; index < 6; index += 1) {
      const item = await createRailEvent();
      await created.db.sql`
        update events set starts_at = ${activeStart}, ends_at = ${activeEnd},
          registration_deadline = ${index === 5 ? activeEnd : activeStart},
          event_type = ${index === 5 ? 'instant' : 'scheduled'}
        where public_id = ${item.publicId}
      `;
      ongoing.push(item);
    }
    const province = await createRailEvent();
    const otherLocal = await createRailEvent();
    const outOfProvince = await createRailEvent(foreign);
    for (const item of [province, otherLocal, outOfProvince]) {
      await created.db.sql`
        update events set starts_at = now(), ends_at = now() + interval '2 hours', registration_deadline = now()
        where public_id = ${item.publicId}
      `;
    }
    await created.db.sql`
      update events set district_id = case when public_id = ${province.publicId} then null::uuid else ${otherDistrict!.id}::uuid end,
        scope = (case when public_id = ${province.publicId} then 'province' else 'district' end)::event_scope
      where public_id in (${province.publicId}, ${otherLocal.publicId})
    `;
    const hidden = [];
    for (const status of ['draft', 'cancelled', 'completed', 'published']) {
      const item = await createRailEvent();
      await created.db.sql`
        update events set starts_at = now() - interval '2 hours',
          ends_at = case when ${status} = 'published' then now() else now() + interval '1 hour' end,
          registration_deadline = now() - interval '2 hours', status = ${status}
        where public_id = ${item.publicId}
      `;
      hidden.push(item.publicId);
    }
    const future = await createRailEvent();
    const first = await owner.agent
      .get('/api/v1/events')
      .query({ category, timing: 'active', limit: 5 });
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toContain('no-store');
    expect(first.body.events).toHaveLength(5);
    expect(first.body.nextCursor).toBeTruthy();
    const second = await owner.agent
      .get('/api/v1/events')
      .query({ category, timing: 'active', limit: 5, cursor: first.body.nextCursor });
    expect(second.status).toBe(200);
    expect(second.body.events).toHaveLength(2);
    expect(second.body.nextCursor).toBeNull();
    const results = [...first.body.events, ...second.body.events];
    const identifiers = results.map((item: { publicId: string }) => item.publicId);
    expect(new Set(identifiers).size).toBe(7);
    expect(identifiers).toEqual(
      expect.arrayContaining([...ongoing.map((item) => item.publicId), province.publicId]),
    );
    for (const publicId of [
      ...hidden,
      otherLocal.publicId,
      outOfProvince.publicId,
      future.publicId,
    ]) {
      expect(identifiers).not.toContain(publicId);
    }
    expect(results).toEqual(
      expect.arrayContaining([expect.objectContaining({ eventType: 'instant' })]),
    );
    const upcoming = await owner.agent
      .get('/api/v1/events')
      .query({ category, timing: 'upcoming', limit: 100 });
    expect(upcoming.status).toBe(200);
    expect(upcoming.body.events).toEqual(
      expect.arrayContaining([expect.objectContaining({ publicId: future.publicId })]),
    );
    for (const item of ongoing) {
      expect(upcoming.body.events).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ publicId: item.publicId })]),
      );
    }
    const invalid = await owner.agent.get('/api/v1/events').query({ timing: 'invalid' });
    expect(invalid.status).toBe(400);
  });
});
