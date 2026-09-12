import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { TicketDetailPage } from '../../../features/events/events-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath={`/biletler/${publicId}`}
      active="events"
    >
      <TicketDetailPage locale="tr" publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
