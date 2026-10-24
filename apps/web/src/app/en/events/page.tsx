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
      locale="en"
      messages={getMessages('en')}
      returnPath={activeOnly ? '/en/events?timing=active' : '/en/events'}
      active="events"
    >
      <EventsListPage key={activeOnly ? 'active' : 'all'} locale="en" activeOnly={activeOnly} />
    </AuthenticatedAppShell>
  );
}
