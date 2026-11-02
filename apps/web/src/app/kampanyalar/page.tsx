import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { CampaignsPage } from '../../features/campaigns/campaigns-pages';
import { authPath } from '../../features/auth/routes';
import { getMessages } from '../../features/locale';
import { PublicListGate } from '../../features/public/public-list-gate';
import { PublicListPage } from '../../features/public/public-list-page';
import { loadPublicList } from '../../features/public/public-list-fetch';
import { buildListMetadata } from '../../features/seo/public-metadata';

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
    kind: 'campaigns',
    locale: 'tr',
    title: 'Güncel Kampanyalar ve Fırsatlar',
    description:
      'Yerel işletmelerin güncel kampanyalarını, indirimlerini ve fırsatlarını tek yerde gör; süresi dolmadan değerlendir.',
    page: cursorOf((await searchParams).cursor),
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const cursor = cursorOf((await searchParams).cursor);
  const data = await loadPublicList('campaigns', cursor);
  return (
    <PublicListGate
      locale="tr"
      active="campaigns"
      authed={
        <AuthenticatedAppShell
          locale="tr"
          messages={getMessages('tr')}
          returnPath={authPath('tr', 'campaigns')}
          active="campaigns"
        >
          <CampaignsPage locale="tr" />
        </AuthenticatedAppShell>
      }
      node={<PublicListPage locale="tr" kind="campaigns" data={data} />}
    />
  );
}
