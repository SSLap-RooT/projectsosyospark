import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

/*
 * Only the public preview surfaces are meant for search engines: entity detail
 * pages and member profiles. Session-scoped areas stay out so crawl budget is
 * not spent on pages that redirect to the login screen.
 */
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
      `Allow: /kullanici/`,
      `Allow: /gonderi/`,
      `Allow: /en/events/`,
      `Allow: /en/groups/`,
      `Allow: /en/organizations/`,
      `Allow: /en/campaigns/`,
      `Allow: /en/user/`,
      `Allow: /en/posts/`,
      `Allow: /de/veranstaltungen/`,
      `Allow: /de/gruppen/`,
      `Allow: /de/organisationen/`,
      `Allow: /de/kampagnen/`,
      `Allow: /de/benutzer/`,
      `Allow: /de/beitraege/`,
      ``,
      `Disallow: /giris`,
      `Disallow: /kayit`,
      `Disallow: /sifremi-unuttum`,
      `Disallow: /sifre-sifirla`,
      `Disallow: /eposta-dogrula`,
      `Disallow: /mesajlar`,
      `Disallow: /bildirimler`,
      `Disallow: /cuzdan`,
      `Disallow: /ayarlar`,
      `Disallow: /hesap`,
      `Disallow: /profil`,
      `Disallow: /arkadaslar`,
      `Disallow: /arkadaslik-istekleri`,
      `Disallow: /kaydedilenler`,
      `Disallow: /takip-ettiklerim`,
      `Disallow: /takvimim`,
      `Disallow: /etkinliklerim`,
      `Disallow: /biletlerim`,
      `Disallow: /tekliflerim`,
      `Disallow: /gruplarim`,
      `Disallow: /kuruluslarim`,
      `Disallow: /onboarding`,
      `Disallow: /isletme-paneli`,
      `Disallow: /kurum-paneli`,
      `Disallow: /yonetim`,
      `Disallow: /offline`,
      ``,
      `Sitemap: ${site}/sitemap.xml`,
      ``,
    ].join('\n'),
    { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=3600' } },
  );
}
