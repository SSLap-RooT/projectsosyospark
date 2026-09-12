import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="systemMessages" returnPath="/yonetim/sistem-mesajlari">
      <AdminPage locale="tr" view="systemMessages" />
    </AdminShell>
  );
}
