import { Suspense } from 'react';
import { AuthenticatedAppShell } from '../../features/shell/authenticated-app-shell';
import { getMessages } from '../../features/locale';
import { OrganizationApplyPage } from '../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="tr"
      messages={getMessages('tr')}
      returnPath="/kurulus-basvurusu"
      active="organizations"
    >
      <Suspense>
        <OrganizationApplyPage locale="tr" />
      </Suspense>
    </AuthenticatedAppShell>
  );
}
