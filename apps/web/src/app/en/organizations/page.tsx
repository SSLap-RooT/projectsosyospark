import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { OrganizationsListPage } from '../../../features/organizations/organizations-pages';
import { PublicListGate } from '../../../features/public/public-list-gate';
import { PublicListPage } from '../../../features/public/public-list-page';
import { loadPublicList } from '../../../features/public/public-list-fetch';
import { buildListMetadata } from '../../../features/seo/public-metadata';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

function cursorOf(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}): Promise<Metadata> {
  return buildListMetadata({
    kind: 'organizations',
    locale: 'en',
    title: 'Businesses and Local Services',
    description:
      'Find businesses, tradespeople and local services near you, with address, opening hours and contact details.',
    page: cursorOf((await searchParams).cursor),
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const cursor = cursorOf((await searchParams).cursor);
  const data = await loadPublicList('organizations', cursor);
  return (
    <PublicListGate
      locale="en"
      active="organizations"
      authed={
        <AuthenticatedAppShell
          locale="en"
          messages={getMessages('en')}
          returnPath="/en/organizations"
          active="organizations"
        >
          <OrganizationsListPage locale="en" />
        </AuthenticatedAppShell>
      }
      node={<PublicListPage locale="en" kind="organizations" data={data} />}
    />
  );
}
