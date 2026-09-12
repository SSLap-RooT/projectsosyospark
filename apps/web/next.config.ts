import type { NextConfig } from 'next';

const apiInternalUrl = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      { source: '/kuruluslar', destination: '/isletmeler', permanent: false },
      { source: '/kuruluslar/:slug', destination: '/isletmeler/:slug', permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiInternalUrl}/api/v1/:path*`,
      },
    ];
  },
  async headers() {
    const noStore = [{ key: 'Cache-Control', value: 'no-store' }];
    return [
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
