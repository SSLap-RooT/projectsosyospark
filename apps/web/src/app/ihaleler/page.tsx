import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { AuctionsListPage } from '../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/ihaleler"
      active="auctions"
    >
      <AuctionsListPage locale="tr" />
    </AuthenticatedAppShell>
  );
}
