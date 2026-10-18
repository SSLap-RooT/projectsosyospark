import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default function Page() {
  return (
    <AdminShell locale="tr" active="news" returnPath="/yonetim/haberler">
      <AdminPage locale="tr" view="news" />
    </AdminShell>
  );
}
