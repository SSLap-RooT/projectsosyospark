import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { authPath } from '../../../features/auth/routes';
import { getMessages } from '../../../features/locale';
import { GroupsListPage } from '../../../features/groups/groups-pages';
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
    kind: 'groups',
    locale: 'en',
    title: 'Communities and Groups',
    description:
      'Discover communities in your province and district, find groups by shared interest, join the conversation and connect.',
    page: cursorOf((await searchParams).cursor),
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const cursor = cursorOf((await searchParams).cursor);
  const messages = getMessages('en');
  const data = await loadPublicList('groups', cursor);
  return (
    <PublicListGate
      locale="en"
      active="groups"
      authed={
        <AuthenticatedAppShell
          locale="en"
          messages={messages}
          returnPath={authPath('en', 'groups')}
          active="groups"
        >
          <GroupsListPage locale="en" messages={messages} />
        </AuthenticatedAppShell>
      }
      node={<PublicListPage locale="en" kind="groups" data={data} />}
    />
  );
}
