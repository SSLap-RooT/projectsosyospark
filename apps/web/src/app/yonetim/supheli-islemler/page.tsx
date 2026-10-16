import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="suspicious" returnPath="/yonetim/supheli-islemler">
      <AdminPage locale="tr" view="suspicious" />
    </AdminShell>
  );
}
