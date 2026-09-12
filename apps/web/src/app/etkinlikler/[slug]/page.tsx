import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { EventDetailPage } from '../../../features/events/events-pages';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath={`/etkinlikler/${slug}`}
      active="events"
    >
      <EventDetailPage locale="tr" slug={slug} />
    </AuthenticatedAppShell>
  );
}
