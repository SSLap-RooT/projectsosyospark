import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="institutions" returnPath="/yonetim/kurumlar">
      <AdminPage locale="tr" view="institutions" />
    </AdminShell>
  );
}
