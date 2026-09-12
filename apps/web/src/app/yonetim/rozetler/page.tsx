import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="badges" returnPath="/yonetim/rozetler">
      <AdminPage locale="tr" view="badges" />
    </AdminShell>
  );
}
