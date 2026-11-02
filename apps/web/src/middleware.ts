import { NextResponse, type NextRequest } from 'next/server';

const TWO_LETTER = /^\/([a-z]{2})(\/|$)/;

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
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Carries the nonce on the request (for the renderer) and the policy on the response. */
function withCsp(request: NextRequest): { requestHeaders: Headers; csp: string } {
  const nonce = createNonce();
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);
  return { requestHeaders, csp };
}

/**
 * Invalid locale prefixes (2-letter, not en/de) are rejected.
 * `/tr/...` redirects to the default Turkish URL without prefix.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = TWO_LETTER.exec(pathname);
  const { requestHeaders, csp } = withCsp(request);

  let response: NextResponse;

  if (!match) {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  } else if (match[1] === 'en' || match[1] === 'de') {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  } else if (match[1] === 'tr') {
    const url = request.nextUrl.clone();
    url.pathname = pathname.replace(/^\/tr(?=\/|$)/, '') || '/';
    response = NextResponse.redirect(url);
  } else {
    // Two-letter segment that is not a supported locale → not found.
    // Rewrite tek başına 200 döndürürdü (soft 404); durum kodunu açıkça 404 veriyoruz.
    const url = request.nextUrl.clone();
    url.pathname = '/not-found-locale';
    response = NextResponse.rewrite(url, { request: { headers: requestHeaders }, status: 404 });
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
