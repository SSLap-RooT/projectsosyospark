import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { authPath } from '../../features/auth/routes';
import { getMessages } from '../../features/locale';
import { GroupsListPage } from '../../features/groups/groups-pages';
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
    kind: 'groups',
    locale: 'tr',
    title: 'Topluluklar ve Gruplar',
    description:
      'İl ve ilçendeki toplulukları keşfet; ortak ilgi alanlarına göre grup bul, sohbete katıl ve bağlantı kur.',
    page: cursorOf((await searchParams).cursor),
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const cursor = cursorOf((await searchParams).cursor);
  const messages = getMessages('tr');
  const data = await loadPublicList('groups', cursor);
  return (
    <PublicListGate
      locale="tr"
      active="groups"
      authed={
        <AuthenticatedAppShell
          locale="tr"
          messages={messages}
          returnPath={authPath('tr', 'groups')}
          active="groups"
        >
          <GroupsListPage locale="tr" messages={messages} />
        </AuthenticatedAppShell>
      }
      node={<PublicListPage locale="tr" kind="groups" data={data} />}
    />
  );
}
