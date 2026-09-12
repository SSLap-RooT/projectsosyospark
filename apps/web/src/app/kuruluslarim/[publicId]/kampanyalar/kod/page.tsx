import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { CampaignRedemptionPage } from '../../../../../features/campaigns/campaigns-pages';
import { getMessages } from '../../../../../features/locale';
import { HtmlLang } from '../../../../../features/locale/html-lang';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kod doğrula',
  robots: { index: false, follow: false },
  other: { 'Cache-Control': 'no-store' },
};

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={`/kuruluslarim/${publicId}/kampanyalar/kod`}
        active="myOrganizations"
      >
        <CampaignRedemptionPage locale="tr" publicId={publicId} />
      </AuthenticatedAppShell>
    </>
  );
}
