import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="events" returnPath="/yonetim/etkinlikler">
      <AdminPage locale="tr" view="events" />
    </AdminShell>
  );
}
