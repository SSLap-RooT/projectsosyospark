import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkedSvg, mediaRequest, streamMedia } from '../src/media-request.ts';

const origin = 'https://sosyospark.com';
const session = { cookieName: '__Host-sosyospark_session', token: 'fixture-session' };
test('profile, feed, story, group and business media use the authenticated API origin', () => {
  for (const path of [
    '/profile/avatar/member',
    '/profile/cover/member',
    '/posts/post/media/photo',
    '/stories/story/media/video',
    '/groups/group/media/cover',
    '/organizations/place/media/logo',
    '/showcase/items/item/images/photo',
  ]) {
    const request = mediaRequest(origin, `/api/v1${path}?v=123`, session);
    assert.equal(request.url, `${origin}/api/v1${path}?v=123`);
    assert.equal(request.headers.Cookie, '__Host-sosyospark_session=fixture-session');
    assert.equal(request.headers.Origin, origin);
  }
});
test('external HTTPS and public static assets never receive the session cookie', () => {
  for (const path of [
    'https://cdn.example/photo.webp',
    '//cdn.example/api/v1/photo',
    '/default-event-cover.svg',
    'https://sosyospark.com.attacker.example/api/v1/photo',
    '/api/v1/../../../public.webp',
  ])
    assert.deepEqual(mediaRequest(origin, path, session).headers, {});
});
test('public API preview images load before login and never receive an account cookie', () => {
  for (const path of [
    '/api/v1/public/events/preview/cover',
    '/api/v1/public/groups/preview/avatar',
    '/api/v1/public/organizations/preview/media/logo',
    '/api/v1/public/profiles/preview/avatar',
    '/api/v1/public/posts/preview/media/photo',
  ]) {
    for (const viewer of [null, session]) {
      const request = mediaRequest(origin, path, viewer);
      assert.equal(request.url, origin + path);
      assert.deepEqual(request.headers, {});
    }
  }
  assert.throws(() => mediaRequest(origin, '/api/v1/publicity/photo', null));
});
test('invalid sessions and non-HTTPS/file/data/userinfo media URLs are refused', () => {
  for (const path of [
    'file:///private',
    'content://media/private',
    'data:image/png;base64,AA',
    'http://sosyospark.com/api/v1/photo',
    'https://user:password@example.com/photo',
    'javascript:alert(1)',
  ])
    assert.throws(() => mediaRequest(origin, path, session));
  assert.throws(() => mediaRequest(origin, '/api/v1/photo', null));
  for (const token of ['bad\r\nheader', 'bad;cookie', ''])
    assert.throws(() => mediaRequest(origin, '/api/v1/photo', { ...session, token }));
  assert.throws(() => mediaRequest('http://sosyospark.com', '/photo', session));
});

test('streaming media preserves byte ordering and forbids redirects and ambient cookies', async () => {
  const bytes: number[] = [];
  let call: RequestInit | undefined;
  const type = await streamMedia({
    origin,
    value: '/api/v1/profile/avatar/a',
    session,
    kind: 'image',
    signal: new AbortController().signal,
    transport: (async (_url, init) => {
      call = init;
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array([1, 2]));
            controller.enqueue(new Uint8Array([3, 4]));
            controller.close();
          },
        }),
        { headers: { 'Content-Type': 'image/webp' } },
      );
    }) as typeof fetch,
    write: async (chunk) => {
      await Promise.resolve();
      bytes.push(...chunk);
    },
  });
  assert.deepEqual(bytes, [1, 2, 3, 4]);
  assert.equal(type, 'image/webp');
  assert.equal(call?.redirect, 'error');
  assert.equal(call?.credentials, 'omit');
  assert.equal(call?.cache, 'no-store');
});
test('401/403, redirects, HTML and wrong media types never reach the file sink', async () => {
  for (const response of [
    new Response('private', { status: 401 }),
    new Response('private', { status: 403 }),
    new Response('', { status: 302, headers: { Location: 'https://attacker.example' } }),
    new Response('<html>login</html>', { headers: { 'Content-Type': 'text/html' } }),
    new Response('video', { headers: { 'Content-Type': 'video/mp4' } }),
  ]) {
    let writes = 0;
    await assert.rejects(() =>
      streamMedia({
        origin,
        value: '/api/v1/photo',
        session,
        kind: 'image',
        signal: new AbortController().signal,
        transport: (async () => response) as typeof fetch,
        write: async () => {
          writes++;
        },
      }),
    );
    assert.equal(writes, 0);
  }
});
test('size limits apply even without Content-Length and cancel the upstream stream', async () => {
  let canceled = false,
    writes = 0;
  await assert.rejects(
    () =>
      streamMedia({
        origin,
        value: '/api/v1/photo',
        session,
        kind: 'image',
        signal: new AbortController().signal,
        transport: (async () =>
          new Response(
            new ReadableStream({
              pull(controller) {
                controller.enqueue(new Uint8Array(1024 * 1024));
              },
              cancel() {
                canceled = true;
              },
            }),
            { headers: { 'Content-Type': 'image/png' } },
          )) as typeof fetch,
        write: async () => {
          writes++;
        },
      }),
    /too large/,
  );
  assert.equal(writes, 20);
  assert.equal(canceled, true);
});
test('aborting an old account request prevents further media writes', async () => {
  const controller = new AbortController();
  let writes = 0;
  await assert.rejects(() =>
    streamMedia({
      origin,
      value: '/api/v1/photo',
      session,
      kind: 'image',
      signal: controller.signal,
      transport: (async () =>
        new Response(
          new ReadableStream({
            start(stream) {
              stream.enqueue(new Uint8Array([1]));
              controller.abort();
              stream.close();
            },
          }),
          { headers: { 'Content-Type': 'image/jpeg' } },
        )) as typeof fetch,
      write: async () => {
        writes++;
      },
    }),
  );
  assert.equal(writes, 0);
  assert.notEqual(
    mediaRequest(origin, '/api/v1/photo', { ...session, token: 'new-account' }).headers.Cookie,
    mediaRequest(origin, '/api/v1/photo', session).headers.Cookie,
  );
});
test('the actual web default cover and internal SVG references render without external loads', () => {
  const cover = readFileSync(new URL('../assets/default-event-cover.svg', import.meta.url), 'utf8');
  assert.equal(checkedSvg(cover), cover);
  assert.doesNotThrow(() =>
    checkedSvg('<svg><use href="#mark"/><rect fill="url(#gradient)"/></svg>'),
  );
  for (const svg of [
    '<svg><image href="https://attacker.example/a"/></svg>',
    '<svg><script>bad</script></svg>',
    '<!DOCTYPE svg [<!ENTITY a SYSTEM "file:///private">]><svg/>',
    '<svg><style>@import "https://attacker.example"</style></svg>',
    '<svg><rect fill="url(https://attacker.example/a)"/></svg>',
  ])
    assert.throws(() => checkedSvg(svg));
});

test('shared passport portraits and badge icons are anonymous, with an exact route boundary', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  for (const path of [
    `/api/v1/passport/share/${id}/avatar`,
    `/api/v1/passport/share/${id}/badges/member/icon?v=abc`,
  ]) {
    for (const viewer of [null, session])
      assert.deepEqual(mediaRequest(origin, path, viewer).headers, {});
  }
  for (const path of [
    '/api/v1/passport/me/avatar',
    `/api/v1/passport/share/${id}/private`,
    '/api/v1/passport/share/not-a-uuid/avatar',
  ])
    assert.throws(() => mediaRequest(origin, path, null));
});
