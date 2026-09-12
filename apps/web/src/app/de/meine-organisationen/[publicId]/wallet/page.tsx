import { AuthenticatedAppShell } from '../../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../../features/locale';
import { OrganizationWalletPage } from '../../../../../features/finance/finance-pages';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath={`/de/meine-organisationen/${publicId}/wallet`}
      active="myOrganizations"
    >
      <OrganizationWalletPage publicId={publicId} />
    </AuthenticatedAppShell>
  );
}
