import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { GroupChatRoomPage } from '../../../../../features/groups/group-chat-room';
import { groupChatPath } from '../../../../../features/auth/routes';
import { HtmlLang } from '../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Group chat',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={groupChatPath('en', slug)}
        active="groups"
      >
        <GroupChatRoomPage locale="en" slug={slug} />
      </AuthenticatedAppShell>
    </>
  );
}
