import {
  publicNewsSitemapEntriesSchema,
  publicNewsSitemapMonthSchema,
  publicNewsSitemapPageSchema,
} from '@sosyospark/contracts';
import { siteOrigin, xmlEscape } from '../../../../features/public/site-origin';
import {
  fetchSitemapData,
  sitemapNamespace,
  sitemapResponse,
  sitemapUnavailable,
} from '../../../../features/seo/sitemap-response';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ month: string; file: string }> },
) {
  const { month, file } = await context.params;
  const page = publicNewsSitemapPageSchema.safeParse(/^([1-9]\d*)\.xml$/.exec(file)?.[1]);
  if (!page.success || !publicNewsSitemapMonthSchema.safeParse(month).success) {
    return new Response(null, { status: 404 });
  }
  try {
    const [site, articles] = await Promise.all([
      siteOrigin(),
      fetchSitemapData(`/news/sitemap/${month}/${page.data}`, publicNewsSitemapEntriesSchema),
    ]);
    if (!articles.length) return new Response(null, { status: 404 });
    const nodes = articles.map(
      ({ slug, updatedAt }) =>
        `<url><loc>${xmlEscape(`${site}/haberler/${slug}`)}</loc><lastmod>${xmlEscape(updatedAt)}</lastmod></url>`,
    );
    return sitemapResponse(
      request,
      `<urlset xmlns="${sitemapNamespace}">${nodes.join('')}</urlset>`,
      300,
    );
  } catch {
    return sitemapUnavailable();
  }
}
