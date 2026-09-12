import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { AuctionsListPage } from '../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/auctions"
      active="auctions"
    >
      <AuctionsListPage locale="en" />
    </AuthenticatedAppShell>
  );
}
