import type { Metadata } from 'next';
import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { OrganizationCampaignsPage } from '../../../../../features/campaigns/campaigns-pages';
import { getMessages } from '../../../../../features/locale';
import { HtmlLang } from '../../../../../features/locale/html-lang';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Kampagnen',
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
        returnPath={`/de/meine-organisationen/${publicId}/kampagnen`}
        active="myOrganizations"
      >
        <OrganizationCampaignsPage locale="de" publicId={publicId} />
      </AuthenticatedAppShell>
    </>
  );
}
