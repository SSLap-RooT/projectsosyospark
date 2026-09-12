import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { PremiumPage } from '../../../features/premium/premium-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/premium"
      active="premium"
    >
      <PremiumPage />
    </AuthenticatedAppShell>
  );
}
