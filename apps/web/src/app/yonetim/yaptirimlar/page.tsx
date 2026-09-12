import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="sanctions" returnPath="/yonetim/yaptirimlar">
      <AdminPage locale="tr" view="sanctions" />
    </AdminShell>
  );
}
