import type { Metadata } from 'next';
import { requireAuth } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';
import { ShowcaseConversationsPage } from '../../../../features/showcase/showcase-conversations-page';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Vitrin Sohbeti',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function TrShowcaseConversationDetailPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  const messages = getMessages('tr');
  const returnPath = `/mesajlar/vitrin/${conversationId}`;
  const user = await requireAuth('tr', returnPath);
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={returnPath}
        active="messages"
        user={user}
      >
        <ShowcaseConversationsPage
          locale="tr"
          messages={messages}
          activeConversationPublicId={conversationId}
        />
      </AuthenticatedAppShell>
    </>
  );
}
