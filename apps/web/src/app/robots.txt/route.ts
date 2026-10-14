import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function Robots() {
  const store = await headers();
  const proto = store.get('x-forwarded-proto') ?? 'https';
  const host = store.get('x-forwarded-host') ?? store.get('host') ?? '127.0.0.1:3000';
  const site = `${proto}://${host}`.replace(/\/$/, '');
  return new Response(
    [
      `User-agent: *`,
      `Allow: /etkinlikler/`,
      `Allow: /gruplar/`,
      `Allow: /isletmeler/`,
      `Allow: /kampanyalar/`,
      `Allow: /en/events/`,
      `Allow: /en/groups/`,
      `Allow: /en/organizations/`,
      `Allow: /en/campaigns/`,
      `Allow: /de/veranstaltungen/`,
      `Allow: /de/gruppen/`,
      `Allow: /de/organisationen/`,
      `Allow: /de/kampagnen/`,
      ``,
      `Sitemap: ${site}/sitemap.xml`,
      ``,
    ].join('\n'),
    { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=3600' } },
  );
}
