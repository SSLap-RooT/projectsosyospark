import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminProvidersPage } from '../../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="en"
      active="financeProviders"
      returnPath="/en/admin/finance/payment-providers"
    >
      <AdminProvidersPage locale="en" />
    </AdminShell>
  );
}
