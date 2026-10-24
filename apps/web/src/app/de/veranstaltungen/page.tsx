import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { EventsListPage } from '../../../features/events/events-pages';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ timing?: string | string[] }>;
}) {
  const activeOnly = (await searchParams).timing === 'active';
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={activeOnly ? '/de/veranstaltungen?timing=active' : '/de/veranstaltungen'}
      active="events"
    >
      <EventsListPage key={activeOnly ? 'active' : 'all'} locale="de" activeOnly={activeOnly} />
    </AuthenticatedAppShell>
  );
}
