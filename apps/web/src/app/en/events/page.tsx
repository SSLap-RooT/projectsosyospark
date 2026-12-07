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
  searchParams: Promise<{ timing?: string | string[]; cursor?: string | string[] }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const past = params.timing === 'past';
  return buildListMetadata({
    kind: 'events',
    locale: 'en',
    title: past ? 'Past events' : 'Upcoming Events',
    description: past
      ? 'Browse past community meetups, workshops and organizer-led gatherings.'
      : 'Discover upcoming events in and around your city: community meetups, workshops and organizer-led gatherings.',
    page: cursorOf(params.cursor),
    timing: past ? 'past' : undefined,
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ timing?: string | string[]; cursor?: string | string[] }>;
}) {
  const params = await searchParams;
  const activeOnly = params.timing === 'active';
  const past = params.timing === 'past';
  const cursor = cursorOf(params.cursor);
  const data = await loadPublicList(
    'events',
    cursor,
    undefined,
    undefined,
    past ? 'past' : undefined,
  );
  const list = <PublicListPage locale="en" kind="events" data={data} pastEvents={past} />;
  return (
    <PublicListGate
      locale="en"
      active="events"
      authed={
        <AuthenticatedAppShell
          locale="en"
          messages={getMessages('en')}
          returnPath={
            past ? '/en/events?timing=past' : activeOnly ? '/en/events?timing=active' : '/en/events'
          }
          active="events"
        >
          {past ? (
            list
          ) : (
            <EventsListPage
              key={activeOnly ? 'active' : 'all'}
              locale="en"
              activeOnly={activeOnly}
            />
          )}
        </AuthenticatedAppShell>
      }
      node={list}
    />
  );
}
