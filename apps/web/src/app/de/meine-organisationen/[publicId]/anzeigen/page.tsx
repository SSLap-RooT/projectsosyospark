import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../features/locale';
import { AdsListPage } from '../../../../../features/ads/ads-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/meine-organisationen/${publicId}/anzeigen`}
      active="myOrganizations"
    >
      <AdsListPage organizationProfilePublicId={publicId} locale="de" />
    </AuthenticatedAppShell>
  );
}
