import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicListGate } from '../../../features/public/public-list-gate';
import { PublicCityPage } from '../../../features/public/public-city-page';
import { loadCity, loadPublicList } from '../../../features/public/public-list-fetch';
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
  const [events, groups, organizations, campaigns] = await Promise.all([
    loadPublicList('events', undefined, city.slug),
    loadPublicList('groups', undefined, city.slug),
    loadPublicList('organizations', undefined, city.slug),
    loadPublicList('campaigns', undefined, city.slug),
  ]);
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
        />
      }
    />
  );
}
