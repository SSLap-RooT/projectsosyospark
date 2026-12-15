import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { DEV_SESSION_COOKIE_NAME } from '../auth/cookie.js';
import { registerMember } from '../auth/test-register-member.js';
import { enqueuePersistedMessages } from './persisted-messages.js';
import { MobilePushService } from './mobile-push.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

// Use only the existing disposable-database integration runner. Never production credentials.
const ORIGIN = 'http://127.0.0.1:3000';

describe('native and web session compatibility', () => {
  let created: CreatedApi | undefined;
  const member = {
    email: `native_${randomUUID()}@example.com`,
    username: `native_${randomUUID().replaceAll('-', '').slice(0, 16)}`,
    password: 'FixturePass12',
    firstName: 'Native',
    lastName: 'Fixture',
    birthDate: '1990-01-15',
    termsAccepted: true,
    privacyAccepted: true,
  };
  let userId: string;

  beforeAll(async () => {
    vi.stubEnv('MOBILE_API_ENABLED', 'true');
    vi.stubEnv('MOBILE_PUSH_ENABLED', 'false');
    const env = loadApiEnv({
      ...process.env,
      APP_ORIGIN: ORIGIN,
      CORS_ORIGIN: ORIGIN,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '200',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '200',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '200',
    });
    created = await createApiApp(env);
    await created.app.init();
    const registered = await registerMember(
      created,
      request.agent(created.app.getHttpServer()),
      member,
      '203.0.240.1',
    );
    expect(registered.status).toBe(200);
    userId = registered.body.user.id;
  });

  afterAll(async () => {
    try {
      if (created) await created.app.close();
    } finally {
      if (created) await created.db.close();
      vi.unstubAllEnvs();
    }
  });

  it('enforces Android minimum version by build code and restricts audited updates to super admins', async () => {
    const server = created!.app.getHttpServer();
    const sql = created!.db.sql;
    const admin = '/api/v1/admin/android-version';
    const mobile = '/api/v1/mobile/android-version';
    const actor = request.agent(server);
    const id = randomUUID().replaceAll('-', '').slice(0, 14);
    const session = await registerMember(created!, actor, {
      ...member,
      email: id + '@example.com',
      username: 'ver_' + id,
    });
    const uid = session.body.user.id;
    const patch = (minimumVersionCode: number, revision: number) =>
      actor.put(admin).set('Origin', ORIGIN).send({ minimumVersionCode, revision });
    await request(server).get(admin).expect(401);
    await actor.get(admin).expect(403);
    await patch(42, 0).expect(403);
    await sql`insert into platform_role_assignments(user_id,role) values(${uid},'super_admin')`;
    const initial = (await actor.get(admin).expect(200)).body;
    await actor.put(admin).send(initial).expect(403);
    for (const code of [0, -1, 1.5, 2100000001]) await patch(code, initial.revision).expect(400);
    await request(server)
      .get(mobile + '?versionCode=1.0.0')
      .expect(400);
    const saved = (await patch(42, initial.revision).expect(200)).body;
    expect(saved.minimumVersionCode).toBe(42);
    await patch(43, initial.revision).expect(409);
    for (const versionCode of [41, 42, 43]) {
      const response = await request(server).get(mobile).query({ versionCode }).expect(200);
      expect(response.headers['cache-control']).toContain('no-store');
      expect(response.body).toEqual({
        minimumVersionCode: 42,
        versionCode,
        updateRequired: versionCode < 42,
      });
    }
    const [audit] =
      await sql`select count(*)::int as n from admin_audit_events where actor_user_id=${uid} and action='android.minimum_version_changed'`;
    expect(audit!.n).toBe(1);
    await patch(initial.minimumVersionCode, saved.revision).expect(200);
    await sql`update platform_role_assignments set active=false,revoked_at=now() where user_id=${uid}`;
    await patch(44, saved.revision + 1).expect(403);
  });

  it('uses the existing PostgreSQL session and revokes it through the existing logout', async () => {
    const server = created!.app.getHttpServer();
    const login = await request(server)
      .post('/api/v1/mobile/login')
      .set('Origin', ORIGIN)
      .send({ email: member.email, password: member.password });
    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe(userId);
    expect(login.body.cookieName).toBe(DEV_SESSION_COOKIE_NAME);
    expect(typeof login.body.token).toBe('string');
    expect(login.headers['cache-control']).toContain('no-store');
    const cookie = `${login.body.cookieName}=${login.body.token}`;
    const session = await request(server).get('/api/v1/auth/session').set('Cookie', cookie);
    expect(session.status).toBe(200);
    expect(session.body.authenticated).toBe(true);
    expect(session.body.user.id).toBe(userId);
    const path = '/api/v1/account/closure';
    const payload = { confirmed: true, reason: 'privacy', password: member.password };
    await request(server).get(path).expect(401);
    await request(server).post(path).set('Origin', ORIGIN).send(payload).expect(401);
    await request(server).post(path).set('Cookie', cookie).send(payload).expect(403);
    await request(server)
      .post(path)
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send({ ...payload, password: 'incorrect-password' })
      .expect(403);
    const pending = await request(server)
      .post(path)
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send(payload)
      .expect(201);
    expect(pending.body.request.status).toBe('pending');
    await request(server).get('/api/v1/admin/account-closures').set('Cookie', cookie).expect(403);
    const cancelled = await request(server)
      .post(path + '/' + pending.body.request.id + '/cancel')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    expect(cancelled.body.request.status).toBe('cancelled');
    await request(server)
      .post(path + '/' + pending.body.request.id + '/cancel')
      .set('Origin', ORIGIN)
      .send({})
      .expect(401);
    const logout = await request(server)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie);
    expect(logout.status).toBe(200);
    const revoked = await request(server).get('/api/v1/auth/session').set('Cookie', cookie);
    expect(revoked.status).toBe(401);
    await request(server)
      .post(path)
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send(payload)
      .expect(401);
  });

  it('preserves the web login cookie and keeps the token out of its JSON response', async () => {
    const login = await request(created!.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: member.email, password: member.password });
    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe(userId);
    expect(login.body).not.toHaveProperty('token');
    expect(login.body).not.toHaveProperty('cookieName');
    const header = login.headers['set-cookie'];
    const cookie = Array.isArray(header) ? header.join(';') : (header ?? '');
    expect(cookie).toContain(`${DEV_SESSION_COOKIE_NAME}=`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(login.headers['cache-control']).toContain('no-store');
  });

  it('recovers committed unread messages without an SSE event, deduplicates and honors mute/read boundaries', async () => {
    const db = created!.db;
    const [session] =
      await db.sql`select id from sessions where user_id = ${userId} and revoked_at is null order by created_at desc limit 1`;
    const email = `${randomUUID()}@example.test`;
    const [sender] =
      await db.sql`insert into users(email,normalized_email,status) values (${email},${email},'active') returning id`;
    const [device] =
      await db.sql`insert into mobile_push_devices(user_id,session_id,installation_id,token) values (${userId},${session!.id},${randomUUID()},${`fixture-${randomUUID()}`}) returning id`;
    const [conversation] =
      await db.sql`insert into dm_conversations(user_low_id,user_high_id) values (least(${userId}::uuid,${sender!.id}::uuid),greatest(${userId}::uuid,${sender!.id}::uuid)) returning id,public_id`;
    await db.sql`insert into dm_participants(conversation_id,user_id) values (${conversation!.id},${userId}),(${conversation!.id},${sender!.id})`;
    const [message] =
      await db.sql`insert into dm_messages(conversation_id,sender_user_id,body) values (${conversation!.id},${sender!.id},'Private fixture body') returning public_id`;
    await enqueuePersistedMessages(db);
    await enqueuePersistedMessages(db);
    const jobs =
      await db.sql`select event_key,body,data from mobile_push_jobs where device_id = ${device!.id}`;
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.event_key).toBe(`message:${message!.public_id}`);
    expect(jobs[0]!.data.conversationId).toBe(conversation!.public_id);
    expect(jobs[0]!.body).not.toContain('Private fixture');
    await db.sql`insert into user_mutes(muter_user_id,muted_user_id) values (${userId},${sender!.id})`;
    await db.sql`insert into dm_messages(conversation_id,sender_user_id,body) values (${conversation!.id},${sender!.id},'Muted fixture')`;
    await enqueuePersistedMessages(db);
    expect(
      await db.sql`select id from mobile_push_jobs where device_id = ${device!.id}`,
    ).toHaveLength(1);
    await db.sql`delete from user_mutes where muter_user_id = ${userId} and muted_user_id = ${sender!.id}`;
    await db.sql`update dm_participants set last_read_at = now() where conversation_id = ${conversation!.id} and user_id = ${userId}`;
    await enqueuePersistedMessages(db);
    expect(
      await db.sql`select id from mobile_push_jobs where device_id = ${device!.id}`,
    ).toHaveLength(1);
    await db.sql`delete from mobile_push_devices where id = ${device!.id}`;
    expect(
      await db.sql`select id from mobile_push_jobs where device_id = ${device!.id}`,
    ).toHaveLength(0);
  });
  it('dispatches a one-thousand-job broadcast within one poll instead of adding twenty seconds of queue delay', async () => {
    const db = created!.db;
    const [session] =
      await db.sql`select id from sessions where user_id = ${userId} and revoked_at is null order by created_at desc limit 1`;
    const [device] =
      await db.sql`insert into mobile_push_devices(user_id,session_id,installation_id,token) values (${userId},${session!.id},${randomUUID()},${`broadcast-fixture-${randomUUID()}`}) returning id`;
    await db.sql`insert into mobile_push_jobs(device_id,event_key,title,body,data)
      select ${device!.id}::uuid, 'broadcast-fixture:' || n, 'Fixture', 'Fixture', '{}'::jsonb from generate_series(1,1000) n`;
    const sent = vi.fn(async () => {});
    const dispatcher = new MobilePushService(db, new RealtimeService()) as unknown as {
      sender: { send: () => Promise<void> };
      drain: () => Promise<void>;
    };
    dispatcher.sender = { send: sent };
    await dispatcher.drain();
    expect(sent).toHaveBeenCalledTimes(1000);
    const [result] =
      await db.sql`select count(*)::int as count from mobile_push_jobs where device_id = ${device!.id} and status = 'sent'`;
    expect(result!.count).toBe(1000);
    const requestId = randomUUID();
    await db.sql`insert into notifications(recipient_user_id,type,title_key,message_key,dedupe_key)
     values (${userId},'friend_request_received','friend','friend',${'friend_request_received:' + requestId}),
       (${userId},'post_commented','comment','comment',${'comment:' + randomUUID()})`;
    sent.mockClear();
    await dispatcher.drain();
    await dispatcher.drain();
    expect(sent).toHaveBeenCalledTimes(2);
    expect(sent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ kind: 'friend_request', requestId }),
      }),
    );
    expect(sent).toHaveBeenCalledWith(
      expect.objectContaining({ body: 'Gönderine yorum yapıldı.' }),
    );
    await db.sql`delete from mobile_push_devices where id = ${device!.id}`;
  });
});
