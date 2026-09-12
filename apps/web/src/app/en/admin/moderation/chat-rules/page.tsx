import { AdminShell } from '../../../../../features/admin/admin-shell';
import { AdminPage } from '../../../../../features/admin/admin-pages';

export default async function Page() {
  return (
    <AdminShell locale="en" active="chatRules" returnPath="/en/admin/moderation/chat-rules">
      <AdminPage locale="en" view="chatRules" />
    </AdminShell>
  );
}
