import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { TicketsPage } from '../../features/events/events-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/biletlerim"
      active="events"
    >
      <TicketsPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
