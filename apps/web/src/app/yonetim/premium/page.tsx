import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="premium" returnPath="/yonetim/premium">
      <AdminPage locale="tr" view="premium" />
    </AdminShell>
  );
}
