import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="tr"
      active="communityDistrict"
      returnPath="/yonetim/yonetici-basvurulari/ilce"
    >
      <AdminPage locale="tr" view="communityDistrict" />
    </AdminShell>
  );
}
