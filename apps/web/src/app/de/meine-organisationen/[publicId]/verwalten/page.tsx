import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../features/locale';
import { OrganizationManagePage } from '../../../../../features/organizations/organizations-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/meine-organisationen/[publicId]/verwalten"
      active="myOrganizations"
    >
      <OrganizationManagePage locale="de" publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
