import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicListGate } from '../../../../../features/public/public-list-gate';
import { PublicDistrictPage } from '../../../../../features/public/public-district-page';
import { loadDistrict, loadPublicList } from '../../../../../features/public/public-list-fetch';
import { buildDistrictMetadata } from '../../../../../features/seo/public-metadata';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ province: string; district: string }>;
}): Promise<Metadata> {
  const { province, district: districtSlug } = await params;
  const district = await loadDistrict(province, districtSlug);
  if (!district) return { title: 'District' };
  return buildDistrictMetadata({
    locale: 'en',
    provinceSlug: district.provinceSlug,
    provinceName: district.provinceName,
    slug: district.slug,
    name: district.name,
    counts: district.counts,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ province: string; district: string }>;
}) {
  const { province, district: districtSlug } = await params;
  const district = await loadDistrict(province, districtSlug);
  if (!district) notFound();
  const [events, groups, organizations, campaigns] = await Promise.all([
    loadPublicList('events', undefined, district.provinceSlug, district.slug),
    loadPublicList('groups', undefined, district.provinceSlug, district.slug),
    loadPublicList('organizations', undefined, district.provinceSlug, district.slug),
    loadPublicList('campaigns', undefined, district.provinceSlug, district.slug),
  ]);
  const body = (
    <PublicDistrictPage
      locale="en"
      district={district}
      events={events}
      groups={groups}
      organizations={organizations}
      campaigns={campaigns}
    />
  );
  return <PublicListGate locale="en" active="explore" authed={body} node={body} />;
}
