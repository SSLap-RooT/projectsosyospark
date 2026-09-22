import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminContactTickets } from '../../../features/support/admin-support';

export default function Page() {
  return (
    <AdminShell locale="tr" active="systemMessages" returnPath="/yonetim/iletisim">
      <AdminContactTickets locale="tr" />
    </AdminShell>
  );
}
