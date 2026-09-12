import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { GroupChatRoomPage } from '../../../../../features/groups/group-chat-room';
import { groupChatPath } from '../../../../../features/auth/routes';
import { HtmlLang } from '../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Grup sohbeti',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; channel: string }>;
}) {
  const { slug, channel } = await params;
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={groupChatPath('tr', slug, channel)}
        active="groups"
      >
        <GroupChatRoomPage locale="tr" slug={slug} channelSlug={channel} />
      </AuthenticatedAppShell>
    </>
  );
}
