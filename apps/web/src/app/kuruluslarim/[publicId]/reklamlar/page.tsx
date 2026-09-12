import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { AdsListPage } from '../../../../features/ads/ads-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath={`/kuruluslarim/${publicId}/reklamlar`}
      active="myOrganizations"
    >
      <AdsListPage organizationProfilePublicId={publicId} />
    </AuthenticatedAppShell>
  );
}
