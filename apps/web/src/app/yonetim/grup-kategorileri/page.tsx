import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="groupCategories" returnPath="/yonetim/grup-kategorileri">
      <AdminPage locale="tr" view="groupCategories" />
    </AdminShell>
  );
}
