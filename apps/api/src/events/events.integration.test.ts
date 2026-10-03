import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `p10${randomUUID().slice(0, 8)}`;
const FUTURE_START = '2099-05-01T10:00:00.000Z';
const FUTURE_END = '2099-05-01T12:00:00.000Z';
const FUTURE_DEADLINE = '2099-05-01T09:00:00.000Z';
const PAST_START = '2000-05-01T10:00:00.000Z';
const PAST_END = '2000-05-01T12:00:00.000Z';
const PAST_DEADLINE = '2000-05-01T09:00:00.000Z';

type Agent = ReturnType<typeof request.agent>;

interface SignedInUser {
  agent: Agent;
  userId: string;
  username: string;
}

interface EventSummary {
  publicId: string;
  slug: string;
  status: string;
  confirmedCount: number;
  waitlistCount: number;
  viewerCanJoin: boolean;
}

interface GroupSummary {
  publicId: string;
  slug: string;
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
  return {
    title: `Event ${RUN_ID} ${eventCounter}`,
    description: `Event ${RUN_ID} ${eventCounter} description`,
    categorySlug: 'community',
    organizerType: 'user',
    scope: 'district',
    capacity: 10,
    startsAt: FUTURE_START,
    endsAt: FUTURE_END,
    registrationDeadline: FUTURE_DEADLINE,
    venueName: `Venue ${eventCounter}`,
    addressText: `Address ${eventCounter}`,
    publicParticipantList: true,
    ...overrides,
  };
}

function eventCursorBefore(startsAt: string) {
  return Buffer.from(
    JSON.stringify({
      v: 1,
      startsAt: new Date(new Date(startsAt).getTime() - 1).toISOString(),
      publicId: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
    }),
  ).toString('base64url');
}

