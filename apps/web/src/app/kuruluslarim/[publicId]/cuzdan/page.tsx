import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { OrganizationWalletPage } from '../../../../features/finance/finance-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath={`/kuruluslarim/${publicId}/cuzdan`}
      active="myOrganizations"
    >
      <OrganizationWalletPage publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
