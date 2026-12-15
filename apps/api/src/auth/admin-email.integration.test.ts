import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { loadApiEnv } from '@sosyospark/config';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { createTestIpAllocator } from './test-client-ip.js';
import { registerMember } from './test-register-member.js';

// Other suites share the Redis rate counters. Reserve this suite's own block.
const nextIp = createTestIpAllocator(32);
const origin = 'http://127.0.0.1:3000';
const endpoint = '/api/v1/auth/panel-verification';
const panel = '/api/v1/admin/security-events';
describe('yönetici doğrulaması', () => {
  let api: CreatedApi;
  beforeAll(async () => {
    api = await createApiApp(
      loadApiEnv({
        ...process.env,
        NODE_ENV: 'test',
        APP_ORIGIN: origin,
        CORS_ORIGIN: origin,
        SESSION_COOKIE_SECURE: 'false',
        RESEND_API_KEY: undefined,
        PASSWORD_ARGON2_MEMORY_KIB: '4096',
        PASSWORD_ARGON2_TIME_COST: '1',
      }),
    );
    await api.app.init();
  });
  afterAll(async () => {
    await api?.app.close();
    await api?.db.close();
  });
  it('aynı hesapta iki oturumun kodunu ve erişimini ayırır, tek kullanımı zorunlu tutar', async () => {
    const first = request.agent(api.app.getHttpServer());
    const second = request.agent(api.app.getHttpServer());
    const username = 'mfa' + randomUUID().slice(0, 8);
    const email = username + '@example.invalid';
    const password = 'ValidPass12';
    const result = await registerMember(
      api,
      first,
      {
        email,
        password,
        username,
        firstName: 'Test',
        lastName: 'Yönetici',
        birthDate: '1990-01-15',
        hideLastName: false,
        termsAccepted: true,
        privacyAccepted: true,
      },
      nextIp(),
    );
    expect(result.status).toBe(200);
    const uid = result.body.user.id;
    await first
      .post(endpoint + '/send')
      .set('Origin', origin)
      .expect(403);
    await api.db
      .sql`insert into platform_role_assignments(user_id,role) values(${uid},'super_admin')`;
    await second
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-Forwarded-For', nextIp())
      .send({ email, password })
      .expect(200);
    const mail = vi
      .spyOn(api.app.get(PasswordResetMailer), 'sendAdminCode')
      .mockResolvedValue(true);
    await first.get(panel).expect(403);
    await first.post(endpoint + '/send').expect(403);
    await first
      .post(endpoint + '/send')
      .set('Origin', origin)
      .send({ email: 'other@example.invalid' })
      .expect(201);
    expect(mail.mock.calls[0]?.[0]).toBe(email);
    const code = mail.mock.calls[0]![1];
    await first
      .post(endpoint + '/send')
      .set('Origin', origin)
      .expect(429);
    const confirm = (client: typeof first, value: string) =>
      client
        .post(endpoint + '/confirm')
        .set('Origin', origin)
        .send({ code: value });
    await confirm(second, code).expect(403);
    await confirm(first, '000000').expect(403);
    const attempts = await Promise.all([confirm(first, code), confirm(first, code)]);
    expect(attempts.map((r) => r.status).sort()).toEqual([201, 403]);
    await first.get(panel).expect(200);
    await second.get(panel).expect(403);
    await second
      .post(endpoint + '/send')
      .set('Origin', origin)
      .expect(201);
    for (let i = 0; i < 5; i++) await confirm(second, '000000').expect(i === 4 ? 429 : 403);
    await confirm(second, mail.mock.calls[1]![1]).expect(403);
    await first.post('/api/v1/auth/logout').set('Origin', origin).expect(200);
    await first.get(panel).expect(401);
  });
});
