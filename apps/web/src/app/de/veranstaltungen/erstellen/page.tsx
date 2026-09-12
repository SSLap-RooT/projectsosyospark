import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { CreateEventPage } from '../../../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/veranstaltungen/erstellen"
      active="events"
    >
      <CreateEventPage locale="de" />
    </AuthenticatedAppShell>
  );
}
