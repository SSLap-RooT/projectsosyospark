import type { NextConfig } from 'next';

const apiInternalUrl = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      // One host for the whole site. Both hosts serve identical HTML today, which
      // is a duplicate-content split; the canonical already points at the apex,
      // and this makes the redirect agree with it.
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.sosyospark.com' }],
        destination: 'https://sosyospark.com/:path*',
        permanent: true,
      },
      { source: '/kuruluslar', destination: '/isletmeler', permanent: false },
      { source: '/kuruluslar/:slug', destination: '/isletmeler/:slug', permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/news-archive-sitemap-:month(\\d{4}-\\d{2})-:page(\\d+)\\.xml',
        destination: '/news-archive-sitemap/:month/:page.xml',
      },
      {
        source: '/api/v1/:path*',
        destination: `${apiInternalUrl}/api/v1/:path*`,
      },
    ];
  },
  async headers() {
    const noStore = [{ key: 'Cache-Control', value: 'no-store' }];

    // Baseline security headers. `DENY` for framing because nothing in this app
    // is meant to be embedded; HSTS is safe because the site is HTTPS-only at the
    // edge. CSP is deliberately absent: the app still relies on Next's inline
    // bootstrap script, and a wrong policy would break it silently.
    const security = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(self), payment=(self)',
      },
    ];

    return [
      { source: '/:path*', headers: security },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [{ key: 'Content-Type', value: 'application/manifest+json' }],
      },
      { source: '/profil', headers: noStore },
      { source: '/profil/:path*', headers: noStore },
      { source: '/ayarlar/:path*', headers: noStore },
      { source: '/onboarding/:path*', headers: noStore },
      { source: '/en/profile', headers: noStore },
      { source: '/en/profile/:path*', headers: noStore },
      { source: '/en/settings/:path*', headers: noStore },
      { source: '/en/onboarding/:path*', headers: noStore },
      { source: '/de/profil', headers: noStore },
      { source: '/de/profil/:path*', headers: noStore },
      { source: '/de/einstellungen/:path*', headers: noStore },
      { source: '/de/onboarding/:path*', headers: noStore },
    ];
  },
};

export default nextConfig;
