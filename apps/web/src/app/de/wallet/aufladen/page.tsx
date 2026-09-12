import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { WalletTopupPage } from '../../../../features/finance/finance-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/wallet/aufladen"
      active="wallet"
    >
      <WalletTopupPage />
    </AuthenticatedAppShell>
  );
}
