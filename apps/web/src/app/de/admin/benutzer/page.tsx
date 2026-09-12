import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="users" returnPath="/de/admin/benutzer">
      <AdminPage locale="de" view="users" />
    </AdminShell>
  );
}
