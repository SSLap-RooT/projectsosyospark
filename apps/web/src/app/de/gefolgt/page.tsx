import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { FollowingOrganizationsPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/gefolgt"
      active="organizations"
    >
      <FollowingOrganizationsPage locale="de" />
    </AuthenticatedAppShell>
  );
}
