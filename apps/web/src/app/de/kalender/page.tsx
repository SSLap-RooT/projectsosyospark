import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { CalendarPage } from '../../../features/calendar/calendar-page';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Mein Kalender',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={authPath('de', 'calendar')}
        active="events"
      >
        <CalendarPage locale="de" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
