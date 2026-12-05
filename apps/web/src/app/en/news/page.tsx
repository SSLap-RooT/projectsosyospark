import { NewsArchiveRoute, type NewsSearchParams } from '../../../features/news/news-archive-route';
import { publicNewsCopy } from '../../../features/news/public-news';

export const metadata = {
  title: publicNewsCopy.en.title,
  description: publicNewsCopy.en.description,
  alternates: { canonical: '/en/news' },
};

export default async function Page({ searchParams }: { searchParams: Promise<NewsSearchParams> }) {
  return <NewsArchiveRoute locale="en" params={await searchParams} />;
}
