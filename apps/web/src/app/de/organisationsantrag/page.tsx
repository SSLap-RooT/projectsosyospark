import { Suspense } from 'react';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { OrganizationApplyPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="de"
      messages={getMessages('de')}
      returnPath="/de/organisationsantrag"
      active="organizations"
    >
      <Suspense>
        <OrganizationApplyPage locale="de" />
      </Suspense>
    </AuthenticatedAppShell>
  );
}
