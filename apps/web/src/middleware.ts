import { NextResponse, type NextRequest } from 'next/server';

const TWO_LETTER = /^\/([a-z]{2})(\/|$)/;

/**
 * Invalid locale prefixes (2-letter, not en/de) are rejected.
 * `/tr/...` redirects to the default Turkish URL without prefix.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = TWO_LETTER.exec(pathname);
  if (!match) {
    return NextResponse.next();
  }

  const code = match[1];
  if (code === 'en' || code === 'de') {
    return NextResponse.next();
  }

  if (code === 'tr') {
    const url = request.nextUrl.clone();
    url.pathname = pathname.replace(/^\/tr(?=\/|$)/, '') || '/';
    return NextResponse.redirect(url);
  }

  // Two-letter segment that is not a supported locale → not found.
  // Rewrite tek başına 200 döndürürdü (soft 404); durum kodunu açıkça 404 veriyoruz.
  const url = request.nextUrl.clone();
  url.pathname = '/not-found-locale';
  return NextResponse.rewrite(url, { status: 404 });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest).*)'],
};
