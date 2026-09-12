import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { FollowingOrganizationsPage } from '../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/takip-ettiklerim"
      active="organizations"
    >
      <FollowingOrganizationsPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
