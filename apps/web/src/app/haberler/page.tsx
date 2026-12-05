import { NewsArchiveRoute, type NewsSearchParams } from '../../features/news/news-archive-route';
import { publicNewsCopy } from '../../features/news/public-news';

export const metadata = {
  title: publicNewsCopy.tr.title,
  description: publicNewsCopy.tr.description,
  alternates: { canonical: '/haberler' },
};

export default async function Page({ searchParams }: { searchParams: Promise<NewsSearchParams> }) {
  return <NewsArchiveRoute locale="tr" params={await searchParams} />;
}
