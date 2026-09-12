import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../features/locale';
import { OrganizationManagePage } from '../../../../../features/organizations/organizations-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/my-organizations/[publicId]/manage"
      active="myOrganizations"
    >
      <OrganizationManagePage locale="en" publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
