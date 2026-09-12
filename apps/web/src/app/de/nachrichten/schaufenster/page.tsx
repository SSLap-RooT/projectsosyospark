import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { ShowcaseConversationsPage } from '../../../../features/showcase/showcase-conversations-page';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Schaufenster-Nachrichten',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function DeShowcaseConversationsPage() {
  const messages = getMessages('de');
  const user = await requireAuth('de', '/de/nachrichten/schaufenster');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath="/de/nachrichten/schaufenster"
        active="messages"
        user={user}
      >
        <ShowcaseConversationsPage locale="de" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
