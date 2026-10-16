import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadApiEnv } from '@sosyospark/config';
import request from 'supertest';
import sharp from 'sharp';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { registerMember } from './test-register-member.js';

const ORIGIN = 'http://127.0.0.1:3000';

describe('member cover photo', () => {
  let created: CreatedApi;
  let agent: ReturnType<typeof request.agent>;
  let userId: string;
  let png: Buffer;

  beforeAll(async () => {
    created = await createApiApp(
      loadApiEnv({
        ...process.env,
        APP_ORIGIN: ORIGIN,
        CORS_ORIGIN: ORIGIN,
        SESSION_COOKIE_SECURE: 'false',
        PASSWORD_ARGON2_MEMORY_KIB: '4096',
        PASSWORD_ARGON2_TIME_COST: '1',
      }),
    );
    await created.app.init();
    agent = request.agent(created.app.getHttpServer());
    const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
    const response = await registerMember(
      created,
      agent,
      {
        email: `cover_${suffix}@example.test`,
        username: `c_${suffix}`,
        password: 'ValidPass12',
        firstName: 'Ada',
        lastName: 'Test',
        birthDate: '1990-01-15',
        hideLastName: false,
        termsAccepted: true,
        privacyAccepted: true,
      },
      '192.0.2.231',
    );
    expect(response.status).toBe(200);
    userId = response.body.user.id;
    png = await sharp({ create: { width: 600, height: 200, channels: 3, background: '#5377c4' } })
      .png()
      .toBuffer();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await created?.app.close();
    await created?.db.close();
  });

  async function coverKey() {
    const [row] = await created.db.sql`select cover_key from user_profiles where user_id=${userId}`;
    return row!.cover_key as string | null;
  }

  function upload(body: Buffer, type = 'image/png') {
    return agent
      .post('/api/v1/profile/cover')
      .set('Origin', ORIGIN)
      .set('Content-Type', type)
      .send(body);
  }

  it('requires a session for upload and retrieval and validates origin', async () => {
    const anonymous = request(created.app.getHttpServer());
    expect(
      (
        await anonymous
          .post('/api/v1/profile/cover')
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(png)
      ).status,
    ).toBe(401);
    expect((await anonymous.get(`/api/v1/profile/cover/${userId}`)).status).toBe(401);
    expect(
      (
        await agent
          .post('/api/v1/profile/cover')
          .set('Origin', 'https://other.example')
          .set('Content-Type', 'image/png')
          .send(png)
      ).status,
    ).toBe(403);
    expect(await coverKey()).toBeNull();
  });

  it('stores and serves a cover, changes its version on replacement and removes the old object', async () => {
    const first = await upload(png);
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toContain('no-store');
    const url = first.body.user.profile.coverUrl as string;
    expect(url).toContain(`/api/v1/profile/cover/${userId}?v=`);
    const firstKey = await coverKey();
    const read = await agent.get(url);
    expect(read.status).toBe(200);
    expect(read.headers['content-type']).toContain('image/webp');
    expect(read.headers['cache-control']).toContain('private, max-age=300');
    expect(read.headers.vary).toContain('Cookie');
    expect(read.headers['x-content-type-options']).toBe('nosniff');
    expect((await sharp(read.body).metadata()).width).toBe(600);
    const second = await upload(png);
    expect(second.status).toBe(200);
    expect(second.body.user.profile.coverUrl).not.toBe(url);
    expect(await coverKey()).not.toBe(firstKey);
    await expect(created.app.get(ObjectStorageService).getObject(firstKey!)).rejects.toMatchObject({
      name: 'NoSuchKey',
    });
    const session = await agent.get('/api/v1/auth/session');
    expect(session.body.user.profile.coverUrl).toBe(second.body.user.profile.coverUrl);
  });

  it('rejects malformed, mismatched and oversized images while retaining the previous cover', async () => {
    const previous = await coverKey();
    const invalid = await upload(Buffer.from('this is not an image'));
    expect(invalid.status).toBe(415);
    expect(invalid.body.code).toBe('UPLOAD_FILE_TYPE_FORBIDDEN');
    const mismatch = await upload(png, 'image/jpeg');
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe('COVER_CONTENT_TYPE_MISMATCH');
    const oversizedPng = Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024 + 1 - png.length)]);
    expect((await upload(oversizedPng)).status).toBe(413);
    expect(await coverKey()).toBe(previous);
  });

  it('retains the current cover when object storage fails', async () => {
    const previous = await coverKey();
    const spy = vi
      .spyOn(created.app.get(ObjectStorageService), 'putObject')
      .mockRejectedValueOnce(new Error('fixture storage unavailable'));
    expect((await upload(png)).status).toBe(500);
    expect(await coverKey()).toBe(previous);
    spy.mockRestore();
  });

  it('serves a legacy cover as WebP without replacing its original or bypassing session checks', async () => {
    const previous = await coverKey();
    const storage = created.app.get(ObjectStorageService);
    const key = storage.createCoverImageKey(userId, 'png');
    await storage.putObject({ key, body: png, mimeType: 'image/png' });
    await created.db.sql`update user_profiles set cover_key=${key} where user_id=${userId}`;
    try {
      const url = `/api/v1/profile/cover/${userId}`;
      const first = await agent.get(url);
      expect(first.status).toBe(200);
      expect(first.headers['content-type']).toContain('image/webp');
      expect(first.headers['cache-control']).toContain('private, max-age=300');
      expect((await sharp(first.body).metadata()).format).toBe('webp');
      expect((await agent.get(url)).body).toEqual(first.body);
      const unauthorized = await request(created.app.getHttpServer()).get(url);
      expect(unauthorized.status).toBe(401);
      expect(unauthorized.headers['cache-control']).toContain('no-store');
      expect(await coverKey()).toBe(key);
      const original = await storage.getObject(key, { original: true });
      const chunks: Buffer[] = [];
      for await (const chunk of original.file.getStream())
        chunks.push(Buffer.from(chunk as Uint8Array));
      expect(Buffer.concat(chunks)).toEqual(png);
      expect(original.contentType).toBe('image/png');
    } finally {
      await created.db.sql`update user_profiles set cover_key=${previous} where user_id=${userId}`;
      await storage.deleteObject(key);
    }
  });
});
