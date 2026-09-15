import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { dispatchEventReminders, seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `seb${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;
let eventCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}${RUN_ID}${userCounter}`
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 20)
    .toLowerCase();
}

function registerBody(prefix: string) {
  const username = nextId(prefix);
  return {
    email: `${username}@example.com`,
    password: 'ValidPass12',
    username,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

describe('API social expansion phase B', () => {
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
    const location = rows[0];
    if (!location) throw new Error('missing Antalya/Muratpaşa');
    antalyaProvinceId = location.province_id;
    muratpasaDistrictId = location.district_id;
  });

  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
  });

  async function signedIn(prefix: string): Promise<SignedInUser> {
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

  async function makeSuperAdmin(userId: string) {
    await created.db.sql`
      insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${userId}, 'super_admin', null, null)
    `;
  }

  async function createPublishedEvent(owner: SignedInUser, admin: SignedInUser, capacity = 10) {
    eventCounter += 1;
    const startsAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    const endsAt = new Date(
      Date.now() + 10 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000,
    ).toISOString();
    const deadline = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000).toISOString();
    const createdEvent = await owner.agent
      .post('/api/v1/events')
      .set('Origin', ORIGIN)
      .send({
        title: `Cal ${RUN_ID} ${eventCounter}`,
        description: `Calendar event ${RUN_ID} ${eventCounter} description`,
        categorySlug: 'community',
        organizerType: 'user',
        scope: 'district',
        capacity,
        startsAt,
        endsAt,
        registrationDeadline: deadline,
        venueName: `Venue ${eventCounter}`,
        publicParticipantList: true,
      });
    expect(createdEvent.status).toBe(201);
    const slug = createdEvent.body.event.slug as string;
    const publicId = createdEvent.body.event.publicId as string;
    const submit = await owner.agent.post(`/api/v1/events/${slug}/submit`).set('Origin', ORIGIN);
    expect(submit.status).toBe(201);
    const approve = await admin.agent
      .post(`/api/v1/admin/events/${publicId}/approve`)
      .set('Origin', ORIGIN)
      .send({});
    expect(approve.status).toBe(201);
    return { slug, publicId };
  }

  async function becomeFriends(a: SignedInUser, b: SignedInUser) {
    const requestResponse = await a.agent
      .post(`/api/v1/users/${b.username}/friend-request`)
      .set('Origin', ORIGIN);
    expect(requestResponse.status).toBe(201);
    const publicId = requestResponse.body.request.publicId as string;
    const accepted = await b.agent
      .post(`/api/v1/friend-requests/${publicId}/accept`)
      .set('Origin', ORIGIN);
    expect(accepted.status).toBe(200);
  }

  it('lists only the viewer confirmed participation on calendar', async () => {
    const admin = await signedIn('adm');
    await makeSuperAdmin(admin.userId);
    const owner = await signedIn('own');
    const member = await signedIn('mem');
    const waitlisted = await signedIn('wtl');
    const outsider = await signedIn('out');
    const event = await createPublishedEvent(owner, admin, 1);

    const joinMember = await member.agent
      .post(`/api/v1/events/${event.slug}/join`)
      .set('Origin', ORIGIN);
    expect(joinMember.status).toBe(201);
    expect(joinMember.body.event.viewerParticipation.status).toBe('confirmed');

    const joinWait = await waitlisted.agent
      .post(`/api/v1/events/${event.slug}/join`)
      .set('Origin', ORIGIN);
    expect(joinWait.status).toBe(201);
    expect(joinWait.body.event.viewerParticipation.status).toBe('waitlisted');

    const memberCal = await member.agent.get('/api/v1/events/calendar?filter=all&limit=50');
    expect(memberCal.status).toBe(200);
    expect(memberCal.headers['cache-control']).toContain('no-store');
    const memberIds = (memberCal.body.events as Array<{ publicId: string }>).map(
      (item) => item.publicId,
    );
    expect(memberIds).toContain(event.publicId);

    const waitCal = await waitlisted.agent.get('/api/v1/events/calendar?filter=all&limit=50');
    expect(waitCal.status).toBe(200);
    expect(
      (waitCal.body.events as Array<{ publicId: string }>).map((item) => item.publicId),
    ).not.toContain(event.publicId);

    const outsiderCal = await outsider.agent.get('/api/v1/events/calendar?filter=all&limit=50');
    expect(outsiderCal.status).toBe(200);
    expect(
      (outsiderCal.body.events as Array<{ publicId: string }>).map((item) => item.publicId),
    ).not.toContain(event.publicId);
  });

  it('returns real mutual friend context and friends attending counts', async () => {
    const admin = await signedIn('sadm');
    await makeSuperAdmin(admin.userId);
    const alice = await signedIn('sal');
    const bob = await signedIn('sbo');
    const carol = await signedIn('sca');
    await becomeFriends(alice, bob);
    await becomeFriends(alice, carol);
    await becomeFriends(bob, carol);

    const profile = await alice.agent.get(`/api/v1/users/${bob.username}`);
    expect(profile.status).toBe(200);
    expect(profile.body.user.socialContext.mutualFriendsCount).toBe(1);

    const friends = await alice.agent.get('/api/v1/friends?limit=20');
    expect(friends.status).toBe(200);
    const bobRow = (
      friends.body.friends as Array<{
        username: string;
        socialContext?: { mutualFriendsCount: number };
      }>
    ).find((row) => row.username === bob.username);
    expect(bobRow?.socialContext?.mutualFriendsCount).toBe(1);

    const owner = await signedIn('seown');
    const event = await createPublishedEvent(owner, admin, 10);
    const joinBob = await bob.agent.post(`/api/v1/events/${event.slug}/join`).set('Origin', ORIGIN);
    expect(joinBob.status).toBe(201);
    const detail = await alice.agent.get(`/api/v1/events/${event.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.event.friendsAttendingCount).toBe(1);
  });

  it('sends idempotent event reminders only for confirmed participation', async () => {
    const admin = await signedIn('radm');
    await makeSuperAdmin(admin.userId);
    const owner = await signedIn('rown');
    const member = await signedIn('rmem');
    const waitlisted = await signedIn('rwtl');
    const event = await createPublishedEvent(owner, admin, 1);
    const joinMember = await member.agent
      .post(`/api/v1/events/${event.slug}/join`)
      .set('Origin', ORIGIN);
    expect(joinMember.status).toBe(201);
    const joinWait = await waitlisted.agent
      .post(`/api/v1/events/${event.slug}/join`)
      .set('Origin', ORIGIN);
    expect(joinWait.status).toBe(201);

    await created.db.sql`
      update events
      set starts_at = now() + interval '20 hours',
          ends_at = now() + interval '22 hours',
          registration_deadline = now() + interval '19 hours',
          updated_at = now()
      where public_id = ${event.publicId}
    `;

    const first = await dispatchEventReminders(created.db.sql);
    expect(first).toBeGreaterThanOrEqual(1);
    const second = await dispatchEventReminders(created.db.sql);
    expect(second).toBe(0);

    const memberNotes = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count
      from notifications
      where recipient_user_id = ${member.userId}
        and type = 'event_reminder'
        and entity_public_id = ${event.publicId}
    `;
    expect(Number(memberNotes[0]?.count ?? 0)).toBe(1);

    const waitNotes = await created.db.sql<{ count: string }[]>`
      select count(*)::text as count
      from notifications
      where recipient_user_id = ${waitlisted.userId}
        and type = 'event_reminder'
        and entity_public_id = ${event.publicId}
    `;
    expect(Number(waitNotes[0]?.count ?? 0)).toBe(0);
  });
});
