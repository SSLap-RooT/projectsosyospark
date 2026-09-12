import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="organizations" returnPath="/yonetim/kuruluslar">
      <AdminPage locale="tr" view="organizations" />
    </AdminShell>
  );
}
