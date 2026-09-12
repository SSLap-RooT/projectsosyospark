import { AuthenticatedAppShell } from '../../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../../features/locale';
import { AdDetailPage } from '../../../../../../features/ads/ads-pages';

export default async function Page({ params }: { params: Promise<{ campaignPublicId: string }> }) {
  const { campaignPublicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/meine-organisationen/anzeigen/${campaignPublicId}`}
      active="myOrganizations"
    >
      <AdDetailPage publicId={campaignPublicId} />
    </AuthenticatedAppShell>
  );
}
