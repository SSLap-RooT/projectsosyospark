import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { EventsListPage } from '../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/etkinlikler"
      active="events"
    >
      <EventsListPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
