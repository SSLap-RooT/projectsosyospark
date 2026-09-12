import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { EventDetailPage } from '../../../../features/events/events-pages';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/veranstaltungen/${slug}`}
      active="events"
    >
      <EventDetailPage locale="de" slug={slug} />
    </AuthenticatedAppShell>
  );
}
