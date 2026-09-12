import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="en"
      active="communityDistrict"
      returnPath="/en/admin/governance-applications/districts"
    >
      <AdminPage locale="en" view="communityDistrict" />
    </AdminShell>
  );
}
