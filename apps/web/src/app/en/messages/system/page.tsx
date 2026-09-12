import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { MessagesHubPage } from '../../../../features/messages/messages-hub';
import { messagesTabPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'System messages',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page() {
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={messagesTabPath('en', 'system')}
        active="messages"
      >
        <MessagesHubPage locale="en" tab="system" />
      </AuthenticatedAppShell>
    </>
  );
}
