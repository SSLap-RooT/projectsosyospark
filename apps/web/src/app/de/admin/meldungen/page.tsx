import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="reports" returnPath="/de/admin/meldungen">
      <AdminPage locale="de" view="reports" />
    </AdminShell>
  );
}
