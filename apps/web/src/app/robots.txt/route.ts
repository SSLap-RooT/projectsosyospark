import { siteOrigin } from '../../features/public/site-origin';

export const dynamic = 'force-dynamic';

/*
 * Only the public surfaces are meant for search engines: the homepage, entity
 * detail pages, member profiles and the legal/about pages. Session-scoped areas
 * stay out so crawl budget is not spent on pages that redirect to the login
 * screen.
 */
export async function GET() {
  const site = await siteOrigin();
  return new Response(
    [
      `User-agent: *`,
      `Allow: /$`,
      `Allow: /etkinlikler/`,
      `Allow: /gruplar/`,
      `Allow: /isletmeler/`,
      `Allow: /kampanyalar/`,
      `Allow: /kullanici/`,
      `Allow: /gonderi/`,
      `Allow: /haberler`,
      `Allow: /hakkimizda`,
      `Allow: /yardim`,
      `Allow: /gizlilik`,
      `Allow: /hesap-silme`,
      `Allow: /cocuk-guvenligi`,
      `Allow: /cerez-politikasi`,
      `Allow: /mesafeli-satis-sozlesmesi`,
      `Allow: /teslimat-ve-iade`,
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
      `Disallow: /pwa-acilis`,
      `Disallow: /nobetci-eczaneler/veri`,
      ``,
      `Sitemap: ${site}/sitemap.xml`,
      `Sitemap: ${site}/news-archive-sitemap.xml`,
      `Sitemap: ${site}/news-sitemap.xml`,
      ``,
    ].join('\n'),
    {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  );
}
