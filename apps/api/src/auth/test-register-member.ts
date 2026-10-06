import { expect } from 'vitest';
import type request from 'supertest';
import type { CreatedApi } from '../create-app.js';

/** Create a verified, signed-in member fixture without bypassing session authentication. */
export async function registerMember(
  created: CreatedApi,
  agent: ReturnType<typeof request.agent>,
  body: { email: string; password: string; [key: string]: unknown },
  ip = '192.0.2.200',
): Promise<request.Response> {
  const registered = await agent
    .post('/api/v1/auth/register')
    .set('Origin', 'http://127.0.0.1:3000')
    .set('X-Forwarded-For', ip)
    .send({ phone: '+905551112233', ...body });
  if (registered.status !== 201) return registered;
  expect(registered.body).toEqual({ ok: true, verificationRequired: true });
  await created.db.sql`
    update users set email_verified_at = now() where normalized_email = lower(${body.email})
  `;
  const loggedIn = await agent
    .post('/api/v1/auth/login')
    .set('Origin', 'http://127.0.0.1:3000')
    .set('X-Forwarded-For', ip)
    .send({ email: body.email, password: body.password });
  expect(loggedIn.status).toBe(200);
  return loggedIn;
}
