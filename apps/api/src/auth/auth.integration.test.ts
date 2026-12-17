import { RateLimitService } from './rate-limit.service.js';
import { sha256Hex } from './lib/session-token.js';
import { registerMember } from './test-register-member.js';
import { createTestIpAllocator } from './test-client-ip.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations, users } from '@sosyospark/database';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { DEV_SESSION_COOKIE_NAME } from './cookie.js';
import { hashPasswordResetToken } from './lib/password-reset-token.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { SessionService } from './session.service.js';
import sharp from 'sharp';

const ORIGIN = 'http://127.0.0.1:3000';
// Dosyaya ait IP bloğu: kardeş test dosyalarıyla aynı hız sınırı kovasını
// paylaşmamak için `test-client-ip.ts` kullanılır.
const nextAuthIp = createTestIpAllocator(10);
// "24." testi kendi IP'sini kullanır ki bu testteki kayıtlar ana dosyanın
// kotasını tüketmesin (gerekçe: `test-client-ip.ts`).
const nextPartialTransactionIp = createTestIpAllocator(14);

function unique(suffix: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    email: `user_${id}_${suffix}@example.com`,
    username: `u_${id.slice(0, 12)}`,
  };
}

function registerBody(overrides: Record<string, unknown> = {}) {
  const ids = unique('reg');
  return {
    email: ids.email,
    phone: '+905551112233',
    password: 'ValidPass12',
    username: ids.username,
    firstName: 'Ada',
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
    ...overrides,
  };
}

