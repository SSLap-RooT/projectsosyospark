import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { CreateEventPage } from '../../../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/events/create"
      active="events"
    >
      <CreateEventPage locale="en" />
    </AuthenticatedAppShell>
  );
}
