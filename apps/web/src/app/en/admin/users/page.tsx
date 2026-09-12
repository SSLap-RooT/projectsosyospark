import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="users" returnPath="/en/admin/users">
      <AdminPage locale="en" view="users" />
    </AdminShell>
  );
}
