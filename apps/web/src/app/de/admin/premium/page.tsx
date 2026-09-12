import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="premium" returnPath="/de/admin/premium">
      <AdminPage locale="de" view="premium" />
    </AdminShell>
  );
}
