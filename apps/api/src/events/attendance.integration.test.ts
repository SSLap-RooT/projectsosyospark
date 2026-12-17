import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `att${randomUUID().slice(0, 8)}`;
const FUTURE_START = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const FUTURE_END = new Date(new Date(FUTURE_START).getTime() + 2 * 60 * 60 * 1000).toISOString();
const FUTURE_DEADLINE = FUTURE_START;

type Agent = ReturnType<typeof request.agent>;

interface SignedInUser {
  agent: Agent;
  userId: string;
  username: string;
}

interface EventSummary {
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
    title: `Attendance ${RUN_ID} ${eventCounter}`,
    description: `Attendance ${RUN_ID} ${eventCounter} description`,
    categorySlug: 'community',
    organizerType: 'user',
    scope: 'district',
    capacity: 4,
    startsAt: FUTURE_START,
    endsAt: FUTURE_END,
    registrationDeadline: FUTURE_DEADLINE,
    hostingMode: 'direct_venue',
    venueName: `Venue ${eventCounter}`,
    addressText: `Address ${eventCounter}`,
    publicParticipantList: true,
    ...overrides,
  };
}

describe('API natural attendance', () => {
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
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  async function signedInAt(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = nextUser(prefix);
    const register = await registerMember(created, agent, body);
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function makeSuperAdmin(userId: string) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role)
      values (${userId}, 'super_admin')
    `;
  }

  async function createPublishedEvent(
    owner: SignedInUser,
    admin: SignedInUser,
    extra: Record<string, unknown> = {},
  ) {
    const createdEvent = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send(eventBody(extra));
    expect(createdEvent.status).toBe(201);
    const event = createdEvent.body.event as EventSummary;
    const submit = await owner.agent
      .post(`/api/v1/events/${event.slug}/submit`)
      .set('Origin', ORIGIN);
    expect(submit.status).toBe(201);
    const approve = await admin.agent
      .post(`/api/v1/admin/events/${event.publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approve.status).toBe(201);
    return event;
  }

  async function join(user: SignedInUser, slug: string) {
    const response = await user.agent.post(`/api/v1/events/${slug}/join`).set('Origin', ORIGIN);
    expect(response.status).toBe(201);
    return response.body.event;
  }

  async function setWindow(
    publicId: string,
    startsOffsetMinutes: number,
    endsOffsetMinutes: number,
  ) {
    await created.db.sql`
      update events
      set starts_at = current_timestamp + (${startsOffsetMinutes}::int * interval '1 minute'),
          ends_at = current_timestamp + (${endsOffsetMinutes}::int * interval '1 minute'),
          registration_deadline = current_timestamp + (${Math.min(startsOffsetMinutes, -1)}::int * interval '1 minute'),
          updated_at = current_timestamp
      where public_id = ${publicId}
    `;
  }

  async function attendanceRows(publicId: string) {
    return created.db.sql<{ attendance_level: string; verification_source: string }[]>`
      select eci.attendance_level, eci.verification_source
      from event_check_ins eci
      join events e on e.id = eci.event_id
      where e.public_id = ${publicId}
    `;
  }

  it('registered member can mark present inside the attendance window without unlocking event posting', async () => {
    const owner = await signedInAt('own');
    const admin = await signedInAt('adm');
    await makeSuperAdmin(admin.userId);
    const member = await signedInAt('mem');
    const event = await createPublishedEvent(owner, admin);
    await join(member, event.slug);
    await setWindow(event.publicId, -10, 50);

    const first = await member.agent
      .post(`/api/v1/events/${event.slug}/present`)
      .set('Origin', ORIGIN);
    expect(first.status).toBe(201);
    expect(first.body.attendance.level).toBe('self_present');

    const second = await member.agent
      .post(`/api/v1/events/${event.slug}/present`)
      .set('Origin', ORIGIN);
    expect(second.status).toBe(201);
    expect(second.body.attendance.level).toBe('self_present');
    expect(await attendanceRows(event.publicId)).toHaveLength(1);

    const eligibility = await member.agent.get('/api/v1/posts/eligibility');
    expect(eligibility.status).toBe(200);
    expect(eligibility.body.canPost).toBe(false);
    expect(eligibility.body.events).toEqual([]);

    const post = await member.agent
      .post('/api/v1/posts')
      .set('Origin', ORIGIN)
      .send({ scope: 'district', eventPublicId: event.publicId, body: 'Not verified yet' });
    expect(post.status).toBe(403);
    expect(post.body.code).toBe('POSTING_EVENT_ATTENDANCE_REQUIRED');
  });

  it('forbids present before the window, after close, without registration, and when cancelled', async () => {
    const owner = await signedInAt('own2');
    const admin = await signedInAt('adm2');
    await makeSuperAdmin(admin.userId);
    const member = await signedInAt('mem2');
    const stranger = await signedInAt('str');
    const event = await createPublishedEvent(owner, admin);
    await join(member, event.slug);

    const tooEarly = await member.agent
      .post(`/api/v1/events/${event.slug}/present`)
      .set('Origin', ORIGIN);
    expect(tooEarly.status).toBe(403);
    expect(tooEarly.body.code).toBe('EVENT_ATTENDANCE_WINDOW_CLOSED');

    const unregistered = await stranger.agent
      .post(`/api/v1/events/${event.slug}/present`)
      .set('Origin', ORIGIN);
    expect(unregistered.status).toBe(403);
    expect(unregistered.body.code).toBe('EVENT_ATTENDANCE_NOT_REGISTERED');

    await setWindow(event.publicId, -200, -90);
    const closed = await member.agent
      .post(`/api/v1/events/${event.slug}/present`)
      .set('Origin', ORIGIN);
    expect(closed.status).toBe(403);
    expect(closed.body.code).toBe('EVENT_ATTENDANCE_WINDOW_CLOSED');

    const cancelledEvent = await createPublishedEvent(owner, admin);
    await join(member, cancelledEvent.slug);
    await created.db.sql`
      update events set status = 'cancelled', cancelled_at = current_timestamp
      where public_id = ${cancelledEvent.publicId}
    `;
    await setWindow(cancelledEvent.publicId, -10, 50);
    const cancelled = await member.agent
      .post(`/api/v1/events/${cancelledEvent.slug}/present`)
      .set('Origin', ORIGIN);
    expect(cancelled.status).toBe(404);
  });

  it.each(['gps', 'gps_qr'])(
    'checks dwell, consent and second proof for %s',
    async (mode) => {
      vi.stubEnv('MOBILE_API_ENABLED', 'true');
      try {
        const owner = await signedInAt('gpso'),
          admin = await signedInAt('gpsa'),
          member = await signedInAt('gpsm');
        await makeSuperAdmin(admin.userId);
        const config = { latitude: 36.884, longitude: 30.72, radius: 50, mode };
        const e = await createPublishedEvent(owner, admin, {
          gpsAttendance: config,
          attendanceMode: 'event_code',
        });
        const base = '/api/v1/events/' + e.slug;
        const send = (body: object) =>
          member.agent
            .post(base + '/gps-attendance')
            .set('Origin', ORIGIN)
            .set('X-SosyoSpark-Native', '1')
            .send(body);
        const start = { action: 'start', consent: true, config };
        await send({ ...start, consent: false }).expect(400);
        const registered = await join(member, e.slug);
        expect(registered.gpsAttendance).toMatchObject(config);
        await send(start).expect(409);
        await setWindow(e.publicId, -10, 50);
        const verify = (code: string) =>
          member.agent
            .post(base + '/verify-code')
            .set('Origin', ORIGIN)
            .send({ code });
        let qr = '',
          manual = '';
        if (mode === 'gps_qr') {
          const opened = await owner.agent
            .post(base + '/attendance-code')
            .set('Origin', ORIGIN)
            .expect(201);
          qr = opened.body.qrPayload;
          manual = opened.body.code;
          await verify(qr).expect(403);
          const id = registered.viewerParticipation.publicId;
          await owner.agent
            .post(base + '/participants/' + id + '/confirm-attendance')
            .set('Origin', ORIGIN)
            .expect(403);
        }
        const progress = await send(start).expect(201);
        const revision = progress.body.revision;
        const time = Date.now();
        const spy = vi.spyOn(Date, 'now');
        try {
          for (let step = 0; step <= 6; step++) {
            const at = time + step * 100000;
            spy.mockReturnValue(at);
            const update = await send({
              action: 'sample',
              revision,
              at,
              latitude: config.latitude,
              longitude: config.longitude,
              accuracy: 12,
              mocked: false,
              speed: 0,
            }).expect(201);
            expect(update.body.seconds).toBe(step * 100);
            expect(update.body.state).toBe(
              step < 6 ? 'waiting' : mode === 'gps' ? 'verified' : 'qr',
            );
            expect(update.body).not.toHaveProperty('latitude');
          }
          if (mode === 'gps_qr') {
            expect(await attendanceRows(e.publicId)).toHaveLength(0);
            await verify(manual).expect(403);
            await verify(qr).expect(201);
          }
        } finally {
          spy.mockRestore();
        }
        const rows = await attendanceRows(e.publicId);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          attendance_level: 'verified',
          verification_source: mode === 'gps' ? 'gps' : 'event_qr',
        });
      } finally {
        vi.unstubAllEnvs();
      }
    },
    60000,
  );

  it('upgrades self-present to verified with a shared code and stays idempotent', async () => {
    const owner = await signedInAt('own3');
    const admin = await signedInAt('adm3');
    await makeSuperAdmin(admin.userId);
    const member = await signedInAt('mem3');
    const event = await createPublishedEvent(owner, admin);
    await join(member, event.slug);
    await setWindow(event.publicId, -10, 50);
    await member.agent.post(`/api/v1/events/${event.slug}/present`).set('Origin', ORIGIN);

    const opened = await owner.agent
      .post(`/api/v1/events/${event.slug}/attendance-code`)
      .set('Origin', ORIGIN);
    expect(opened.status).toBe(201);
    expect(opened.body.code).toMatch(/^[A-Z2-9]{6}$/);

    const verified = await member.agent
      .post(`/api/v1/events/${event.slug}/verify-code`)
      .set('Origin', ORIGIN)
      .send({ code: opened.body.code });
    expect(verified.status).toBe(201);
    expect(verified.body.attendance.level).toBe('verified');

    const again = await member.agent
      .post(`/api/v1/events/${event.slug}/verify-code`)
      .set('Origin', ORIGIN)
      .send({ code: opened.body.qrPayload });
    expect(again.status).toBe(201);
    expect(again.body.attendance.level).toBe('verified');
    const rows = await attendanceRows(event.publicId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.attendance_level).toBe('verified');
    expect(['event_code', 'event_qr']).toContain(rows[0]?.verification_source);

    const eligibility = await member.agent.get('/api/v1/posts/eligibility');
    expect(eligibility.status).toBe(200);
    expect(eligibility.body.canPost).toBe(true);
    expect(eligibility.body.events).toEqual(
      expect.arrayContaining([expect.objectContaining({ publicId: event.publicId })]),
    );
  });

  it('lets the organizer confirm own participants and forbids another organizer', async () => {
    const owner = await signedInAt('own4');
    const otherOwner = await signedInAt('ownx');
    const admin = await signedInAt('adm4');
    await makeSuperAdmin(admin.userId);
    const member = await signedInAt('mem4');
    const event = await createPublishedEvent(owner, admin);
    const otherEvent = await createPublishedEvent(otherOwner, admin);
    const joined = await join(member, event.slug);
    await setWindow(event.publicId, -10, 50);
    await setWindow(otherEvent.publicId, -10, 50);

    const participationPublicId = joined.viewerParticipation.publicId as string;
    const ok = await owner.agent
      .post(`/api/v1/events/${event.slug}/participants/${participationPublicId}/confirm-attendance`)
      .set('Origin', ORIGIN);
    expect(ok.status).toBe(201);
    expect(ok.body.event.viewerAttendance?.level ?? 'verified').toBeDefined();

    const rows = await attendanceRows(event.publicId);
    expect(rows[0]?.attendance_level).toBe('verified');
    expect(rows[0]?.verification_source).toBe('organizer');

    const forbidden = await otherOwner.agent
      .post(`/api/v1/events/${event.slug}/participants/${participationPublicId}/confirm-attendance`)
      .set('Origin', ORIGIN);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('EVENT_FORBIDDEN');

    const detail = await member.agent.get(`/api/v1/events/${event.slug}`);
    expect(detail.body.event.viewerAttendance.level).toBe('verified');
    expect(detail.body.event.viewerAttendance).not.toHaveProperty('verificationSource');
  });

  it('hides attendance level on public participant lists', async () => {
    const owner = await signedInAt('own5');
    const admin = await signedInAt('adm5');
    await makeSuperAdmin(admin.userId);
    const member = await signedInAt('mem5');
    const stranger = await signedInAt('pub');
    const event = await createPublishedEvent(owner, admin);
    await join(member, event.slug);
    await setWindow(event.publicId, -10, 50);
    await member.agent.post(`/api/v1/events/${event.slug}/present`).set('Origin', ORIGIN);

    const publicList = await stranger.agent.get(`/api/v1/events/${event.slug}/participants`);
    expect(publicList.status).toBe(200);
    expect(publicList.body.participants[0].attendanceLevel).toBe('none');

    const ownerList = await owner.agent.get(`/api/v1/events/${event.slug}/participants`);
    expect(ownerList.body.participants[0].attendanceLevel).toBe('self_present');
  });

  it('lets a participant cancel their own future participation without exposing another record', async () => {
    const owner = await signedInAt('own6');
    const admin = await signedInAt('adm6');
    await makeSuperAdmin(admin.userId);
    const member = await signedInAt('mem6');
    const stranger = await signedInAt('str6');
    const event = await createPublishedEvent(owner, admin);
    const joined = await join(member, event.slug);
    const participationPublicId = joined.viewerParticipation.publicId as string;

    const forbidden = await stranger.agent
      .post(`/api/v1/events/${event.slug}/participants/${participationPublicId}/cancel`)
      .set('Origin', ORIGIN);
    expect(forbidden.status).toBe(404);

    const cancelled = await member.agent
      .post(`/api/v1/events/${event.slug}/participants/${participationPublicId}/cancel`)
      .set('Origin', ORIGIN);
    expect(cancelled.status).toBe(201);

    const detail = await member.agent.get(`/api/v1/events/${event.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.event.viewerParticipation).toBeNull();
    expect(detail.body.event.confirmedCount).toBe(0);

    const [row] = await created.db.sql<{ status: string }[]>`
      select status::text from event_participations where public_id = ${participationPublicId}
    `;
    expect(row?.status).toBe('cancelled_by_participant');
  });
});
