import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="chatRules" returnPath="/yonetim/moderasyon/sohbet-kurallari">
      <AdminPage locale="tr" view="chatRules" />
    </AdminShell>
  );
}
