import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminProvidersPage } from '../../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="de"
      active="financeProviders"
      returnPath="/de/admin/finanzen/zahlungsanbieter"
    >
      <AdminProvidersPage locale="de" />
    </AdminShell>
  );
}
