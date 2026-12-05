import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadPublicNews } from '../../../features/news/public-news-fetch';
import { PublicListGate } from '../../../features/public/public-list-gate';
import { PublicCityPage } from '../../../features/public/public-city-page';
import {
  loadCity,
  loadDistrictList,
  loadPublicList,
} from '../../../features/public/public-list-fetch';
import { buildCityMetadata } from '../../../features/seo/public-metadata';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ province: string }>;
}): Promise<Metadata> {
  const { province } = await params;
  const city = await loadCity(province);
  if (!city) return { title: 'Şehir' };
  return buildCityMetadata({
    locale: 'tr',
    slug: city.slug,
    name: city.name,
    counts: city.counts,
  });
}

export default async function Page({ params }: { params: Promise<{ province: string }> }) {
  const { province } = await params;
  const city = await loadCity(province);
  if (!city) notFound();
  const [events, groups, organizations, campaigns, allDistricts, news] = await Promise.all([
    loadPublicList('events', undefined, city.slug),
    loadPublicList('groups', undefined, city.slug),
    loadPublicList('organizations', undefined, city.slug),
    loadPublicList('campaigns', undefined, city.slug),
    loadDistrictList(),
    loadPublicNews({ province: city.slug, limit: 4 }),
  ]);
  // The API already drops districts with no content; this scopes the list to
  // the province the hub is for, so no district link can cross provinces.
  const districts = allDistricts.filter((item) => item.provinceSlug === city.slug);
  return (
    <PublicListGate
      locale="tr"
      active="explore"
      authed={
        <PublicCityPage
          locale="tr"
          city={city}
          events={events}
          groups={groups}
          organizations={organizations}
          campaigns={campaigns}
          districts={districts}
          news={news?.entries ?? []}
        />
      }
      node={
        <PublicCityPage
          locale="tr"
          city={city}
          events={events}
          groups={groups}
          organizations={organizations}
          campaigns={campaigns}
          districts={districts}
          news={news?.entries ?? []}
        />
      }
    />
  );
}
