import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { TicketDetailPage } from '../../../../features/events/events-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/tickets/${publicId}`}
      active="events"
    >
      <TicketDetailPage locale="de" publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
