import { AdminShell } from '../../../features/admin/admin-shell';
import { AdminHostingPage } from '../../../features/event-hosting/event-hosting-pages';

export default async function Page() {
  return (
    <AdminShell locale="tr" active="hosting" returnPath="/yonetim/ev-sahipligi">
      <AdminHostingPage locale="tr" />
    </AdminShell>
  );
}
