import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="groups" returnPath="/en/admin/groups">
      <AdminPage locale="en" view="groups" />
    </AdminShell>
  );
}
