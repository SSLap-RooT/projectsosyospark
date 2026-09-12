import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { MyEventsPage } from '../../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/meine-veranstaltungen"
      active="events"
    >
      <MyEventsPage locale="de" />
    </AuthenticatedAppShell>
  );
}
