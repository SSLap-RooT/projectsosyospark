import {
  NewsArchiveRoute,
  newsArchiveMetadata,
  type NewsSearchParams,
} from '../../../features/news/news-archive-route';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<NewsSearchParams>;
}) {
  return newsArchiveMetadata('en', await searchParams);
}

export default async function Page({ searchParams }: { searchParams: Promise<NewsSearchParams> }) {
  return <NewsArchiveRoute locale="en" params={await searchParams} />;
}
