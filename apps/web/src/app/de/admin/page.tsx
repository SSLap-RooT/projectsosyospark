import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="dashboard" returnPath="/de/admin">
      <AdminPage locale="de" view="dashboard" />
    </AdminShell>
  );
}
