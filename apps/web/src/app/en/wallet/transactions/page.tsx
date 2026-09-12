import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { WalletTransactionsPage } from '../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/wallet/transactions"
      active="wallet"
    >
      <WalletTransactionsPage />
    </AuthenticatedAppShell>
  );
}
