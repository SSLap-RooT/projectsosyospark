import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../features/locale';
import { AdsListPage } from '../../../../../features/ads/ads-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath={`/en/my-organizations/${publicId}/ads`}
      active="myOrganizations"
    >
      <AdsListPage organizationProfilePublicId={publicId} locale="en" />
    </AuthenticatedAppShell>
  );
}
