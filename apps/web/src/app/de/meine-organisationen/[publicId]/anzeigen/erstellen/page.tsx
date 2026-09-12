import { AuthenticatedAppShell } from '../../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../../features/locale';
import { CreateAdPage } from '../../../../../../features/ads/ads-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/meine-organisationen/${publicId}/anzeigen/erstellen`}
      active="myOrganizations"
    >
      <CreateAdPage organizationProfilePublicId={publicId} />
    </AuthenticatedAppShell>
  );
}
