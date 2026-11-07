import { expect } from 'vitest';
import type request from 'supertest';
import type { CreatedApi } from '../create-app.js';
import { nextDefaultTestIp } from './test-client-ip.js';

/**
 * Create a verified, signed-in member fixture without bypassing session authentication.
 *
 * `ip` verilmezse her çağrı **yeni** bir test IP'si alır. Sabit bir varsayılan
 * IP kullanmak, paketin tamamının tek bir hız sınırı kovasını paylaşmasına ve
 * kayıt sayısı arttıkça ilgisiz testlerin 429 almasına yol açıyordu; ayrıntı
 * `test-client-ip.ts`.
 */
export async function registerMember(
  created: CreatedApi,
  agent: ReturnType<typeof request.agent>,
  body: { email: string; password: string; [key: string]: unknown },
  ip: string = nextDefaultTestIp(),
): Promise<request.Response> {
  const registered = await agent
    .post('/api/v1/auth/register')
    .set('Origin', 'http://127.0.0.1:3000')
    .set('X-Forwarded-For', ip)
    .send({ phone: '+905551112233', ...body });
  if (registered.status !== 201) return registered;
  expect(registered.body).toEqual({ ok: true, verificationRequired: true });
  // Kayıt 201 döndüyse satır gerçekten yazılmış olmalı. 0 satır güncellenirse
  // aşağıdaki giriş 401 verir ve hata "e-posta doğrulanmadı" gibi görünür;
  // oysa asıl sorun kaydın hiç yazılmamış olmasıdır. Bu yüzden burada durulur.
  const verified = await created.db.sql<{ id: string }[]>`
    update users set email_verified_at = now() where normalized_email = lower(${body.email})
    returning id
  `;
  expect(verified.length, `register 201 döndü ama "${body.email}" için satır yok`).toBe(1);
  const loggedIn = await agent
    .post('/api/v1/auth/login')
    .set('Origin', 'http://127.0.0.1:3000')
    .set('X-Forwarded-For', ip)
    .send({ email: body.email, password: body.password });
  expect(loggedIn.status).toBe(200);
  return loggedIn;
}
