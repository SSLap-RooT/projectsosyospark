import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="tr"
      active="eventCategories"
      returnPath="/yonetim/etkinlik-kategorileri"
    >
      <AdminPage locale="tr" view="eventCategories" />
    </AdminShell>
  );
}
