import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPaymentsPage } from '../../../../../features/finance/payments';

export default async function Page() {
  return (
    <AdminShell locale="de" active="financePayments" returnPath="/de/admin/finanzen/zahlungen">
      <AdminPaymentsPage locale="de" />
    </AdminShell>
  );
}
