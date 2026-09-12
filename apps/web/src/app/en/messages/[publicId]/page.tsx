import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { SystemMessageDetailPage } from '../../../../features/messages/system-messages-pages';
import { getMessages } from '../../../../features/locale';
import { HtmlLang } from '../../../../features/locale/html-lang';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Message',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={`/en/messages/${publicId}`}
        active="messages"
      >
        <SystemMessageDetailPage locale="en" publicId={publicId} />
      </AuthenticatedAppShell>
    </>
  );
}
