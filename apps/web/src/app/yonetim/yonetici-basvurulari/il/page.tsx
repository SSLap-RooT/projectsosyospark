import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="tr"
      active="communityProvince"
      returnPath="/yonetim/yonetici-basvurulari/il"
    >
      <AdminPage locale="tr" view="communityProvince" />
    </AdminShell>
  );
}
