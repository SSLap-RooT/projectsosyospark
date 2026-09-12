import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { TicketDetailPage } from '../../../../features/events/events-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath={`/en/tickets/${publicId}`}
      active="events"
    >
      <TicketDetailPage locale="en" publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
