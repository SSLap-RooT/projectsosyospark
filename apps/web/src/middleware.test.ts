import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from './middleware';

/** A request as nginx forwards it: internal Host, public origin in proxy headers. */
function proxied(path: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(new URL(path, 'http://localhost:3000'), {
    headers: {
      host: 'localhost:3000',
      'x-forwarded-host': 'sosyospark.com',
      'x-forwarded-proto': 'https',
      ...headers,
    },
  });
}

describe('middleware locale handling', () => {
  it('strips the /tr prefix and redirects to the public host, not the internal origin', () => {
    const response = middleware(proxied('/tr'));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://sosyospark.com/');
  });

  it('keeps the rest of the path and the query string on the /tr redirect', () => {
    const response = middleware(proxied('/tr/etkinlikler?timing=active'));
    expect(response.headers.get('location')).toBe(
      'https://sosyospark.com/etkinlikler?timing=active',
    );
  });

  it('never leaks the internal origin in a redirect, even without proxy headers', () => {
    const direct = new NextRequest(new URL('/tr/gruplar', 'http://localhost:3000'), {
      headers: { host: 'sosyospark.com' },
    });
    const location = middleware(direct).headers.get('location') ?? '';
    expect(location).toBe('http://sosyospark.com/gruplar');
    expect(location).not.toContain('localhost');
  });

  it('answers an unsupported two-letter locale with 404, not 500', () => {
    for (const path of ['/es', '/fr', '/xx', '/zz']) {
      expect(middleware(proxied(path)).status).toBe(404);
    }
  });

  it('rewrites to the origin Next actually serves, not the proxied public scheme', () => {
    const response = middleware(proxied('/es'));
    const destination = response.headers.get('x-middleware-rewrite') ?? '';
    // The destination stays on the origin Next received the request on. Using
    // the forwarded `https` here made Next treat the rewrite as external and
    // fetch `https://localhost:3000`, which answered 500 instead of 404.
    expect(destination).toBe('http://localhost:3000/not-found-locale');
  });

  it('lets the supported locales through untouched', () => {
    for (const path of ['/', '/en', '/de', '/en/events', '/de/kampagnen', '/etkinlikler']) {
      const response = middleware(proxied(path));
      expect(response.status).toBe(200);
      expect(response.headers.get('x-middleware-next')).toBe('1');
      expect(response.headers.has('location')).toBe(false);
    }
  });

  it('does not treat a longer first segment as a locale', () => {
    for (const path of ['/etkinlikler', '/english', '/deneme']) {
      expect(middleware(proxied(path)).headers.get('x-middleware-next')).toBe('1');
    }
  });

  it('sets the CSP on rendered responses but not on redirects', () => {
    expect(middleware(proxied('/etkinlikler')).headers.get('content-security-policy')).toContain(
      "default-src 'self'",
    );
    expect(middleware(proxied('/tr')).headers.has('content-security-policy')).toBe(false);
  });

  it('allows the Turnstile frame, which registration cannot work without', () => {
    // `frame-src 'self'` Turnstile iframe'ini blokladığında widget jeton
    // üretemez, kayıt uçları `CAPTCHA_REQUIRED` ile reddeder ve kullanıcı
    // yalnızca genel hata mesajını görür. Bu satır o gerilemeyi yakalar.
    const csp = middleware(proxied('/kayit/isletme')).headers.get('content-security-policy') ?? '';
    const frameSrc = csp
      .split(';')
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith('frame-src'));
    expect(frameSrc).toBe("frame-src 'self' https://challenges.cloudflare.com");
  });
});

describe('middleware locale header', () => {
  /**
   * The request headers the middleware hands to the renderer. Next passes them
   * as `x-middleware-request-<name>`, listing the names in
   * `x-middleware-override-headers`; nothing else in the test can see them.
   */
  function forwardedHeaders(path: string): Headers {
    const response = middleware(proxied(path));
    const names = (response.headers.get('x-middleware-override-headers') ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    const headers = new Headers();
    for (const name of names) {
      const value = response.headers.get(`x-middleware-request-${name}`);
      if (value !== null) headers.set(name, value);
    }
    return headers;
  }

  it('marks the unprefixed document as Turkish', () => {
    expect(forwardedHeaders('/etkinlikler').get('x-locale')).toBe('tr');
    expect(forwardedHeaders('/').get('x-locale')).toBe('tr');
  });

  it('marks the prefixed documents with their own language', () => {
    expect(forwardedHeaders('/en/events').get('x-locale')).toBe('en');
    expect(forwardedHeaders('/de/kampagnen').get('x-locale')).toBe('de');
  });

  it('falls back to Turkish for an unsupported prefix, which serves the Turkish 404', () => {
    expect(forwardedHeaders('/es').get('x-locale')).toBe('tr');
  });
});
