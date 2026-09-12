import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { CampaignDetailPage } from '../../../../features/campaigns/campaigns-pages';
import { getMessages } from '../../../../features/locale';
import { HtmlLang } from '../../../../features/locale/html-lang';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Kampagne',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={`/de/kampagnen/${publicId}`}
        active="campaigns"
      >
        <CampaignDetailPage locale="de" publicId={publicId} />
      </AuthenticatedAppShell>
    </>
  );
}
