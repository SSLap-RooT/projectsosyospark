import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminPage } from '../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="survey" returnPath="/yonetim/ilgi-alanlari">
      <AdminPage locale="tr" view="survey" />
    </AdminShell>
  );
}
