import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { PremiumHistoryPage } from '../../../features/premium/premium-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/premium/gecmis"
      active="premium"
    >
      <PremiumHistoryPage />
    </AuthenticatedAppShell>
  );
}
