import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminProvidersPage } from '../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AdminShell
      locale="tr"
      active="financeProviders"
      returnPath="/yonetim/finans/odeme-saglayicilari"
    >
      <AdminProvidersPage locale="tr" />
    </AdminShell>
  );
}
