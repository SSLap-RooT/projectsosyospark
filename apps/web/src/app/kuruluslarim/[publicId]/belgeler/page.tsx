import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { OrganizationManagePage } from '../../../../features/organizations/organizations-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/kuruluslarim/[publicId]/belgeler"
      active="myOrganizations"
    >
      <OrganizationManagePage locale="tr" publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
