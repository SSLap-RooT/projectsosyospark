import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { WalletPage } from '../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/cuzdan"
      active="wallet"
    >
      <WalletPage />
    </AuthenticatedAppShell>
  );
}
