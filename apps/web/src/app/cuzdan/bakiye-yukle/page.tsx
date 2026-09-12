import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { WalletTopupPage } from '../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/cuzdan/bakiye-yukle"
      active="wallet"
    >
      <WalletTopupPage />
    </AuthenticatedAppShell>
  );
}
