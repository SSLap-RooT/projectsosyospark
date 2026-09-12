import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../../features/locale';
import { PremiumHistoryPage } from '../../../../features/premium/premium-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/premium/history"
      active="premium"
    >
      <PremiumHistoryPage />
    </AuthenticatedAppShell>
  );
}
