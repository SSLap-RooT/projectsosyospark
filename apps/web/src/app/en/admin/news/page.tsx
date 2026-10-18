import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default function Page() {
  return (
    <AdminShell locale="en" active="news" returnPath="/en/admin/news">
      <AdminPage locale="en" view="news" />
    </AdminShell>
  );
}
