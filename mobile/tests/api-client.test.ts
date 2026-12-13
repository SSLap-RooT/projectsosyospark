import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, createApiClient, errorMessage } from '../src/api-client.ts';
import { pushRoute } from '../src/push-route.ts';

test('credentials remain on the configured API and unsafe destinations are refused', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = createApiClient({
    origin: 'https://sosyospark.com',
    getSession: async () => ({ cookieName: '__Host-sosyospark_session', token: 'opaque-token' }),
    onUnauthorized: async () => {},
    transport: (async (url, init) => {
      calls.push({ url: String(url), init: init! });
      return Response.json({ ok: true });
    }) as typeof fetch,
  });
  await request('/api/v1/friends');
  assert.equal(
    (calls[0]!.init.headers as Record<string, string>).Cookie,
    '__Host-sosyospark_session=opaque-token',
  );
  assert.equal(calls[0]!.init.redirect, 'error');
  for (const path of [
    'https://attacker.example/api/v1/friends',
    '/api/v1/../../../private',
    '//attacker.example/api/v1/friends',
  ])
    await assert.rejects(() => request(path));
  assert.equal(calls.length, 1);
});
test('401 expires a session and a private error body never becomes user text', async () => {
  let cleared = false;
  const request = createApiClient({
    origin: 'https://sosyospark.com',
    getSession: async () => ({ cookieName: '__Host-sosyospark_session', token: 'opaque' }),
    onUnauthorized: async () => {
      cleared = true;
    },
    transport: (async () =>
      Response.json({ code: 'UNAUTHORIZED', private: 'SECRET' }, { status: 401 })) as typeof fetch,
  });
  await assert.rejects(
    () => request('/api/v1/auth/session'),
    (error: Error) => !String(error).includes('SECRET'),
  );
  assert.equal(cleared, true);
});
test('notification taps select local screens and never open arbitrary links', () => {
  assert.deepEqual(
    pushRoute({ url: 'https://attacker.example', conversationId: '../admin', kind: 'message' }),
    { name: 'notifications' },
  );
  assert.deepEqual(
    pushRoute({ kind: 'message', conversationId: 'e001b61f-190a-4621-b981-7962b3b04000' }),
    { name: 'conversation', id: 'e001b61f-190a-4621-b981-7962b3b04000' },
  );
});

test('notifications without a data payload open notification history', () => {
  assert.deepEqual(pushRoute(), { name: 'notifications' });
  assert.deepEqual(pushRoute(undefined), { name: 'notifications' });
  assert.deepEqual(pushRoute(null), { name: 'notifications' });
  assert.deepEqual(pushRoute({}), { name: 'notifications' });
});

test('a missing mobile login service is distinct from invalid credentials and other missing resources', async () => {
  const request = createApiClient({
    origin: 'https://sosyospark.com',
    getSession: async () => null,
    onUnauthorized: async () => {},
    transport: (async () =>
      Response.json({ code: 'NOT_FOUND', private: 'SECRET' }, { status: 404 })) as typeof fetch,
  });
  await assert.rejects(
    () => request('/api/v1/mobile/login', { method: 'POST', body: {} }),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'MOBILE_API_UNAVAILABLE');
      assert.match(errorMessage(error), /Mobil giriş hizmeti/);
      assert.doesNotMatch(errorMessage(error), /şifre|bilgilerini|SECRET/i);
      return true;
    },
  );
  await assert.rejects(
    () => request('/api/v1/posts/missing'),
    (error: unknown) => error instanceof ApiError && error.code === 'NOT_FOUND',
  );
});

test('invalid login credentials and server failures have appropriate messages', () => {
  assert.equal(
    errorMessage(new ApiError('INVALID_CREDENTIALS', 401)),
    'E-posta veya şifre hatalı.',
  );
  assert.match(errorMessage(new ApiError('UNAUTHORIZED', 401)), /Oturumun sona erdi/);
  assert.doesNotMatch(errorMessage(new ApiError('REQUEST_FAILED', 503)), /şifre|bilgilerini/i);
});

test('media uploads preserve raw content and use the same destination and credential protections', async () => {
  const blob = new Blob(['photo'], { type: 'image/jpeg' });
  const calls: RequestInit[] = [];
  const request = createApiClient({
    origin: 'https://sosyospark.com',
    getSession: async () => ({ cookieName: '__Host-sosyospark_session', token: 'opaque' }),
    onUnauthorized: async () => {},
    transport: (async (_url, init) => {
      calls.push(init!);
      return Response.json({ ok: true });
    }) as typeof fetch,
  });
  await request('/api/v1/profile/avatar', {
    method: 'POST',
    upload: { body: blob, contentType: 'image/jpeg', filename: 'profil fotoğrafı.jpg' },
  });
  assert.equal(calls[0]!.body, blob);
  assert.equal(calls[0]!.redirect, 'error');
  const headers = calls[0]!.headers as Record<string, string>;
  assert.equal(headers['Content-Type'], 'image/jpeg');
  assert.equal(headers['X-Upload-Filename'], encodeURIComponent('profil fotoğrafı.jpg'));
  assert.equal(headers.Cookie, '__Host-sosyospark_session=opaque');
  for (const change of [
    { contentType: 'image/jpeg\r\nCookie: secret' },
    { filename: 'bad\r\nname.jpg' },
  ])
    await assert.rejects(() =>
      request('/api/v1/profile/avatar', {
        method: 'POST',
        upload: { body: blob, contentType: 'image/jpeg', filename: 'photo.jpg', ...change },
      }),
    );
  await assert.rejects(() =>
    request('https://attacker.example/api/v1/profile/avatar', {
      method: 'POST',
      upload: { body: blob, contentType: 'image/jpeg', filename: 'photo.jpg' },
    }),
  );
  assert.equal(calls.length, 1);
});

test('opens only incoming requests, including when a stale push has no valid id', () => {
  const requestId = '52450011-5c0e-4395-a775-c0600e79205a';
  assert.deepEqual(pushRoute({ kind: 'friend_request', requestId }), {
    name: 'friends',
    incoming: true,
    requestId,
  });
  assert.deepEqual(pushRoute({ kind: 'friend_request', requestId: 'https://example.org' }), {
    name: 'friends',
    incoming: true,
    requestId: undefined,
  });
});
