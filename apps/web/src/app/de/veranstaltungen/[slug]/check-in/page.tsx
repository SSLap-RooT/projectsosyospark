import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../features/locale';
import { EventCheckInPage } from '../../../../../features/events/events-pages';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/veranstaltungen/${slug}/check-in`}
      active="events"
    >
      <EventCheckInPage locale="de" slug={slug} />
    </AuthenticatedAppShell>
  );
}
