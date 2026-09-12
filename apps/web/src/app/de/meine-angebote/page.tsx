import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { MyAuctionBidsPage } from '../../../features/auctions/auctions-pages';

export default async function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/meine-angebote"
      active="auctions"
    >
      <MyAuctionBidsPage locale="de" />
    </AuthenticatedAppShell>
  );
}
