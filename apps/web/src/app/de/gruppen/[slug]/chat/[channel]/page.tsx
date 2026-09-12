import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../../../features/shell/authenticated-app-shell';
import { GroupChatRoomPage } from '../../../../../../features/groups/group-chat-room';
import { groupChatPath } from '../../../../../../features/auth/routes';
import { HtmlLang } from '../../../../../../features/locale/html-lang';
import { getMessages } from '../../../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Gruppenchat',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; channel: string }>;
}) {
  const { slug, channel } = await params;
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={groupChatPath('de', slug, channel)}
        active="groups"
      >
        <GroupChatRoomPage locale="de" slug={slug} channelSlug={channel} />
      </AuthenticatedAppShell>
    </>
  );
}
