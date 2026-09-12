import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { MyEventsPage } from '../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/etkinliklerim"
      active="events"
    >
      <MyEventsPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
