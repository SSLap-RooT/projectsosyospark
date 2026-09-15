/* eslint-disable no-undef */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';

const ORIGIN = 'https://sosyospark.com';
const PATHS = ['/api/v1/auth/session', '/api/v1/admin/users?limit=1'];
const LIMIT = 2 * 1024 * 1024;
const report = (endpoint, status, evidence) => ({
  classification: 'SMOKE_INFRASTRUCTURE',
  endpoint,
  status,
  evidence,
});

export function classify(endpoint, status, headers, raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    /* Non-JSON is never success. */
  }
  if (
    headers['server']?.toLowerCase() === 'cloudflare' &&
    status === 403 &&
    data?.error_code === 1010 &&
    data?.error_name === 'browser_signature_banned'
  ) {
    return report(endpoint, status, 'browser_signature_banned');
  }
  if (headers['cf-mitigated'] === 'challenge') return report(endpoint, status, 'challenge');
  if (
    status !== 200 ||
    raw.length > LIMIT ||
    !headers['content-type']?.includes('application/json')
  ) {
    return report(endpoint, status, 'edge_response');
  }
  const valid =
    endpoint === 'session'
      ? data?.authenticated === true && data?.user?.platformRole === 'super_admin'
      : Array.isArray(data?.users) && Object.hasOwn(data, 'nextCursor');
  return valid ? null : report(endpoint, status, 'public_contract');
}

export async function run(token, browserType = chromium) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_\-.~+/=]+$/.test(token)) {
    return report('harness', 0, 'browser_unavailable');
  }
  let browser;
  try {
    // Real browser network stack; no stealth, UA spoofing, persistent profile,
    // TLS exceptions, proxy, clearance import, tracing or screenshots.
    browser = await browserType.launch({
      channel: 'chromium',
      headless: true,
      chromiumSandbox: true,
      timeout: 15000,
    });
    const context = await browser.newContext({
      serviceWorkers: 'block',
      acceptDownloads: false,
      bypassCSP: false,
    });
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const allowed =
        url.origin === ORIGIN &&
        request.method() === 'GET' &&
        ['/giris', ...PATHS].includes(url.pathname + url.search) &&
        !request.redirectedFrom();
      await (allowed ? route.continue() : route.abort());
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(15000);
    // Establish a genuine same-origin document with external resources blocked.
    // Credentials are added only after replacing the application document.
    const landing = await page.goto(`${ORIGIN}/giris`, { waitUntil: 'domcontentloaded' });
    if (
      !landing ||
      landing.status() !== 200 ||
      page.url() !== `${ORIGIN}/giris` ||
      (await landing.allHeaders())['cf-mitigated'] === 'challenge'
    ) {
      return report('edge', landing?.status() ?? 0, 'edge_response');
    }
    // Replace the document locally before injecting the credential. The origin
    // stays public HTTPS; application scripts cannot make incidental requests.
    await page.setContent(
      '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; connect-src &#39;self&#39;"><title>Smoke</title>',
    );
    await context.addCookies([
      {
        name: '__Host-sosyospark_session',
        value: token,
        domain: 'sosyospark.com',
        path: '/',
        secure: true,
        httpOnly: true,
        sameSite: 'Lax',
      },
    ]);
    for (const [index, path] of PATHS.entries()) {
      // Browser fetch, NOT Playwright APIRequestContext (a different TLS stack).
      const response = await page.evaluate(
        async ({ path, limit }) => {
          const response = await fetch(path, {
            method: 'GET',
            credentials: 'same-origin',
            redirect: 'error',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(10000),
          });
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let raw = '',
            size = 0;
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              size += value.length;
              if (size > limit) throw new Error('Response limit');
              raw += decoder.decode(value, { stream: true });
            }
            raw += decoder.decode();
          } finally {
            await reader.cancel();
          }
          return { status: response.status, headers: Object.fromEntries(response.headers), raw };
        },
        { path, limit: LIMIT },
      );
      const failure = classify(
        index === 0 ? 'session' : 'admin_users',
        response.status,
        response.headers,
        response.raw,
      );
      if (failure) return failure;
    }
    return {
      classification: 'PASS',
      endpoint: 'admin_users',
      status: 200,
      evidence: 'browser_contracts',
    };
  } catch {
    return report('harness', 0, 'browser_unavailable');
  } finally {
    await browser?.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let result;
  try {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 16384) throw new Error('Input limit');
    }
    result = await run(JSON.parse(input).token);
  } catch {
    result = report('harness', 0, 'browser_unavailable');
  }
  console.log(JSON.stringify(result));
  process.exitCode = result.classification === 'PASS' ? 0 : 1;
}
