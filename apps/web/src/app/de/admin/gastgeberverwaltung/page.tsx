import { AdminShell } from '../../../../features/admin/admin-shell';
import { AdminHostingPage } from '../../../../features/event-hosting/event-hosting-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="hosting" returnPath="/de/admin/gastgeberverwaltung">
      <AdminHostingPage locale="de" />
    </AdminShell>
  );
}
