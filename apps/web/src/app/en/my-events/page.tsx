import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { MyEventsPage } from '../../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/my-events"
      active="events"
    >
      <MyEventsPage locale="en" />
    </AuthenticatedAppShell>
  );
}
