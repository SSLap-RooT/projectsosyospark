import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { ShowcaseConversationsPage } from '../../../../features/showcase/showcase-conversations-page';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Showcase Messages',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function EnShowcaseConversationsPage() {
  const messages = getMessages('en');
  const user = await requireAuth('en', '/en/messages/showcase');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath="/en/messages/showcase"
        active="messages"
        user={user}
      >
        <ShowcaseConversationsPage locale="en" messages={messages} />
      </AuthenticatedAppShell>
    </>
  );
}
