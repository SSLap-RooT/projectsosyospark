import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { WalletTransactionsPage } from '../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/cuzdan/islemler"
      active="wallet"
    >
      <WalletTransactionsPage />
    </AuthenticatedAppShell>
  );
}
