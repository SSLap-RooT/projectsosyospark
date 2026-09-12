import { AdminShell } from '../../features/admin/admin-shell';
import { AdminPage } from '../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="dashboard" returnPath="/yonetim">
      <AdminPage locale="tr" view="dashboard" />
    </AdminShell>
  );
}
