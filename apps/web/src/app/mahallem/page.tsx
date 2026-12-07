import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { NeighborhoodPage } from '../../features/neighborhoods/neighborhood-page';
import { getMessages } from '../../features/locale';
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      active="home"
      returnPath="/mahallem"
    >
      <NeighborhoodPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
