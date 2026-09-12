import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="de" active="chatRules" returnPath="/de/admin/moderation/chat-regeln">
      <AdminPage locale="de" view="chatRules" />
    </AdminShell>
  );
}
