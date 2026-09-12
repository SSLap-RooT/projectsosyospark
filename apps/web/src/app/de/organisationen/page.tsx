import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { OrganizationsListPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/organisationen"
      active="organizations"
    >
      <OrganizationsListPage locale="de" />
    </AuthenticatedAppShell>
  );
}
