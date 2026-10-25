import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default function Page() {
  return (
    <AdminShell locale="tr" active="activity" returnPath="/yonetim/yonetici-aktiviteleri">
      <AdminPage locale="tr" view="activity" />
    </AdminShell>
  );
}
