import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="communityGroup" returnPath="/yonetim/yonetici-basvurulari/grup">
      <AdminPage locale="tr" view="communityGroup" />
    </AdminShell>
  );
}
