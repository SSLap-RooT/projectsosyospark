import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { TicketsPage } from '../../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/tickets"
      active="events"
    >
      <TicketsPage locale="en" />
    </AuthenticatedAppShell>
  );
}
