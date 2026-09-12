import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { MessagesHubPage } from '../../../features/messages/messages-hub';
import { messagesTabPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Grup sohbetleri',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page() {
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={messagesTabPath('tr', 'groups')}
        active="messages"
      >
        <MessagesHubPage locale="tr" tab="groups" />
      </AuthenticatedAppShell>
    </>
  );
}
