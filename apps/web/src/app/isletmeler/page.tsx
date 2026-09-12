import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { OrganizationsListPage } from '../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/isletmeler"
      active="organizations"
    >
      <OrganizationsListPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
