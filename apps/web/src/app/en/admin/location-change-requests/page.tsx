import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="en"
      active="locationChanges"
      returnPath="/en/admin/location-change-requests"
    >
      <AdminPage locale="en" view="locationChanges" />
    </AdminShell>
  );
}
