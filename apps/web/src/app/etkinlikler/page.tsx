import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { EventsListPage } from '../../features/events/events-pages';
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
  searchParams: Promise<{ timing?: string | string[]; cursor?: string | string[] }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const past = params.timing === 'past';
  return buildListMetadata({
    kind: 'events',
    locale: 'tr',
    title: past ? 'Geçmiş etkinlikler' : 'Yaklaşan Etkinlikler',
    description: past
      ? 'Geçmiş topluluk buluşmalarını, atölyeleri ve organizasyonları keşfet.'
      : 'Şehrindeki ve yakınındaki yaklaşan etkinlikleri keşfet; topluluk buluşmalarına, atölyelere ve organizasyonlara katıl.',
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
  const list = <PublicListPage locale="tr" kind="events" data={data} pastEvents={past} />;
  return (
    <PublicListGate
      locale="tr"
      active="events"
      authed={
        <AuthenticatedAppShell
          locale="tr"
          messages={getMessages('tr')}
          returnPath={
            past
              ? '/etkinlikler?timing=past'
              : activeOnly
                ? '/etkinlikler?timing=active'
                : '/etkinlikler'
          }
          active="events"
        >
          {past ? (
            list
          ) : (
            <EventsListPage
              key={activeOnly ? 'active' : 'all'}
              locale="tr"
              activeOnly={activeOnly}
            />
          )}
        </AuthenticatedAppShell>
      }
      node={list}
    />
  );
}
