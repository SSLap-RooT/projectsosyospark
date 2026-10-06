import { expect } from 'vitest';
import type request from 'supertest';
import type { CreatedApi } from '../create-app.js';

/** Verified operator fixture. Email lifecycle itself is covered by auth integration tests. */
export async function registerOperator(
  created: CreatedApi,
  agent: ReturnType<typeof request.agent>,
  kind: 'business' | 'institution',
  body: { email: string; password: string; [key: string]: unknown },
): Promise<request.Response> {
  const registered = await agent
    .post(`/api/v1/auth/register/${kind}`)
    .set('Origin', 'http://127.0.0.1:3000')
    .send({ phone: '+905551112233', ...body });
  expect(registered.status).toBe(201);
  expect(registered.body).toEqual({ ok: true, verificationRequired: true });
  await created.db
    .sql`update users set email_verified_at = now() where normalized_email = lower(${body.email})`;
  const login = await agent
    .post('/api/v1/auth/login')
    .set('Origin', 'http://127.0.0.1:3000')
    .send({ email: body.email, password: body.password });
  expect(login.status).toBe(200);
  return login;
}
