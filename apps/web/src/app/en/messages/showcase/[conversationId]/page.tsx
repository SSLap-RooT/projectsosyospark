import type { Metadata } from 'next';
import { requireAuth } from '../../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../features/locale';
import { ShowcaseConversationsPage } from '../../../../../features/showcase/showcase-conversations-page';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Showcase Chat',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function EnShowcaseConversationDetailPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  const messages = getMessages('en');
  const returnPath = `/en/messages/showcase/${conversationId}`;
  const user = await requireAuth('en', returnPath);
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={returnPath}
        active="messages"
        user={user}
      >
        <ShowcaseConversationsPage
          locale="en"
          messages={messages}
          activeConversationPublicId={conversationId}
        />
      </AuthenticatedAppShell>
    </>
  );
}
