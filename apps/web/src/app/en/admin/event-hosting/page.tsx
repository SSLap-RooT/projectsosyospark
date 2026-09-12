import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminHostingPage } from '../../../../features/event-hosting/event-hosting-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="hosting" returnPath="/en/admin/event-hosting">
      <AdminHostingPage locale="en" />
    </AdminShell>
  );
}
