import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { AuctionsListPage } from '../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/ausschreibungen"
      active="auctions"
    >
      <AuctionsListPage locale="de" />
    </AuthenticatedAppShell>
  );
}