describe('API auth integration', () => {
  let created: CreatedApi;
  let agent: ReturnType<typeof request.agent>;
  let resetUrls: string[];
  const verificationUrls = new Map<string, string>();

  beforeAll(async () => {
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
      AUTH_RATE_LIMIT_CHANGE_PASSWORD_MAX: '50',
    });
    created = await createApiApp(env);
    await created.app.init();
    resetUrls = [];
    vi.spyOn(created.app.get(PasswordResetMailer), 'sendEmailVerification').mockImplementation(
      async ({ email, verificationUrl }) => {
        verificationUrls.set(email, verificationUrl);
        return true;
      },
    );
    vi.spyOn(created.app.get(PasswordResetMailer), 'sendPasswordReset').mockImplementation(
      async ({ resetUrl }) => {
        resetUrls.push(resetUrl);
        return true;
      },
    );
    await seedTurkiyeLocations(created.db);
    agent = request.agent(created.app.getHttpServer());
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  it('1. registers, verifies the member fixture, and sets a login session cookie', async () => {
    const body = registerBody();
    const response = await registerMember(created, agent, body, nextAuthIp());

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.user.email).toBe(body.email);
    expect(response.body.user.profile).not.toHaveProperty('birthDate');
    expect(response.body.user.accountKind).toBe('member');
    expect(response.body.user.managedOrganization).toBeNull();
    const setCookie = response.headers['set-cookie'];
    const cookieHeader = Array.isArray(setCookie) ? setCookie.join(';') : (setCookie ?? '');
    expect(cookieHeader).toContain(DEV_SESSION_COOKIE_NAME);
    expect(response.headers['cache-control']).toContain('no-store');
  });

  it('2-3. rejects duplicate and case-insensitive email', async () => {
    const ids = unique('case');
    const mixedEmail = `Case.${ids.email.split('@')[0]}@Example.com`;
    const body = registerBody({ email: mixedEmail, username: ids.username });
    const first = await registerMember(created, agent, body, nextAuthIp());
    expect(first.status).toBe(200);

    const second = await registerMember(
      created,
      agent,
      {
        ...body,
        username: unique('b').username,
        email: mixedEmail.toLowerCase(),
      },
      nextAuthIp(),
    );
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('EMAIL_TAKEN');
  });

  it('4. rejects duplicate username', async () => {
    const username = unique('dup').username;
    const first = await registerMember(created, agent, registerBody({ username }), nextAuthIp());
    expect(first.status).toBe(200);

    const second = await registerMember(created, agent, registerBody({ username }), nextAuthIp());
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('USERNAME_TAKEN');
  });

  it('5. rejects underage registration', async () => {
    const response = await registerMember(
      created,
      agent,
      registerBody({ birthDate: '2015-01-01' }),
      nextAuthIp(),
    );
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('UNDERAGE');
  });

  it('6. rejects invalid passwords with field errors', async () => {
    const tooShort = await registerMember(
      created,
      agent,
      registerBody({ password: 'Short1234' }),
      nextAuthIp(),
    );
    expect(tooShort.status).toBe(400);
    expect(tooShort.body.code).toBe('VALIDATION_FAILED');
    expect(tooShort.body.fieldErrors).toEqual({
      password: ['PASSWORD_TOO_SHORT'],
    });

    const noLetter = await registerMember(
      created,
      agent,
      registerBody({ password: '1234567890' }),
      nextAuthIp(),
    );
    expect(noLetter.status).toBe(400);
    expect(noLetter.body.code).toBe('VALIDATION_FAILED');
    expect(noLetter.body.fieldErrors).toEqual({
      password: ['PASSWORD_LETTER_REQUIRED'],
    });

    const noNumber = await registerMember(
      created,
      agent,
      registerBody({ password: 'PasswordOnly' }),
      nextAuthIp(),
    );
    expect(noNumber.status).toBe(400);
    expect(noNumber.body.code).toBe('VALIDATION_FAILED');
    expect(noNumber.body.fieldErrors).toEqual({
      password: ['PASSWORD_NUMBER_REQUIRED'],
    });
  });

  it('7-9. login success and safe credential errors', async () => {
    const body = registerBody();
    await registerMember(created, agent, body, nextAuthIp());

    const ok = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });
    expect(ok.status).toBe(200);
    expect(ok.body.ok).toBe(true);

    const badPassword = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: 'WrongPass99' });
    expect(badPassword.status).toBe(401);
    expect(badPassword.body.code).toBe('INVALID_CREDENTIALS');

    const unknown = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: `missing_${Date.now()}@example.com`, password: 'WrongPass99' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body.message).toBe(badPassword.body.message);
  });

  it('10-14. session logout and invalid/expired/revoked sessions', async () => {
    const body = registerBody();
    const reg = await registerMember(created, agent, body, nextAuthIp());
    expect(reg.status).toBe(200);

    const session = await agent.get('/api/v1/auth/session');
    expect(session.status).toBe(200);
    expect(session.body.authenticated).toBe(true);
    expect(session.headers['cache-control']).toContain('no-store');

    const invalid = await request(created.app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Cookie', `${DEV_SESSION_COOKIE_NAME}=not-a-real-token`);
    expect(invalid.status).toBe(401);

    const userId = reg.body.user.id as string;
    const sessionRows = await created.db.sql`
      select id from sessions where user_id = ${userId} and revoked_at is null limit 1
    `;
    const sessionId = sessionRows[0]?.id as string;

    await created.db.sql`
      update sessions
      set expires_at = now() - interval '1 minute',
          absolute_expires_at = now() - interval '1 minute'
      where id = ${sessionId}
    `;
    const expired = await agent.get('/api/v1/auth/session');
    expect(expired.status).toBe(401);

    const relogin = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });
    expect(relogin.status).toBe(200);

    const logout = await agent
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp());
    expect(logout.status).toBe(200);

    const afterLogout = await agent.get('/api/v1/auth/session');
    expect(afterLogout.status).toBe(200);
    expect(afterLogout.body.authenticated).toBe(false);

    const revokedLogin = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });
    expect(revokedLogin.status).toBe(200);
    await created.db.sql`
      update sessions set revoked_at = now(), revoke_reason = 'test'
      where user_id = ${userId} and revoked_at is null
    `;
    const revokedSession = await agent.get('/api/v1/auth/session');
    expect(revokedSession.status).toBe(401);
  });

  it('15-17. profile get/update and username conflict', async () => {
    const a = registerBody();
    const b = registerBody();
    await registerMember(created, agent, a, nextAuthIp());
    await registerMember(created, agent, b, nextAuthIp());

    await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        email: a.email,
        password: a.password,
      });

    const me = await agent.get('/api/v1/profile/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(a.email);
    expect(me.body.user.profile).not.toHaveProperty('birthDate');

    const updated = await agent
      .patch('/api/v1/profile/me')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ firstName: 'Augusta', bio: 'Mathematician', hideLastName: true });
    expect(updated.status).toBe(200);
    expect(updated.body.user.profile.firstName).toBe(a.firstName);
    expect(updated.body.user.pendingProfileChange.firstName).toBe('Augusta');
    expect(updated.body.user.profile.lastName).toBeNull();
    expect(updated.body.user.profile.bio).toBe('Mathematician');

    const conflict = await agent
      .patch('/api/v1/profile/me')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ username: b.username });
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('USERNAME_TAKEN');
  });

  it('18-19. change password and revoke other sessions', async () => {
    const body = registerBody();
    await registerMember(created, agent, body, nextAuthIp());

    const other = request.agent(created.app.getHttpServer());
    const otherLogin = await other
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });
    expect(otherLogin.status).toBe(200);

    const primary = request.agent(created.app.getHttpServer());
    await primary
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });

    let passwordChangeCode = '';
    vi.spyOn(created.app.get(PasswordResetMailer), 'sendPasswordChangeCode').mockImplementation(
      async ({ code }) => {
        passwordChangeCode = code;
        return true;
      },
    );
    const codeResponse = await primary
      .post('/api/v1/auth/password/change-code')
      .set('Origin', ORIGIN);
    expect(codeResponse.status).toBe(200);
    const changed = await primary
      .post('/api/v1/auth/change-password')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        code: passwordChangeCode,
        currentPassword: body.password,
        newPassword: 'NewValidPass99',
        newPasswordConfirmation: 'NewValidPass99',
      });
    expect(changed.status).toBe(200);

    const otherSession = await other.get('/api/v1/auth/session');
    expect(otherSession.status).toBe(401);

    const primarySession = await primary.get('/api/v1/auth/session');
    expect(primarySession.status).toBe(200);
    expect(primarySession.body.authenticated).toBe(true);

    const oldLogin = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });
    expect(oldLogin.status).toBe(401);

    const newLogin = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: 'NewValidPass99' });
    expect(newLogin.status).toBe(200);
  });

  it('requests and consumes a hashed one-time password reset token without enumeration', async () => {
    resetUrls.length = 0;
    const primary = request.agent(created.app.getHttpServer());
    const body = registerBody();
    const registered = await registerMember(created, primary, body, nextAuthIp());
    expect(registered.status).toBe(200);

    const other = request.agent(created.app.getHttpServer());
    expect(
      (
        await other
          .post('/api/v1/auth/login')
          .set('Origin', ORIGIN)
          .set('X-Forwarded-For', nextAuthIp())
          .send({ email: body.email, password: body.password })
      ).status,
    ).toBe(200);

    const known = await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/forgot')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email.toUpperCase() });
    const unknown = await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/forgot')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: `missing_${Date.now()}@example.com` });

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(resetUrls).toHaveLength(1);

    const firstToken = new URL(resetUrls[0]!).searchParams.get('token');
    expect(firstToken).toBeTruthy();
    const stored = await created.db.sql<{ token_hash: string }[]>`
      select token_hash from password_reset_tokens
      where user_id = ${registered.body.user.id as string}
      order by created_at desc
      limit 1
    `;
    expect(stored[0]?.token_hash).toBe(hashPasswordResetToken(firstToken!));
    expect(stored[0]?.token_hash).not.toBe(firstToken);

    await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/forgot')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email });
    const token = new URL(resetUrls[1]!).searchParams.get('token');
    const revokedPrevious = await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        token: firstToken,
        password: 'ResetValidPass99',
        passwordConfirmation: 'ResetValidPass99',
      });
    expect(revokedPrevious.status).toBe(400);
    expect(revokedPrevious.body.code).toBe('PASSWORD_RESET_TOKEN_INVALID');

    const weak = await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ token, password: 'short', passwordConfirmation: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe('VALIDATION_FAILED');

    const resetAttempts = await Promise.all([
      request(created.app.getHttpServer())
        .post('/api/v1/auth/password/reset')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', nextAuthIp())
        .send({
          token,
          password: 'ResetValidPass99',
          passwordConfirmation: 'ResetValidPass99',
        }),
      request(created.app.getHttpServer())
        .post('/api/v1/auth/password/reset')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', nextAuthIp())
        .send({
          token,
          password: 'ResetValidPass99',
          passwordConfirmation: 'ResetValidPass99',
        }),
    ]);
    expect(resetAttempts.map((response) => response.status).sort()).toEqual([200, 400]);
    expect(resetAttempts.find((response) => response.status === 200)?.body.ok).toBe(true);
    expect(resetAttempts.find((response) => response.status === 400)?.body.code).toBe(
      'PASSWORD_RESET_TOKEN_INVALID',
    );

    expect((await primary.get('/api/v1/auth/session')).status).toBe(401);
    expect((await other.get('/api/v1/auth/session')).status).toBe(401);

    const reused = await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        token,
        password: 'AnotherValidPass88',
        passwordConfirmation: 'AnotherValidPass88',
      });
    expect(reused.status).toBe(400);
    expect(reused.body.code).toBe('PASSWORD_RESET_TOKEN_INVALID');

    const oldLogin = await request(created.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(created.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: 'ResetValidPass99' });
    expect(newLogin.status).toBe(200);
  });

  it('rejects an expired password reset token', async () => {
    resetUrls.length = 0;
    const body = registerBody();
    const registered = await registerMember(
      created,
      request.agent(created.app.getHttpServer()),
      body,
      nextAuthIp(),
    );
    await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/forgot')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email });
    const token = new URL(resetUrls[0]!).searchParams.get('token');
    await created.db.sql`
      update password_reset_tokens
      set created_at = now() - interval '2 hours',
          expires_at = now() - interval '1 minute'
      where user_id = ${registered.body.user.id as string}
        and token_hash = ${hashPasswordResetToken(token!)}
    `;

    const expired = await request(created.app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        token,
        password: 'ResetValidPass99',
        passwordConfirmation: 'ResetValidPass99',
      });
    expect(expired.status).toBe(400);
    expect(expired.body.code).toBe('PASSWORD_RESET_TOKEN_INVALID');
  });

  it('20. rejects state-changing requests without valid origin', async () => {
    const response = await request(created.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'x@example.com', password: 'ValidPass12' });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN_ORIGIN');
  });

  it('locks an account in stages across addresses and resets after a successful login', async () => {
    const body = registerBody();
    const reg = await registerMember(created, agent, body, nextAuthIp());
    expect(reg.status).toBe(200);
    const key = 'login:attempts:' + sha256Hex(body.email.toLowerCase());
    const store = await created.app.get(RateLimitService).securityStore();
    const login = (password: string) =>
      agent
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .set('X-Real-IP', nextAuthIp())
        .send({ email: body.email.toUpperCase(), password });
    let sawHour = false,
      resetDone = false;
    for (const seconds of [900, 1800, 3600, 3600, 900]) {
      for (let i = 0; i < 4; i++) await login('WrongPass99').expect(401);
      const limited = await login('WrongPass99').expect(429);
      expect(Number(limited.headers['retry-after'])).toBe(seconds);
      await login(body.password).expect(429);
      const state = JSON.parse((await store.get(key))!);
      expect(await store.ttl(key)).toBeGreaterThan(86000);
      await store.set(key, JSON.stringify({ ...state, untilTime: 0 }), 'EX', 86400);
      if (seconds === 3600 && state.lastFailure && !resetDone) {
        if (sawHour) {
          await login(body.password).expect(200);
          expect(await store.get(key)).toBeNull();
          resetDone = true;
        }
        sawHour = true;
      }
    }
  }, 30000);

  it('caps outstanding account checks at five', async () => {
    const service = created.app.get(RateLimitService);
    const email = unique('parallel').email;
    const attempts = await Promise.allSettled(
      Array.from({ length: 8 }, () => service.beginLogin(email)),
    );
    const granted = attempts.flatMap((a) => (a.status === 'fulfilled' ? [a.value] : []));
    expect(granted).toHaveLength(5);
    await Promise.all(granted.map((f) => f('cancel')));
  });
  it('21-22. rate limits register and login', async () => {
    const limited = await createApiApp(
      loadApiEnv({
        ...process.env,
        APP_ORIGIN: ORIGIN,
        CORS_ORIGIN: ORIGIN,
        SESSION_COOKIE_SECURE: 'false',
        PASSWORD_ARGON2_MEMORY_KIB: '4096',
        PASSWORD_ARGON2_TIME_COST: '1',
        AUTH_RATE_LIMIT_REGISTER_IP_MAX: '2',
        AUTH_RATE_LIMIT_REGISTER_IP_WINDOW_SECONDS: '600',
        AUTH_RATE_LIMIT_LOGIN_IP_MAX: '2',
        AUTH_RATE_LIMIT_LOGIN_IP_WINDOW_SECONDS: '600',
        AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '100',
      }),
    );
    await limited.app.init();
    try {
      const ip = nextAuthIp();
      const server = limited.app.getHttpServer();
      const r1 = await request(server)
        .post('/api/v1/auth/register')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', ip)
        .send(registerBody());
      const r2 = await request(server)
        .post('/api/v1/auth/register')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', ip)
        .send(registerBody());
      const r3 = await request(server)
        .post('/api/v1/auth/register')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', ip)
        .send(registerBody());
      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);
      expect(r3.status).toBe(429);
      expect(r3.body.code).toBe('RATE_LIMITED');

      const loginIp = nextAuthIp();
      const l1 = await request(server)
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', loginIp)
        .send({ email: 'rate@example.com', password: 'ValidPass12' });
      const l2 = await request(server)
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', loginIp)
        .send({ email: 'rate@example.com', password: 'ValidPass12' });
      const l3 = await request(server)
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', loginIp)
        .send({ email: 'rate@example.com', password: 'ValidPass12' });
      expect(l1.status).toBe(401);
      expect(l2.status).toBe(401);
      expect(l3.status).toBe(429);
    } finally {
      await limited.app.close();
      await limited.db.close();
    }
  });

  it('23. rejects suspended user login', async () => {
    const body = registerBody();
    const reg = await registerMember(created, agent, body, nextAuthIp());
    const userId = reg.body.user.id as string;
    await created.db.db.update(users).set({ status: 'suspended' }).where(eq(users.id, userId));

    const response = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email: body.email, password: body.password });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('ACCOUNT_UNAVAILABLE');
  });

  it('24. does not leave partial user on failed register transaction', async () => {
    const ip = nextPartialTransactionIp();
    const taken = unique('taken').username;
    await registerMember(created, agent, registerBody({ username: taken }), ip);

    const email = unique('partial').email;
    const before = await created.db.db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.normalizedEmail, email.toLowerCase()));

    const failed = await registerMember(
      created,
      agent,
      registerBody({ email, username: taken }),
      ip,
    );
    expect(failed.status).toBe(409);

    const after = await created.db.db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.normalizedEmail, email.toLowerCase()));
    expect(after[0]?.count ?? -1).toBe(before[0]?.count ?? -1);
    expect(after[0]?.count).toBe(0);
  });

  it('registers a business account into the business panel context', async () => {
    const geo = await locationIds();
    const email = unique('biz').email;
    const response = await agent
      .post('/api/v1/auth/register/business')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
        email,
        phone: '+905551112233',
        password: 'ValidPass12',
        legalName: 'Kahve Dünyası Test',
        addressText: 'Muratpaşa Mahallesi 12',
        provinceId: geo.provinceId,
        districtId: geo.districtId,
        termsAccepted: true,
        privacyAccepted: true,
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true, verificationRequired: true });
    expect(response.headers['set-cookie']).toBeUndefined();
    const login = await verifyAndLogin(email);
    expect(login.body.user.accountKind).toBe('business');
    expect(login.body.user.hasLocation).toBe(true);
    expect(login.body.user.managedOrganization?.type).toBe('business');
    expect(login.body.user.managedOrganization?.status).toBe('draft');
    expect(login.body.user.profile).not.toHaveProperty('birthDate');

    const feed = await agent.get('/api/v1/feed').set('Origin', ORIGIN);
    expect(feed.status).toBe(403);
    expect(feed.body.code).toBe('ACCOUNT_KIND_FORBIDDEN');
  });

  it('registers an institution account without personal owner fields', async () => {
    const geo = await locationIds();
    const email = unique('ins').email;
    const response = await agent
      .post('/api/v1/auth/register/institution')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        email,
        phone: '+905551112233',
        password: 'ValidPass12',
        legalName: 'Muratpaşa Belediyesi Test',
        addressText: 'Belediye Caddesi 1',
        provinceId: geo.provinceId,
        districtId: geo.districtId,
        termsAccepted: true,
        privacyAccepted: true,
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true, verificationRequired: true });
    expect(response.headers['set-cookie']).toBeUndefined();
    const login = await verifyAndLogin(email);
    expect(login.body.user.accountKind).toBe('institution');
    expect(login.body.user.managedOrganization?.type).toBe('institution');

    const create = await agent
      .post('/api/v1/organizations')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({
        type: 'institution',
        legalName: 'Another Org',
        displayName: 'Another Org',
        provinceId: geo.provinceId,
        districtId: geo.districtId,
      });
    expect(create.status).toBe(403);
    expect(create.body.code).toBe('ACCOUNT_KIND_FORBIDDEN');
  });

  it.each(['member', 'business', 'institution'] as const)(
    'requires a phone and verified email for %s accounts, including old sessions',
    async (kind) => {
      const geo = await locationIds();
      const body =
        kind === 'member'
          ? registerBody()
          : {
              email: unique(kind).email,
              ...(kind === 'business'
                ? { mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true } }
                : {}),
              password: 'ValidPass12',
              phone: '0555 111 22 33',
              legalName: `Verification ${kind}`,
              addressText: 'Test Caddesi 12',
              ...geo,
              termsAccepted: true,
              privacyAccepted: true,
            };
      const path = kind === 'member' ? '/api/v1/auth/register' : `/api/v1/auth/register/${kind}`;
      const isolated = request.agent(created.app.getHttpServer());
      if (kind === 'business') {
        const submit = (data: unknown) =>
          isolated
            .post(path)
            .set('Origin', ORIGIN)
            .set('X-Forwarded-For', nextAuthIp())
            .send(data as object);
        await submit({ ...body, mapLocation: undefined }).expect(400);
        await submit({
          ...body,
          mapLocation: { latitude: 40.65, longitude: 35.81, confirmed: true },
        }).expect(400);
      }
      const missing = await isolated
        .post(path)
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', nextAuthIp())
        .send({ ...body, phone: undefined });
      expect(missing.status).toBe(400);
      const registered = await isolated
        .post(path)
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', nextAuthIp())
        .send(body);
      expect(registered.status).toBe(201);
      expect(registered.body).toEqual({ ok: true, verificationRequired: true });
      expect(Boolean(registered.headers['set-cookie'])).toBe(false);
      const [stored] = await created.db.sql<
        { id: string; phone: string; email_verified_at: Date | null }[]
      >`select id, phone, email_verified_at from users where normalized_email = lower(${body.email})`;
      expect(stored?.phone).toBe('+905551112233');
      expect(stored?.email_verified_at).toBeNull();
      const legacy = await created.app.get(SessionService).createSession({ userId: stored!.id });
      const deniedSession = await isolated
        .get('/api/v1/auth/session')
        .set('Cookie', `${DEV_SESSION_COOKIE_NAME}=${legacy.token}`);
      expect(deniedSession.status).toBe(403);
      expect(deniedSession.body.code).toBe('EMAIL_NOT_VERIFIED');
      const deniedLogin = await isolated
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', nextAuthIp())
        .send({ email: body.email, password: body.password });
      expect(deniedLogin.status).toBe(403);
      const firstUrl = verificationUrls.get(body.email)!;
      const resent = await isolated
        .post('/api/v1/auth/email/verification/resend')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', nextAuthIp())
        .send({ email: body.email });
      expect(resent.status).toBe(200);
      const verify = (url: string) =>
        isolated
          .post('/api/v1/auth/email/verify')
          .set('Origin', ORIGIN)
          .send({ token: new URL(url).searchParams.get('token') });
      const obsolete = await verify(firstUrl);
      expect(obsolete.status).toBe(400);
      const currentUrl = verificationUrls.get(body.email)!;
      expect((await verify(currentUrl)).status).toBe(200);
      expect((await verify(currentUrl)).status).toBe(400);
      const signedIn = await isolated
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .set('X-Forwarded-For', nextAuthIp())
        .send({ email: body.email, password: body.password });
      expect(signedIn.status).toBe(200);
      if (kind !== 'member') {
        const orgId = signedIn.body.user.managedOrganization.publicId as string;
        const submit = () =>
          isolated.post(`/api/v1/organizations/${orgId}/submit`).set('Origin', ORIGIN);
        const noDocument = await submit();
        expect(noDocument.status).toBe(400);
        expect(noDocument.body.code).toBe('ORGANIZATION_REQUIRED_DOCUMENT_MISSING');
        const document = await isolated
          .post(`/api/v1/organizations/${orgId}/documents`)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'application/pdf')
          .query({
            documentType: kind === 'business' ? 'tax_certificate' : 'official_authorization',
          })
          .send(Buffer.from('%PDF-1.7\napplication verification\n'));
        expect(document.status).toBe(201);
        const noLogo = await submit();
        expect(noLogo.status).toBe(400);
        expect(noLogo.body.code).toBe('ORGANIZATION_LOGO_REQUIRED');
        const logo = await sharp({
          create: { width: 40, height: 40, channels: 3, background: '#2368ba' },
        })
          .png()
          .toBuffer();
        const uploaded = await isolated
          .post(`/api/v1/organizations/${orgId}/logo`)
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(logo);
        expect(uploaded.status).toBe(200);
        const submitted = await submit();
        expect(submitted.status).toBe(201);
        expect(submitted.body.organization.status).toBe('pending_approval');
      }
    },
  );

  async function verifyAndLogin(email: string) {
    const blocked = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email, password: 'ValidPass12' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');
    const verificationUrl = verificationUrls.get(email);
    expect(Boolean(verificationUrl)).toBe(true);
    const verified = await agent
      .post('/api/v1/auth/email/verify')
      .set('Origin', ORIGIN)
      .send({ token: new URL(verificationUrl!).searchParams.get('token') });
    expect(verified.status).toBe(200);
    const login = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextAuthIp())
      .send({ email, password: 'ValidPass12' });
    expect(login.status).toBe(200);
    return login;
  }

  async function locationIds() {
    const rows = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug = 'muratpasa'
      limit 1
    `;
    const row = rows[0];
    if (!row) throw new Error('missing Antalya / Muratpaşa seed');
    return { provinceId: row.province_id, districtId: row.district_id };
  }
});
