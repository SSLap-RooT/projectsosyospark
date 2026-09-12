import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="reports" returnPath="/yonetim/sikayetler">
      <AdminPage locale="tr" view="reports" />
    </AdminShell>
  );
}
