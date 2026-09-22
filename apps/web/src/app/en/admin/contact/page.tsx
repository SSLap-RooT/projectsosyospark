import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminContactTickets } from '../../../../features/support/admin-support';

export default function Page() {
  return (
    <AdminShell locale="en" active="systemMessages" returnPath="/en/admin/contact">
      <AdminContactTickets locale="en" />
    </AdminShell>
  );
}
