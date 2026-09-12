import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { MessagesHubPage } from '../../../../features/messages/messages-hub';
import { messagesTabPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Gruppenchats',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page() {
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={messagesTabPath('de', 'groups')}
        active="messages"
      >
        <MessagesHubPage locale="de" tab="groups" />
      </AuthenticatedAppShell>
    </>
  );
}
