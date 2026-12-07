import { publicNewsSitemapIndexSchema } from '@sosyospark/contracts';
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
    const [site, months] = await Promise.all([
      siteOrigin(),
      fetchSitemapData('/news/sitemap-index', publicNewsSitemapIndexSchema),
    ]);
    const nodes = months.flatMap(({ month, pages }) =>
      Array.from(
        { length: pages },
        (_, index) =>
          `<sitemap><loc>${xmlEscape(`${site}/news-archive-sitemap-${month}-${index + 1}.xml`)}</loc></sitemap>`,
      ),
    );
    return sitemapResponse(
      request,
      `<sitemapindex xmlns="${sitemapNamespace}">${nodes.join('')}</sitemapindex>`,
      300,
    );
  } catch {
    return sitemapUnavailable();
  }
}
