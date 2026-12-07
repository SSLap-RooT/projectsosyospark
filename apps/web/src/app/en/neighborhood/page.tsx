import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { NeighborhoodPage } from '../../../features/neighborhoods/neighborhood-page';
import { getMessages } from '../../../features/locale';
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      active="home"
      returnPath="/en/neighborhood"
    >
      <NeighborhoodPage locale="en" />
    </AuthenticatedAppShell>
  );
}
