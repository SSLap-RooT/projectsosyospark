import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { AuthService } from './auth.service.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { createTestIpAllocator } from './test-client-ip.js';

const ORIGIN = 'http://127.0.0.1:3000';
// Dosyaya ait IP bloğu; gerekçe `test-client-ip.ts`.
const nextIp = createTestIpAllocator(11);

function registerBody(username: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return {
    email: `registration_protection_${id}@example.com`,
    phone: '+905551112233',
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

describe('registration username protection and welcome notification', () => {
  let created: CreatedApi;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      APP_ORIGIN: ORIGIN,
      CORS_ORIGIN: ORIGIN,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '100',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '100',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '100',
    });
    created = await createApiApp(env);
    await created.app.init();
    vi.spyOn(created.app.get(PasswordResetMailer), 'sendEmailVerification').mockResolvedValue(true);
  });

  afterAll(async () => {
    await created?.app.close();
    await created?.db.close();
  });

  it.each([
    'admin',
    'ADMIN',
    ' admin ',
    'yönetici',
    'YÖNETİCİ',
    'yonetici',
    'moderatör',
    'MODERATOR',
  ])('rejects reserved username %j at the API boundary', async (username) => {
    const response = await request(created.app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextIp())
      .send(registerBody(username));

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
    expect(response.body.fieldErrors.username).toContain('USERNAME_RESERVED');
  });

  it('persists one unread welcome notification and exposes it through list/count/read flows', async () => {
    const username = `allowed_${Date.now().toString(36)}`.slice(0, 32);
    const body = registerBody(username);
    const agent = request.agent(created.app.getHttpServer());
    const registered = await agent
      .post('/api/v1/auth/register')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextIp())
      .send(body);
    expect(registered.status).toBe(201);

    const [account] = await created.db.sql<{ id: string }[]>`
      select id from users where normalized_email = lower(${body.email}) limit 1
    `;
    expect(account?.id).toBeTruthy();
    const userId = account!.id;

    const auth = created.app.get(AuthService);
    await auth.ensureWelcomeSystemNotification({
      userId,
      body: 'A duplicate lifecycle call must reuse the existing welcome message.',
      ctaLabel: 'Akışa git',
      ctaPath: '/',
    });

    const [counts] = await created.db.sql<
      { message_count: number; notification_count: number; unread_count: number }[]
    >`
      select
        (select count(*)::int from system_messages
          where recipient_user_id = ${userId} and template_key = 'welcome') as message_count,
        (select count(*)::int from notifications
          where recipient_user_id = ${userId} and dedupe_key = 'system-message:welcome') as notification_count,
        (select count(*)::int from notifications
          where recipient_user_id = ${userId} and read_at is null) as unread_count
    `;
    expect(counts).toEqual({ message_count: 1, notification_count: 1, unread_count: 1 });

    await created.db.sql`
      update users set email_verified_at = now() where id = ${userId}
    `;
    const login = await agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('X-Forwarded-For', nextIp())
      .send({ email: body.email, password: body.password });
    expect(login.status).toBe(200);

    const listed = await agent.get('/api/v1/notifications');
    expect(listed.status).toBe(200);
    const welcome = listed.body.notifications.find(
      (item: { type: string }) => item.type === 'system_message',
    );
    expect(welcome).toMatchObject({
      type: 'system_message',
      entityType: 'system_message',
      readAt: null,
      metadata: {
        subject: "SosyoSpark'a hoş geldiniz",
      },
    });
    expect(welcome.metadata.body).toContain('Hesabınız oluşturuldu');

    const unread = await agent.get('/api/v1/notifications/unread-count');
    expect(unread.body.unreadCount).toBe(1);

    const read = await agent
      .post(`/api/v1/notifications/${welcome.publicId}/read`)
      .set('Origin', ORIGIN);
    expect(read.status).toBe(200);
    expect((await agent.get('/api/v1/notifications/unread-count')).body.unreadCount).toBe(0);

    await created.db.sql`
      insert into notifications (
        recipient_user_id, type, title_key, message_key, metadata_json, dedupe_key
      ) values (
        ${userId}, 'event_update', 'notifications.event_update.title',
        'notifications.event_update.message', '{}'::jsonb, 'registration-test:event-update'
      )
    `;
    const withExistingType = await agent.get('/api/v1/notifications');
    expect(
      withExistingType.body.notifications.some(
        (item: { type: string }) => item.type === 'event_update',
      ),
    ).toBe(true);
  });

  it('applies the same reserved-name rule to profile username changes', async () => {
    const username = `profile_${Date.now().toString(36)}`.slice(0, 32);
    const body = registerBody(username);
    const agent = request.agent(created.app.getHttpServer());
    expect(
      (
        await agent
          .post('/api/v1/auth/register')
          .set('Origin', ORIGIN)
          .set('X-Forwarded-For', nextIp())
          .send(body)
      ).status,
    ).toBe(201);
    await created.db.sql`
      update users set email_verified_at = now() where normalized_email = lower(${body.email})
    `;
    expect(
      (
        await agent
          .post('/api/v1/auth/login')
          .set('Origin', ORIGIN)
          .set('X-Forwarded-For', nextIp())
          .send({ email: body.email, password: body.password })
      ).status,
    ).toBe(200);

    const response = await agent
      .patch('/api/v1/profile/me')
      .set('Origin', ORIGIN)
      .send({ username: 'support' });
    expect(response.status).toBe(400);
    expect(response.body.fieldErrors.username).toContain('USERNAME_RESERVED');
  });
});
