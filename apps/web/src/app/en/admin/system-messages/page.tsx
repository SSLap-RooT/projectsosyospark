import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="systemMessages" returnPath="/en/admin/system-messages">
      <AdminPage locale="en" view="systemMessages" />
    </AdminShell>
  );
}
