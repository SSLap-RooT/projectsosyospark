import { headers } from 'next/headers';
import { publicSitemapResponseSchema } from '@sosyospark/contracts';
import { publicApiBase } from '../../features/public/public-detail-gate';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function origin(): Promise<string> {
  const store = await headers();
  const proto = store.get('x-forwarded-proto') ?? 'https';
  const host = store.get('x-forwarded-host') ?? store.get('host') ?? '127.0.0.1:3000';
  return `${proto}://${host}`.replace(/\/$/, '');
}

export default async function Sitemap() {
  const site = await origin();
  let urls: string[] = [];
  try {
    const response = await fetch(`${publicApiBase()}/sitemap`, {
      next: { revalidate: 3600 },
    });
    if (response.ok) {
      const data = publicSitemapResponseSchema.parse(await response.json());
      const push = (prefix: string, entries: Array<{ slug: string; updatedAt: string }>) => {
        for (const entry of entries) {
          urls.push(
            `<url><loc>${esc(`${site}${prefix}/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
          );
        }
      };
      push('/etkinlikler', data.events);
      push('/gruplar', data.groups);
      push('/isletmeler', data.organizations);
      push('/kampanyalar', data.campaigns);
      push('/kullanici', data.profiles);
      push('/gonderi', data.posts);
      for (const entry of data.events) {
        urls.push(
          `<url><loc>${esc(`${site}/en/events/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
        urls.push(
          `<url><loc>${esc(`${site}/de/veranstaltungen/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
      }
      for (const entry of data.groups) {
        urls.push(
          `<url><loc>${esc(`${site}/en/groups/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
        urls.push(
          `<url><loc>${esc(`${site}/de/gruppen/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
      }
      for (const entry of data.organizations) {
        urls.push(
          `<url><loc>${esc(`${site}/en/organizations/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
        urls.push(
          `<url><loc>${esc(`${site}/de/organisationen/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
      }
      for (const entry of data.campaigns) {
        urls.push(
          `<url><loc>${esc(`${site}/en/campaigns/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
        urls.push(
          `<url><loc>${esc(`${site}/de/kampagnen/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>daily</changefreq></url>`,
        );
      }
      for (const entry of data.profiles) {
        urls.push(
          `<url><loc>${esc(`${site}/en/user/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>weekly</changefreq></url>`,
        );
        urls.push(
          `<url><loc>${esc(`${site}/de/benutzer/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>weekly</changefreq></url>`,
        );
      }
      for (const entry of data.posts) {
        urls.push(
          `<url><loc>${esc(`${site}/en/posts/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>weekly</changefreq></url>`,
        );
        urls.push(
          `<url><loc>${esc(`${site}/de/beitraege/${encodeURIComponent(entry.slug)}`)}</loc><lastmod>${esc(entry.updatedAt)}</lastmod><changefreq>weekly</changefreq></url>`,
        );
      }
    }
  } catch {
    urls = [];
  }
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
    { headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600' } },
  );
}
