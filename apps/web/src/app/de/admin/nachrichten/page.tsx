import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default function Page() {
  return (
    <AdminShell locale="de" active="news" returnPath="/de/admin/nachrichten">
      <AdminPage locale="de" view="news" />
    </AdminShell>
  );
}
