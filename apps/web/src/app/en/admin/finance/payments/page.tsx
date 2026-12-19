import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPaymentsPage } from '../../../../../features/finance/payments';

export default async function Page() {
  return (
    <AdminShell locale="en" active="financePayments" returnPath="/en/admin/finance/payments">
      <AdminPaymentsPage locale="en" />
    </AdminShell>
  );
}
