import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { EventsListPage } from '../../../features/events/events-pages';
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
    kind: 'events',
    locale: 'de',
    title: 'Kommende Veranstaltungen',
    description:
      'Entdecke kommende Veranstaltungen in deiner Stadt und Umgebung: Community-Treffen, Workshops und organisierte Zusammenkünfte.',
    page: cursorOf((await searchParams).cursor),
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ timing?: string | string[]; cursor?: string | string[] }>;
}) {
  const params = await searchParams;
  const activeOnly = params.timing === 'active';
  const cursor = cursorOf(params.cursor);
  const data = await loadPublicList('events', cursor);
  return (
    <PublicListGate
      locale="de"
      active="events"
      authed={
        <AuthenticatedAppShell
          locale="de"
          messages={getMessages('de')}
          returnPath={activeOnly ? '/de/veranstaltungen?timing=active' : '/de/veranstaltungen'}
          active="events"
        >
          <EventsListPage key={activeOnly ? 'active' : 'all'} locale="de" activeOnly={activeOnly} />
        </AuthenticatedAppShell>
      }
      node={<PublicListPage locale="de" kind="events" data={data} />}
    />
  );
}
