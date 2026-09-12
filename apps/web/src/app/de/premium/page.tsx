import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { PremiumPage } from '../../../features/premium/premium-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/premium"
      active="premium"
    >
      <PremiumPage />
    </AuthenticatedAppShell>
  );
}
