import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { EventsListPage } from '../../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/veranstaltungen"
      active="events"
    >
      <EventsListPage locale="de" />
    </AuthenticatedAppShell>
  );
}
