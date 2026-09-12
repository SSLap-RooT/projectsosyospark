import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="tr"
      active="locationChanges"
      returnPath="/yonetim/konum-degisikligi-talepleri"
    >
      <AdminPage locale="tr" view="locationChanges" />
    </AdminShell>
  );
}
