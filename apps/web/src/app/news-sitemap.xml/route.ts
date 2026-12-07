import { publicNewsSitemapEntriesSchema } from '@sosyospark/contracts';
import { siteOrigin, xmlEscape } from '../../features/public/site-origin';
import {
  fetchSitemapData,
  sitemapNamespace,
  sitemapResponse,
  sitemapUnavailable,
} from '../../features/seo/sitemap-response';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const [site, articles] = await Promise.all([
      siteOrigin(),
      fetchSitemapData('/news/sitemap-recent', publicNewsSitemapEntriesSchema),
    ]);
    const nodes = articles.map(
      ({ slug, title, publishedAt }) =>
        `<url><loc>${xmlEscape(`${site}/haberler/${slug}`)}</loc><news:news>` +
        '<news:publication><news:name>SosyoSpark</news:name><news:language>tr</news:language></news:publication>' +
        `<news:publication_date>${xmlEscape(publishedAt)}</news:publication_date>` +
        `<news:title>${xmlEscape(title)}</news:title></news:news></url>`,
    );
    return sitemapResponse(
      request,
      `<urlset xmlns="${sitemapNamespace}" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${nodes.join('')}</urlset>`,
      300,
    );
  } catch {
    return sitemapUnavailable();
  }
}
