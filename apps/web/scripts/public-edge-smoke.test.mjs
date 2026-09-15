import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, run } from './public-edge-smoke.mjs';

const headers = { server: 'cloudflare', 'content-type': 'application/json' };
test('exact Cloudflare diagnosis, challenge and ordinary auth failures stay distinct', () => {
  const body = JSON.stringify({ error_code: 1010, error_name: 'browser_signature_banned' });
  assert.equal(classify('session', 403, headers, body).evidence, 'browser_signature_banned');
  assert.equal(classify('session', 403, {}, body).evidence, 'edge_response');
  assert.equal(classify('session', 200, { 'cf-mitigated': 'challenge' }, '').evidence, 'challenge');
  assert.equal(classify('session', 401, headers, '{}').classification, 'SMOKE_INFRASTRUCTURE');
});
test('both authenticated contracts are mandatory', () => {
  assert.equal(
    classify(
      'session',
      200,
      headers,
      JSON.stringify({ authenticated: true, user: { platformRole: 'super_admin' } }),
    ),
    null,
  );
  assert.equal(classify('admin_users', 200, headers, '{"users":[],"nextCursor":null}'), null);
  for (const body of ['{}', 'null', '<html>challenge</html>', '{"authenticated":false}']) {
    assert.ok(classify('session', 200, headers, body));
  }
  assert.ok(classify('admin_users', 200, headers, '{"users":[]}'));
  assert.ok(classify('session', 302, headers, '{}'));
  assert.ok(classify('session', 200, headers, 'x'.repeat(2 * 1024 * 1024 + 1)));
});
test('browser unavailable and invalid credential fail closed without leaking errors', async () => {
  const browser = {
    launch: async () => {
      throw new Error('private-token');
    },
  };
  assert.equal((await run('fixture', browser)).classification, 'SMOKE_INFRASTRUCTURE');
  assert.equal((await run('bad\n', browser)).classification, 'SMOKE_INFRASTRUCTURE');
});
test('real browser API orchestration uses secure ephemeral cookies and closes browser', async () => {
  let closed = false,
    routeHandler,
    launchOptions,
    cookie;
  const page = {
    setDefaultNavigationTimeout() {},
    goto: async () => ({ status: () => 200, allHeaders: async () => ({}) }),
    url: () => 'https://sosyospark.com/giris',
    setContent: async () => {},
    evaluate: async (_, { path }) => ({
      status: 200,
      headers,
      raw: path.includes('session')
        ? '{"authenticated":true,"user":{"platformRole":"super_admin"}}'
        : '{"users":[],"nextCursor":null}',
    }),
  };
  const context = {
    route: async (_, handler) => {
      routeHandler = handler;
    },
    newPage: async () => page,
    addCookies: async (cookies) => {
      cookie = cookies[0];
    },
  };
  const browserType = {
    launch: async (options) => {
      launchOptions = options;
      return {
        newContext: async () => context,
        close: async () => {
          closed = true;
        },
      };
    },
  };
  assert.equal((await run('fixture', browserType)).classification, 'PASS');
  assert.equal(launchOptions.chromiumSandbox, true);
  assert.equal(launchOptions.channel, 'chromium');
  assert.equal(cookie.secure, true);
  assert.equal(cookie.httpOnly, true);
  assert.equal(closed, true);
  for (const [url, method, redirect, allowed] of [
    ['https://sosyospark.com/api/v1/auth/session', 'GET', null, true],
    ['https://evil.example/api/v1/auth/session', 'GET', null, false],
    ['https://sosyospark.com/api/v1/auth/session', 'POST', null, false],
    ['https://sosyospark.com/api/v1/auth/session', 'GET', {}, false],
    ['https://sosyospark.com/logout', 'GET', null, false],
  ]) {
    let continued = false;
    await routeHandler({
      request: () => ({ url: () => url, method: () => method, redirectedFrom: () => redirect }),
      continue: async () => {
        continued = true;
      },
      abort: async () => {},
    });
    assert.equal(continued, allowed);
  }
});
