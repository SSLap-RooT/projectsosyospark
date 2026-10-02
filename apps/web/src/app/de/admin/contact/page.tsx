import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminContactTickets } from '../../../../features/support/admin-support';

export default function Page() {
  return (
    <AdminShell locale="de" active="contact" returnPath="/de/admin/contact">
      <AdminContactTickets locale="de" />
    </AdminShell>
  );
}