describe('API events integration technical acceptance', () => {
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
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '2000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '2000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '2000',
    });
    created = await createApiApp(env);
    // Own the listener for the entire suite. Otherwise Supertest closes it
    // after one request while parallel register/login/location chains continue.
    await created.app.listen(0, '127.0.0.1');
    await seedTurkiyeLocations(created.db);
    await created.db.sql`
      insert into event_categories (slug, name_key, position)
      values
        ('community', 'events.categories.community', 10),
        ('sports', 'events.categories.sports', 20),
        ('culture', 'events.categories.culture', 30),
        ('education', 'events.categories.education', 40),
        ('children-and-family', 'events.categories.childrenAndFamily', 50),
        ('volunteering', 'events.categories.volunteering', 60)
      on conflict (slug) do update
      set name_key = excluded.name_key, position = excluded.position,
          active = true, updated_at = now()
    `;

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
    await created.app.close();
    await created.db.close();
  });

  let ipCounter = Number.parseInt(RUN_ID.slice(-6), 16);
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
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId, districtId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function signedInWithoutLocation(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function makePlatformRole(params: {
    userId: string;
    role: 'super_admin' | 'province_admin' | 'district_admin';
    provinceId?: string | null;
    districtId?: string | null;
  }) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${params.userId}, ${params.role}, ${params.provinceId ?? null}, ${params.districtId ?? null})
    `;
  }

  async function createEvent(user: SignedInUser, overrides: Partial<Record<string, unknown>> = {}) {
    const response = await user.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody(overrides));
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(response.headers['cache-control']).toContain('no-store');
    return response.body.event as EventSummary;
  }

  async function createPublishedEvent(
    owner: SignedInUser,
    admin: SignedInUser,
    overrides: Partial<Record<string, unknown>> = {},
  ) {
    const event = await createEvent(owner, overrides);
    const submit = await owner.agent
      .post(`/api/v1/events/${event.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submit.status).toBe(201);
    const approve = await admin.agent
      .post(`/api/v1/admin/events/${event.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approve.status).toBe(201);
    return approve.body.event as EventSummary;
  }

  async function createGroup(owner: SignedInUser, admin: SignedInUser): Promise<GroupSummary> {
    const group = await owner.agent
      .post('/api/v1/groups')
      .set('Origin', ORIGIN)
      .send({
        name: `Group ${RUN_ID} ${randomUUID().slice(0, 6)}`,
        description: 'Group description for event acceptance',
        categorySlug: 'local-life',
        scope: 'district',
      });
    expect(group.status).toBe(201);
    const submitted = await owner.agent
      .post(`/api/v1/groups/${group.body.group.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submitted.status).toBe(201);
    const approved = await admin.agent
      .post(`/api/v1/admin/groups/${submitted.body.group.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approved.status).toBe(201);
    return approved.body.group as GroupSummary;
  }

  async function counts(publicId: string) {
    const rows = await created.db.sql<
      {
        confirmed_count: number;
        waitlist_count: number;
        confirmed_real: number;
        waitlist_real: number;
      }[]
    >`
      select e.confirmed_count, e.waitlist_count,
        count(ep.id) filter (where ep.status in ('confirmed', 'checked_in'))::int as confirmed_real,
        count(ep.id) filter (where ep.status = 'waitlisted')::int as waitlist_real
      from events e
      left join event_participations ep on ep.event_id = e.id
      where e.public_id = ${publicId}
      group by e.id
    `;
    return rows[0]!;
  }

  async function activeParticipations(publicId: string) {
    return created.db.sql<
      { username: string; status: string; waitlist_position: number | null; ticket_count: number }[]
    >`
      select up.username, ep.status, ep.waitlist_position,
        count(et.id) filter (where et.revoked_at is null)::int as ticket_count
      from event_participations ep
      join events e on e.id = ep.event_id
      join user_profiles up on up.user_id = ep.user_id
      left join event_tickets et on et.participation_id = ep.id
      where e.public_id = ${publicId}
      group by up.username, ep.status, ep.waitlist_position, ep.joined_at, ep.public_id
      order by ep.joined_at asc, ep.public_id asc
    `;
  }

  async function moveEventIntoCheckInWindow(publicId: string) {
    await created.db.sql`
      update events
      set starts_at = current_timestamp + interval '30 minutes',
          ends_at = current_timestamp + interval '90 minutes',
          registration_deadline = current_timestamp + interval '20 minutes',
          updated_at = current_timestamp
      where public_id = ${publicId}
    `;
  }

  it('rejects expired pending applications with history while preserving expiry and scope guards', async () => {
    const owner = await signedInAt('expiredowner');
    const admin = await signedInAt('expiredadmin');
    await makePlatformRole({
      userId: admin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const outsider = await signedInAt('expiredoutside', antalyaProvinceId, kepezDistrictId);
    await makePlatformRole({
      userId: outsider.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: kepezDistrictId,
    });
    const event = await createEvent(owner);
    expect(
      (await owner.agent.post(`/api/v1/events/${event.slug}/submit`).set('Origin', ORIGIN)).status,
    ).toBe(201);
    await created.db
      .sql`update events set starts_at = ${PAST_START}, ends_at = ${PAST_END}, registration_deadline = ${PAST_DEADLINE} where public_id = ${event.publicId}`;
    for (const action of ['approve', 'request-changes']) {
      const result = await admin.agent
        .post(`/api/v1/admin/events/${event.publicId}/${action}`)
        .set('Origin', ORIGIN)
        .send({ reason: 'Reviewed' });
      expect(result.status).toBe(409);
      expect(result.body.code).toBe('EVENT_ENDED_READ_ONLY');
    }
    const denied = await outsider.agent
      .post(`/api/v1/admin/events/${event.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Expired' });
    expect(denied.status).toBe(403);
    const rejected = await admin.agent
      .post(`/api/v1/admin/events/${event.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Application expired' });
    expect(rejected.status).toBe(201);
    expect(rejected.body.event.status).toBe('rejected');
    expect(rejected.headers['cache-control']).toContain('no-store');
    const history = await created.db.sql<
      { from_status: string; to_status: string; reason: string }[]
    >`
      select h.from_status, h.to_status, h.reason from event_status_history h join events e on e.id = h.event_id
      where e.public_id = ${event.publicId} and h.to_status = 'rejected'`;
    expect(history).toEqual([
      { from_status: 'pending_approval', to_status: 'rejected', reason: 'Application expired' },
    ]);
    const audit = await created.db.sql<
      { action: string }[]
    >`select action from admin_audit_events where target_public_id = ${event.publicId} and action = 'event.moderate'`;
    expect(audit).toHaveLength(1);
    const retry = await admin.agent
      .post(`/api/v1/admin/events/${event.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Again' });
    expect(retry.status).toBe(409);
    const edit = await owner.agent
      .patch(`/api/v1/events/${event.slug}`)
      .set('Origin', ORIGIN)
      .send({ title: 'Reopen expired event' });
    expect(edit.status).toBe(409);
  });

  it('01. verifies organizer creation, strict client payload rejection, state machine, admin scope and history', async () => {
    const owner = await signedInAt('owner');
    const superAdmin = await signedInAt('super');
    await makePlatformRole({ userId: superAdmin.userId, role: 'super_admin' });
    const antalyaProvinceAdmin = await signedInAt('pa');
    await makePlatformRole({
      userId: antalyaProvinceAdmin.userId,
      role: 'province_admin',
      provinceId: antalyaProvinceId,
    });
    const muratpasaAdmin = await signedInAt('da');
    await makePlatformRole({
      userId: muratpasaAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    const wrongProvinceAdmin = await signedInAt('wrongp', izmirProvinceId, konakDistrictId);
    await makePlatformRole({
      userId: wrongProvinceAdmin.userId,
      role: 'province_admin',
      provinceId: izmirProvinceId,
    });
    const wrongDistrictAdmin = await signedInAt('wrongd', antalyaProvinceId, kepezDistrictId);
    await makePlatformRole({
      userId: wrongDistrictAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: kepezDistrictId,
    });

    const draft = await createEvent(owner);
    expect(draft.status).toBe('draft');

    const rejectedPayload = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send({
        ...eventBody(),
        organizerUserId: owner.userId,
        organizerGroupId: randomUUID(),
        provinceId: antalyaProvinceId,
        districtId: muratpasaDistrictId,
        isFree: false,
        price: 100,
        currency: 'TRY',
      });
    expect(rejectedPayload.status).toBe(400);
    expect(rejectedPayload.body.code).toBe('VALIDATION_FAILED');

    const submitted = await owner.agent
      .post(`/api/v1/events/${draft.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submitted.status).toBe(201);
    expect(submitted.body.event.status).toBe('pending_approval');

    const wrongProvince = await wrongProvinceAdmin.agent
      .post(`/api/v1/admin/events/${draft.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(wrongProvince.status).toBe(403);
    expect(wrongProvince.body.code).toBe('ADMIN_FORBIDDEN');
    const wrongDistrict = await wrongDistrictAdmin.agent
      .post(`/api/v1/admin/events/${draft.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(wrongDistrict.status).toBe(403);
    expect(wrongDistrict.body.code).toBe('ADMIN_FORBIDDEN');
    const districtApprove = await muratpasaAdmin.agent
      .post(`/api/v1/admin/events/${draft.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(districtApprove.status).toBe(201);
    expect(districtApprove.body.event.status).toBe('published');

    const invalidTransition = await superAdmin.agent
      .post(`/api/v1/admin/events/${draft.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(invalidTransition.status).toBe(409);
    expect(invalidTransition.body.code).toBe('EVENT_INVALID_TRANSITION');

    const reviewEvent = await createEvent(owner);
    await owner.agent.post(`/api/v1/events/${reviewEvent.slug}/submit`).set('Origin', ORIGIN);
    const changes = await antalyaProvinceAdmin.agent
      .post(`/api/v1/admin/events/${reviewEvent.publicId}/request-changes`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Add venue details' });
    expect(changes.status).toBe(201);
    expect(changes.body.event.status).toBe('changes_requested');
    const updated = await owner.agent
      .patch(`/api/v1/events/${reviewEvent.slug}`)
      .set('Origin', ORIGIN)
      .send({ description: 'Updated event description with venue details' });
    expect(updated.status).toBe(200);
    const resubmit = await owner.agent
      .post(`/api/v1/events/${reviewEvent.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(resubmit.status).toBe(201);
    expect(resubmit.body.event.status).toBe('pending_approval');
    const reject = await superAdmin.agent
      .post(`/api/v1/admin/events/${reviewEvent.publicId}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Not suitable' });
    expect(reject.status).toBe(201);
    expect(reject.body.event.status).toBe('rejected');

    const history = await created.db.sql<{ to_status: string; reason: string | null }[]>`
      select h.to_status, h.reason
      from event_status_history h
      join events e on e.id = h.event_id
      where e.public_id = ${reviewEvent.publicId}
      order by h.created_at asc, h.id asc
    `;
    expect(history.map((row) => row.to_status)).toContain('changes_requested');
    expect(history.map((row) => row.reason)).toContain('Add venue details');
    expect(history.map((row) => row.reason)).toContain('Not suitable');

    const direct = await createEvent(antalyaProvinceAdmin, {
      organizerType: 'platform_admin',
      scope: 'province',
    });
    expect(direct.status).toBe('published');
  });

  it('02. verifies group organizer role matrix', async () => {
    const owner = await signedInAt('gowner');
    const superAdmin = await signedInAt('gsuper');
    await makePlatformRole({ userId: superAdmin.userId, role: 'super_admin' });
    const group = await createGroup(owner, superAdmin);

    const groupOwnerEvent = await createEvent(owner, {
      organizerType: 'group',
      groupSlug: group.slug,
    });
    expect(groupOwnerEvent.status).toBe('draft');

    const adminUser = await signedInAt('gadmin');
    const moderator = await signedInAt('gmod');
    const member = await signedInAt('gmem');
    for (const user of [adminUser, moderator, member]) {
      const join = await user.agent.post(`/api/v1/groups/${group.slug}/join`).set('Origin', ORIGIN);
      expect(join.status).toBe(201);
    }
    const makeAdmin = await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${adminUser.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'admin' });
    expect(makeAdmin.status).toBe(200);
    const makeModerator = await owner.agent
      .patch(`/api/v1/groups/${group.slug}/members/${moderator.username}/role`)
      .set('Origin', ORIGIN)
      .send({ role: 'moderator' });
    expect(makeModerator.status).toBe(200);

    expect(
      (
        await adminUser.agent
          .post('/api/v1/events')
          .set('Origin', ORIGIN)
          .send(eventBody({ organizerType: 'group', groupSlug: group.slug }))
      ).status,
    ).toBe(201);
    for (const user of [moderator, member]) {
      const denied = await user.agent
        .post('/api/v1/events')
        .set('Origin', ORIGIN)
        .send(eventBody({ organizerType: 'group', groupSlug: group.slug }));
      expect(denied.status).toBe(403);
      expect(denied.body.code).toBe('EVENT_ORGANIZER_FORBIDDEN');
    }
  });

  it('03. enforces ViewerScope for list/detail/query and LOCATION_REQUIRED', async () => {
    const owner = await signedInAt('vowner');
    const superAdmin = await signedInAt('vsuper');
    await makePlatformRole({ userId: superAdmin.userId, role: 'super_admin' });
    const muratpasaViewer = await signedInAt('vmur');
    const kepezViewer = await signedInAt('vkep', antalyaProvinceId, kepezDistrictId);
    const izmirViewer = await signedInAt('viz', izmirProvinceId, konakDistrictId);
    const noScope = await signedInWithoutLocation('vnoloc');

    const provinceEvent = await createPublishedEvent(owner, superAdmin, {
      categorySlug: 'volunteering',
      scope: 'province',
    });
    const districtEvent = await createPublishedEvent(owner, superAdmin, {
      categorySlug: 'volunteering',
      scope: 'district',
    });
    const draft = await createEvent(owner);

    const kepezList = await kepezViewer.agent.get(
      '/api/v1/events?limit=30&category=volunteering&provinceId=ignored',
    );
    expect(kepezList.status).toBe(200);
    expect(kepezList.body.events.map((event: EventSummary) => event.publicId)).toContain(
      provinceEvent.publicId,
    );
    expect(kepezList.body.events.map((event: EventSummary) => event.publicId)).not.toContain(
      districtEvent.publicId,
    );
    expect(kepezList.body.events.map((event: EventSummary) => event.publicId)).not.toContain(
      draft.publicId,
    );

    expect((await muratpasaViewer.agent.get(`/api/v1/events/${districtEvent.slug}`)).status).toBe(
      200,
    );
    expect((await kepezViewer.agent.get(`/api/v1/events/${districtEvent.slug}`)).status).toBe(404);
    expect((await izmirViewer.agent.get(`/api/v1/events/${provinceEvent.slug}`)).status).toBe(404);

    const noLocation = await noScope.agent.get('/api/v1/events');
    expect(noLocation.status).toBe(409);
    expect(noLocation.body.code).toBe('LOCATION_REQUIRED');
  });

  it('04. proves capacity, duplicate join, counters and parallel join concurrency', async () => {
    const owner = await signedInAt('cowner');
    const admin = await signedInAt('cadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const event = await createPublishedEvent(owner, admin, { capacity: 2 });
    const users: SignedInUser[] = [];
    for (let index = 0; index < 8; index += 1) {
      users.push(await signedInAt(`join${index}`));
    }

    const responses = await Promise.all(
      users.map((user) =>
        user.agent.post(`/api/v1/events/${event.slug}/join`).set('Origin', ORIGIN),
      ),
    );
    expect(responses.every((response) => response.status === 201)).toBe(true);
    const duplicate = await users[0]!.agent
      .post(`/api/v1/events/${event.slug}/join`)
      .set('Origin', ORIGIN);
    expect(duplicate.status).toBe(201);

    const dbCounts = await counts(event.publicId);
    expect(dbCounts.confirmed_count).toBe(2);
    expect(dbCounts.waitlist_count).toBe(6);
    expect(dbCounts.confirmed_real).toBe(2);
    expect(dbCounts.waitlist_real).toBe(6);

    const rows = await activeParticipations(event.publicId);
    expect(rows.filter((row) => row.status === 'confirmed')).toHaveLength(2);
    expect(rows.filter((row) => row.status === 'waitlisted')).toHaveLength(6);
    expect(
      rows.filter((row) => row.status === 'waitlisted').map((row) => row.waitlist_position),
    ).toEqual([1, 2, 3, 4, 5, 6]);
    expect(
      rows.filter((row) => row.status === 'confirmed').every((row) => row.ticket_count === 1),
    ).toBe(true);
    expect(
      rows.filter((row) => row.status === 'waitlisted').every((row) => row.ticket_count === 0),
    ).toBe(true);
  });

  it('05. promotes FIFO waitlist safely on cancellation and rejects self-cancel endpoint', async () => {
    // Guard lifecycle ownership before creating concurrent fixture chains. An
    // unbound server lets the first Supertest request close everyone's listener.
    const server = created.app.getHttpServer() as Server;
    expect(server.listening).toBe(true);
    const close = vi.spyOn(server, 'close');
    try {
      const owner = await signedInAt('powner');
      const admin = await signedInAt('padmin');
      await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
      const event = await createPublishedEvent(owner, admin, { capacity: 1 });
      const users = await Promise.all([
        signedInAt('pjoin1'),
        signedInAt('pjoin2'),
        signedInAt('pjoin3'),
      ]);
      for (const user of users) {
        const join = await user.agent
          .post(`/api/v1/events/${event.slug}/join`)
          .set('Origin', ORIGIN);
        expect(join.status).toBe(201);
      }
      const before = await activeParticipations(event.publicId);
      const confirmed = before.find((row) => row.status === 'confirmed')!;
      const firstWaitlisted = before.find(
        (row) => row.status === 'waitlisted' && row.waitlist_position === 1,
      )!;

      const selfCancel = await users[0]!.agent
        .delete(`/api/v1/events/${event.slug}/participation`)
        .set('Origin', ORIGIN);
      expect(selfCancel.status).toBe(404);

      const targetRows = await created.db.sql<{ public_id: string }[]>`
      select ep.public_id
      from event_participations ep
      join events e on e.id = ep.event_id
      join user_profiles up on up.user_id = ep.user_id
      where e.public_id = ${event.publicId} and up.username = ${confirmed.username}
      limit 1
    `;
      const cancelResponses = await Promise.all([
        owner.agent
          .post(`/api/v1/events/${event.slug}/participants/${targetRows[0]!.public_id}/cancel`)
          .set('Origin', ORIGIN),
        admin.agent
          .post(`/api/v1/events/${event.slug}/participants/${targetRows[0]!.public_id}/cancel`)
          .set('Origin', ORIGIN),
      ]);
      expect(cancelResponses.filter((response) => response.status === 201)).toHaveLength(1);
      expect(cancelResponses.filter((response) => response.status === 404)).toHaveLength(1);

      const after = await activeParticipations(event.publicId);
      const promoted = after.find((row) => row.username === firstWaitlisted.username)!;
      expect(promoted.status).toBe('confirmed');
      expect(promoted.ticket_count).toBe(1);
      const dbCounts = await counts(event.publicId);
      expect(dbCounts.confirmed_count).toBe(1);
      expect(dbCounts.waitlist_count).toBe(1);
      expect(close).not.toHaveBeenCalled();
    } finally {
      close.mockRestore();
    }
  });

  it('06. rejects join after deadline/start and inactive event statuses; cancellation revokes unused tickets', async () => {
    const owner = await signedInAt('closedowner');
    const admin = await signedInAt('closedadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const participant = await signedInAt('closedjoin');

    const deadlinePast = await createPublishedEvent(owner, admin, {
      startsAt: FUTURE_START,
      endsAt: FUTURE_END,
      registrationDeadline: PAST_DEADLINE,
    });
    expect(
      (
        await participant.agent
          .post(`/api/v1/events/${deadlinePast.slug}/join`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(409);

    const started = await createPublishedEvent(owner, admin);
    await created.db.sql`
      update events
      set starts_at = ${PAST_START}, ends_at = ${PAST_END},
          registration_deadline = ${PAST_DEADLINE}, updated_at = current_timestamp
      where public_id = ${started.publicId}
    `;
    expect(
      (await participant.agent.post(`/api/v1/events/${started.slug}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(409);

    const cancellable = await createPublishedEvent(owner, admin);
    const joined = await participant.agent
      .post(`/api/v1/events/${cancellable.slug}/join`)
      .set('Origin', ORIGIN);
    expect(joined.status).toBe(201);
    const unauthorizedCancel = await participant.agent
      .post(`/api/v1/admin/events/${cancellable.publicId}/cancel`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Not an administrator' });
    expect(unauthorizedCancel.status).toBe(403);
    expect(unauthorizedCancel.body.code).toBe('ADMIN_FORBIDDEN');
    const cancel = await admin.agent
      .post(`/api/v1/admin/events/${cancellable.publicId}/cancel`)
      .set('Origin', ORIGIN)
      .send({ reason: 'cancelled for test' });
    expect(cancel.status).toBe(201);
    expect(
      [404, 409].includes(
        (
          await participant.agent
            .post(`/api/v1/events/${cancellable.slug}/join`)
            .set('Origin', ORIGIN)
        ).status,
      ),
    ).toBe(true);
    const revoked = await created.db.sql<{ revoked: number }[]>`
      select count(*)::int as revoked
      from event_tickets et
      join events e on e.id = et.event_id
      where e.public_id = ${cancellable.publicId} and et.revoked_at is not null
    `;
    expect(revoked[0]!.revoked).toBe(1);

    for (const action of ['complete', 'cancel'] as const) {
      const next = await createPublishedEvent(owner, admin);
      const response = await admin.agent
        .post(`/api/v1/admin/events/${next.publicId}/${action}`)
        .set('Origin', ORIGIN)
        .send(action === 'cancel' ? { reason: 'cancelled for inactive status test' } : {});
      expect(response.status).toBe(201);
      expect(
        [404, 409].includes(
          (await participant.agent.post(`/api/v1/events/${next.slug}/join`).set('Origin', ORIGIN))
            .status,
        ),
      ).toBe(true);
    }
  });

  it('07. protects participant lists and excludes private profile fields', async () => {
    const owner = await signedInAt('listowner');
    const admin = await signedInAt('listadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const user = await signedInAt('listuser');
    const publicEvent = await createPublishedEvent(owner, admin, { publicParticipantList: true });
    expect(
      (await user.agent.post(`/api/v1/events/${publicEvent.slug}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(201);
    const participants = await owner.agent.get(
      `/api/v1/events/${publicEvent.slug}/participants?limit=10`,
    );
    expect(participants.status).toBe(200);
    expect(participants.headers['cache-control']).toContain('no-store');
    expect(participants.body.participants[0]).toHaveProperty('username');
    expect(JSON.stringify(participants.body)).not.toMatch(
      /email|birthDate|normalizedEmail|lastLoginAt/,
    );

    const privateEvent = await createPublishedEvent(owner, admin, { publicParticipantList: false });
    expect(
      (await user.agent.post(`/api/v1/events/${privateEvent.slug}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(201);
    const denied = await user.agent.get(
      `/api/v1/events/${privateEvent.slug}/participants?limit=10`,
    );
    expect(denied.status).toBe(404);
  });

  it('08. protects tickets and QR payloads', async () => {
    const owner = await signedInAt('ticketowner');
    const admin = await signedInAt('ticketadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const confirmedUser = await signedInAt('ticketyes');
    const waitlistedUser = await signedInAt('ticketwait');
    const stranger = await signedInAt('ticketstranger');
    const event = await createPublishedEvent(owner, admin, { capacity: 1 });
    expect(
      (await confirmedUser.agent.post(`/api/v1/events/${event.slug}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(201);
    expect(
      (await waitlistedUser.agent.post(`/api/v1/events/${event.slug}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(201);

    const tickets = await confirmedUser.agent.get('/api/v1/tickets?limit=10');
    expect(tickets.status).toBe(200);
    expect(tickets.headers['cache-control']).toContain('no-store');
    const ticket = tickets.body.tickets.find(
      (item: { eventSlug: string }) => item.eventSlug === event.slug,
    );
    expect(ticket).toBeTruthy();
    const waitlistTickets = await waitlistedUser.agent.get('/api/v1/tickets?limit=10');
    expect(
      waitlistTickets.body.tickets.some(
        (item: { eventSlug: string }) => item.eventSlug === event.slug,
      ),
    ).toBe(false);

    expect((await stranger.agent.get(`/api/v1/tickets/${ticket.publicId}`)).status).toBe(404);
    expect((await stranger.agent.get(`/api/v1/tickets/${ticket.publicId}/qr`)).status).toBe(404);
    const detail = await confirmedUser.agent.get(`/api/v1/tickets/${ticket.publicId}`);
    expect(detail.status).toBe(200);
    expect(detail.headers['cache-control']).toContain('no-store');
    const qr = await confirmedUser.agent.get(`/api/v1/tickets/${ticket.publicId}/qr`);
    expect(qr.status).toBe(200);
    expect(qr.headers['cache-control']).toContain('no-store');
    expect(qr.body.qr.qrPayload).toMatch(/^sosyospark-ticket:/);
    expect(qr.body.qr.qrPayload).not.toContain(confirmedUser.userId);
    expect(qr.body.qr.qrPayload).not.toContain(event.publicId);
    expect(qr.body.qr.qrPayload).not.toContain(confirmedUser.username);

    const dbRows = await created.db.sql<{ token_hash: string }[]>`
      select et.token_hash
      from event_tickets et
      join events e on e.id = et.event_id
      where e.public_id = ${event.publicId}
    `;
    expect(dbRows).toHaveLength(1);
    expect(dbRows[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(dbRows[0]!.token_hash).not.toBe(qr.body.qr.qrPayload);
  });

  it('09. rejects expired/revoked/mismatched tickets and proves single-use parallel check-in', async () => {
    const organizer = await signedInAt('checkowner');
    const admin = await signedInAt('checkadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const attendee = await signedInAt('checkatt');
    const event = await createPublishedEvent(organizer, admin);
    await moveEventIntoCheckInWindow(event.publicId);
    expect(
      (await attendee.agent.post(`/api/v1/events/${event.slug}/join`).set('Origin', ORIGIN)).status,
    ).toBe(201);
    const ticket = (await attendee.agent.get('/api/v1/tickets?limit=10')).body.tickets.find(
      (item: { eventSlug: string }) => item.eventSlug === event.slug,
    );
    const qr = await attendee.agent.get(`/api/v1/tickets/${ticket.publicId}/qr`);
    expect(qr.status).toBe(200);

    const session = await organizer.agent
      .post(`/api/v1/events/${event.slug}/check-in-sessions`)
      .set('Origin', ORIGIN);
    expect(session.status).toBe(201);
    const scan = () =>
      organizer.agent
        .post(`/api/v1/events/${event.slug}/check-in`)
        .set('Origin', ORIGIN)
        .send({ token: qr.body.qr.qrPayload });
    const parallel = await Promise.all(Array.from({ length: 8 }, scan));
    expect(parallel.filter((response) => response.status === 201)).toHaveLength(1);
    expect(parallel.filter((response) => response.status === 409)).toHaveLength(7);
    for (const response of parallel.filter((response) => response.status === 409)) {
      expect(response.body.code).toBe('EVENT_TICKET_USED');
    }
    const checked = await created.db.sql<{ status: string; check_ins: number }[]>`
      select ep.status, count(eci.id)::int as check_ins
      from event_participations ep
      join events e on e.id = ep.event_id
      left join event_check_ins eci on eci.participation_id = ep.id
      where e.public_id = ${event.publicId}
      group by ep.id
    `;
    expect(checked[0]!.status).toBe('checked_in');
    expect(checked[0]!.check_ins).toBe(1);

    const persistedCheckIn = () => created.db.sql`
      select et.used_at, ep.checked_in_at, ep.updated_at, eci.*
      from event_tickets et
      join event_participations ep on ep.id = et.participation_id
      join event_check_ins eci on eci.participation_id = ep.id
      where et.public_id = ${ticket.publicId}
    `;
    const beforeReplay = await persistedCheckIn();
    expect(beforeReplay).toHaveLength(1);
    expect(beforeReplay[0]!.used_at).not.toBeNull();
    expect(beforeReplay[0]!.attendance_level).toBe('verified');
    expect(beforeReplay[0]!.verification_source).toBe('ticket_scan');
    // These requests start after commit, not merely alongside the winner.
    // A stale joined attendance snapshot must not decide whether replay succeeds.
    const replays = await Promise.all(Array.from({ length: 8 }, scan));
    for (const response of replays) {
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('EVENT_TICKET_USED');
    }
    expect(await persistedCheckIn()).toEqual(beforeReplay);

    const otherEvent = await createPublishedEvent(organizer, admin);
    await moveEventIntoCheckInWindow(otherEvent.publicId);
    const otherSession = await organizer.agent
      .post(`/api/v1/events/${otherEvent.slug}/check-in-sessions`)
      .set('Origin', ORIGIN);
    expect(otherSession.status).toBe(201);
    expect(
      (
        await organizer.agent
          .post(`/api/v1/events/${otherEvent.slug}/check-in`)
          .set('Origin', ORIGIN)
          .send({ token: qr.body.qr.qrPayload })
      ).status,
    ).toBe(409);

    const expiredEvent = await createPublishedEvent(organizer, admin);
    expect(
      (await attendee.agent.post(`/api/v1/events/${expiredEvent.slug}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(201);
    const expiredTicket = (await attendee.agent.get('/api/v1/tickets?limit=30')).body.tickets.find(
      (item: { eventSlug: string }) => item.eventSlug === expiredEvent.slug,
    );
    await created.db.sql`
      update event_tickets et
      set expires_at = '2000-01-01T00:00:00.000Z'
      from events e
      where e.id = et.event_id and e.public_id = ${expiredEvent.publicId}
    `;
    expect(
      (
        await attendee.agent
          .get(`/api/v1/tickets/${expiredTicket.publicId}/qr`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(404);

    const revokedEvent = await createPublishedEvent(organizer, admin);
    expect(
      (await attendee.agent.post(`/api/v1/events/${revokedEvent.slug}/join`).set('Origin', ORIGIN))
        .status,
    ).toBe(201);
    const revokedTicket = (await attendee.agent.get('/api/v1/tickets?limit=30')).body.tickets.find(
      (item: { eventSlug: string }) => item.eventSlug === revokedEvent.slug,
    );
    expect(
      (
        await admin.agent
          .post(`/api/v1/admin/events/${revokedEvent.publicId}/cancel`)
          .set('Origin', ORIGIN)
          .send({ reason: 'cancelled for revoked ticket test' })
      ).status,
    ).toBe(201);
    expect((await attendee.agent.get(`/api/v1/tickets/${revokedTicket.publicId}/qr`)).status).toBe(
      404,
    );
  });

  it('10. enforces check-in authority for group roles and admin scope', async () => {
    const owner = await signedInAt('cio');
    const superAdmin = await signedInAt('cisa');
    await makePlatformRole({ userId: superAdmin.userId, role: 'super_admin' });
    const group = await createGroup(owner, superAdmin);
    const moderator = await signedInAt('cimod');
    const member = await signedInAt('cimem');
    for (const user of [moderator, member]) {
      expect(
        (await user.agent.post(`/api/v1/groups/${group.slug}/join`).set('Origin', ORIGIN)).status,
      ).toBe(201);
    }
    expect(
      (
        await owner.agent
          .patch(`/api/v1/groups/${group.slug}/members/${moderator.username}/role`)
          .set('Origin', ORIGIN)
          .send({ role: 'moderator' })
      ).status,
    ).toBe(200);
    const event = await createPublishedEvent(owner, superAdmin, {
      organizerType: 'group',
      groupSlug: group.slug,
    });
    await moveEventIntoCheckInWindow(event.publicId);
    expect(
      (
        await owner.agent
          .post(`/api/v1/events/${event.slug}/check-in-sessions`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(201);
    expect(
      (
        await moderator.agent
          .post(`/api/v1/events/${event.slug}/check-in-sessions`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(404);
    expect(
      (
        await member.agent
          .post(`/api/v1/events/${event.slug}/check-in-sessions`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(404);

    const districtAdmin = await signedInAt('cida');
    await makePlatformRole({
      userId: districtAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: muratpasaDistrictId,
    });
    expect(
      (
        await districtAdmin.agent
          .post(`/api/v1/events/${event.slug}/check-in-sessions`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(201);
    const wrongAdmin = await signedInAt('ciwrong', antalyaProvinceId, kepezDistrictId);
    await makePlatformRole({
      userId: wrongAdmin.userId,
      role: 'district_admin',
      provinceId: antalyaProvinceId,
      districtId: kepezDistrictId,
    });
    expect(
      (
        await wrongAdmin.agent
          .post(`/api/v1/events/${event.slug}/check-in-sessions`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(404);

    const early = await createPublishedEvent(owner, superAdmin, {
      startsAt: FUTURE_START,
      endsAt: FUTURE_END,
      registrationDeadline: FUTURE_DEADLINE,
    });
    expect(
      (
        await owner.agent
          .post(`/api/v1/events/${early.slug}/check-in-sessions`)
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(409);
    expect(
      (
        await owner.agent
          .post(`/api/v1/events/${event.slug}/check-in`)
          .set('Origin', ORIGIN)
          .send({ token: 'not-a-real-token', userId: member.userId, participationId: randomUUID() })
      ).status,
    ).toBe(400);
  });

  it('11. verifies cursor pagination, stable tie-breakers, invalid cursors and no-store', async () => {
    const admin = await signedInAt('pageadmin');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const owner = await signedInAt('pageowner');
    const pageStartsAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    const pageEndsAt = new Date(
      new Date(pageStartsAt).getTime() + 2 * 60 * 60 * 1000,
    ).toISOString();
    const pageDeadline = new Date(new Date(pageStartsAt).getTime() - 60 * 60 * 1000).toISOString();
    const firstCursor = eventCursorBefore(pageStartsAt);
    const events: EventSummary[] = [];
    for (let index = 0; index < 5; index += 1) {
      events.push(
        await createEvent(admin, {
          organizerType: 'platform_admin',
          categorySlug: 'volunteering',
          scope: 'district',
          startsAt: pageStartsAt,
          endsAt: pageEndsAt,
          registrationDeadline: pageDeadline,
        }),
      );
    }
    expect(events.every((event) => event.status === 'published')).toBe(true);
    const page1 = await owner.agent.get(
      `/api/v1/events?limit=2&category=volunteering&cursor=${firstCursor}`,
    );
    expect(page1.status).toBe(200);
    expect(page1.headers['cache-control']).toContain('no-store');
    const page2 = await owner.agent.get(
      `/api/v1/events?limit=2&category=volunteering&cursor=${page1.body.nextCursor}`,
    );
    expect(page2.status).toBe(200);
    const combined = [...page1.body.events, ...page2.body.events].map(
      (event: EventSummary) => event.publicId,
    );
    expect(new Set(combined).size).toBe(combined.length);
    const runIds = combined.filter((publicId) =>
      events.some((event) => event.publicId === publicId),
    );
    expect(runIds.length).toBeGreaterThanOrEqual(2);
    expect((await owner.agent.get('/api/v1/events?cursor=not-valid')).status).toBe(400);

    const event = await createPublishedEvent(owner, admin, { capacity: 10 });
    const joiners = [
      await signedInAt('pagej1'),
      await signedInAt('pagej2'),
      await signedInAt('pagej3'),
    ];
    for (const joiner of joiners) {
      expect(
        (await joiner.agent.post(`/api/v1/events/${event.slug}/join`).set('Origin', ORIGIN)).status,
      ).toBe(201);
    }
    const participants1 = await owner.agent.get(
      `/api/v1/events/${event.slug}/participants?limit=2`,
    );
    expect(participants1.status).toBe(200);
    const participants2 = await owner.agent.get(
      `/api/v1/events/${event.slug}/participants?limit=2&cursor=${participants1.body.nextCursor}`,
    );
    expect(participants2.status).toBe(200);
    const participantIds = [
      ...participants1.body.participants,
      ...participants2.body.participants,
    ].map((item: { publicId: string }) => item.publicId);
    expect(new Set(participantIds).size).toBe(participantIds.length);
  });

  it('forbids unrelated members from managing another user event', async () => {
    const admin = await signedInAt('mgmtadm');
    await makePlatformRole({ userId: admin.userId, role: 'super_admin' });
    const owner = await signedInAt('mgmtown');
    const member = await signedInAt('mgmtmem');
    const event = await createPublishedEvent(owner, admin);
    const ownerView = await owner.agent.get(`/api/v1/events/${event.slug}`);
    expect(ownerView.status).toBe(200);
    expect(ownerView.body.event.viewerCanManageParticipants).toBe(true);
    const memberView = await member.agent.get(`/api/v1/events/${event.slug}`);
    expect(memberView.status).toBe(200);
    expect(memberView.body.event.viewerCanManageParticipants).toBe(false);
    expect(memberView.body.event.viewerCanEdit).toBe(false);
    expect(
      (
        await member.agent
          .patch(`/api/v1/events/${event.slug}`)
          .set('Origin', ORIGIN)
          .send({ title: 'Unauthorized edit' })
      ).status,
    ).toBe(404);
    expect(
      (await member.agent.get(`/api/v1/events/${event.slug}/participants/waitlist`)).status,
    ).toBe(404);
  });
});
