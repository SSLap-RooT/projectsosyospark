import { NewsArchiveRoute, type NewsSearchParams } from '../../../features/news/news-archive-route';
import { publicNewsCopy } from '../../../features/news/public-news';

export const metadata = {
  title: publicNewsCopy.de.title,
  description: publicNewsCopy.de.description,
  alternates: { canonical: '/de/nachrichten-archiv' },
};

export default async function Page({ searchParams }: { searchParams: Promise<NewsSearchParams> }) {
  return <NewsArchiveRoute locale="de" params={await searchParams} />;
}
