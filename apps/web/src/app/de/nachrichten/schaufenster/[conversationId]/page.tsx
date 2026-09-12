import type { Metadata } from 'next';
import { requireAuth } from '../../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../features/locale';
import { ShowcaseConversationsPage } from '../../../../../features/showcase/showcase-conversations-page';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Schaufenster-Chat',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function DeShowcaseConversationDetailPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  const messages = getMessages('de');
  const returnPath = `/de/nachrichten/schaufenster/${conversationId}`;
  const user = await requireAuth('de', returnPath);
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={returnPath}
        active="messages"
        user={user}
      >
        <ShowcaseConversationsPage
          locale="de"
          messages={messages}
          activeConversationPublicId={conversationId}
        />
      </AuthenticatedAppShell>
    </>
  );
}
