import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminPaymentsPage } from '../../../../features/finance/payments';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="financePayments" returnPath="/yonetim/finans/yapilan-odemeler">
      <AdminPaymentsPage locale="tr" />
    </AdminShell>
  );
}
