import { NextResponse, type NextRequest } from 'next/server';

const TWO_LETTER = /^\/([a-z]{2})(\/|$)/;

/** The document languages this app renders. Turkish is unprefixed. */
type Locale = 'tr' | 'en' | 'de';

/**
 * Cloudflare Turnstile'ın iframe ve siteverify kaynağı.
 *
 * Kayıt formları görünmez Turnstile widget'ını basar ve widget kendi
 * kaynağından bir iframe açar; politika bu kaynağa izin vermezse iframe
 * bloklanır ve kayıt hiç çalışmaz. `turnstile-widget.tsx` ile aynı kaynak.
 */
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

/**
 * A per-request value that a page can only learn from the request it is
 * rendering, so an injected string cannot carry it.
 */
function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Next reads the nonce back out of the `content-security-policy` *request*
 * header and stamps it on the inline scripts it generates itself (the RSC
 * flight payload), so the policy has to travel on the request as well as on
 * the response. Our own inline theme bootstrap reads the same value from the
 * `x-nonce` request header in the root layout.
 *
 * `style-src` keeps `'unsafe-inline'` on purpose: the app styles many
 * elements through the `style` attribute, and a nonce does not cover
 * attributes.
 */
function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV !== 'production';
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  const connectSrc = ["'self'"];
  if (isDev) {
    // React Refresh evaluates generated code and the HMR client opens a socket.
    scriptSrc.push("'unsafe-eval'");
    connectSrc.push('ws:', 'wss:');
  }

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    // `blob:` covers the local previews built with URL.createObjectURL.
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(' ')}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    // Turnstile (`turnstile-widget.tsx`) çalışmak için kendi kaynağından bir
    // iframe açar; `frame-src 'self'` bu iframe'i bloklar. Bloklandığında
    // widget jeton üretemez ve kayıt uçları `CAPTCHA_REQUIRED` ile reddedilir,
    // yani kayıt tamamen çalışmaz. Betik `script-src` üzerinden
    // `'strict-dynamic'` ile yükleniyor; `connect-src` gerekmiyor çünkü jeton
    // iframe içinde üretilip `postMessage` ile geri geliyor.
    `frame-src 'self' ${TURNSTILE_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/**
 * Carries the nonce on the request (for the renderer) and the policy on the response.
 *
 * `x-locale` travels the same way: the document has to declare the language it
 * is actually written in, and only the routing layer knows it. The root layout
 * reads it for `<html lang>`.
 */
function withCsp(request: NextRequest, locale: Locale): { requestHeaders: Headers; csp: string } {
  const nonce = createNonce();
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('x-locale', locale);
  requestHeaders.set('content-security-policy', csp);
  return { requestHeaders, csp };
}

/**
 * Public origin of the request, for URLs a browser will follow.
 *
 * `request.nextUrl` carries the host the Next server believes it is serving,
 * which behind nginx is the internal origin (`localhost:3000`). Building a
 * redirect from it sent `/tr` to `https://localhost:3000/`. The proxy headers
 * nginx sets are the only trustworthy source here; the raw `host` header is
 * the fallback for origin-direct requests in development.
 */
function publicOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = forwardedHost ?? request.headers.get('host') ?? request.nextUrl.host;
  const forwardedProto = request.headers.get('x-forwarded-proto');
  // Behind the proxy the browser-facing scheme is the forwarded one; without it
  // a production request would otherwise be rewritten to plain http.
  const proto = forwardedProto ?? request.nextUrl.protocol.replace(':', '');
  return `${proto}://${host}`;
}

/**
 * Invalid locale prefixes (2-letter, not en/de) are rejected.
 * `/tr/...` redirects to the default Turkish URL without prefix.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = TWO_LETTER.exec(pathname);
  // An unsupported prefix falls back to the 404 page, which is Turkish.
  const locale: Locale = match?.[1] === 'en' || match?.[1] === 'de' ? match[1] : 'tr';
  const { requestHeaders, csp } = withCsp(request, locale);

  let response: NextResponse;

  if (!match) {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  } else if (match[1] === 'en' || match[1] === 'de') {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  } else if (match[1] === 'tr') {
    const target = new URL(
      `${pathname.replace(/^\/tr(?=\/|$)/, '') || '/'}${request.nextUrl.search}`,
      publicOrigin(request),
    );
    response = NextResponse.redirect(target);
  } else {
    // Two-letter segment that is not a supported locale → not found.
    //
    // The rewrite destination has to be absolute, and it has to share the
    // origin Next actually serves this request from. `nextUrl` is not that
    // origin: it is rebuilt from `x-forwarded-proto`, so behind the proxy it
    // claims `https://localhost:3000` while the server listens on plain HTTP.
    // Next sees the differing scheme, treats the rewrite as external, and
    // fetches its own origin over HTTPS — which is what turned these requests
    // into 500s. `request.url` keeps the origin Next received, so the rewrite
    // stays internal and its header carries only the relative path.
    const target = new URL(`/not-found-locale${request.nextUrl.search}`, request.url);
    response = NextResponse.rewrite(target, { request: { headers: requestHeaders }, status: 404 });
  }

  // The redirect branch renders nothing, so it gets no policy to enforce.
  if (response.status !== 307 && response.status !== 308) {
    response.headers.set('Content-Security-Policy', csp);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest).*)'],
};
