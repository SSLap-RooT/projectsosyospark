import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { DEV_SESSION_COOKIE_NAME } from '../auth/cookie.js';
import { registerMember } from '../auth/test-register-member.js';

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
    const logout = await request(server)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie);
    expect(logout.status).toBe(200);
    const revoked = await request(server).get('/api/v1/auth/session').set('Cookie', cookie);
    expect(revoked.status).toBe(401);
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
});
