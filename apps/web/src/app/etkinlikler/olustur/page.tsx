import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { CreateEventPage } from '../../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/etkinlikler/olustur"
      active="events"
    >
      <CreateEventPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
