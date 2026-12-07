import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { NeighborhoodPage } from '../../../features/neighborhoods/neighborhood-page';
import { getMessages } from '../../../features/locale';
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      active="home"
      returnPath="/de/nachbarschaft"
    >
      <NeighborhoodPage locale="de" />
    </AuthenticatedAppShell>
  );
}
