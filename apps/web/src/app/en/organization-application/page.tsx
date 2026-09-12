import { Suspense } from 'react';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { getMessages } from '../../../features/locale';
import { OrganizationApplyPage } from '../../../features/organizations/organizations-pages';

export default function Page() {
  return (
    <AuthenticatedAppShell
      locale="en"
      messages={getMessages('en')}
      returnPath="/en/organization-application"
      active="organizations"
    >
      <Suspense>
        <OrganizationApplyPage locale="en" />
      </Suspense>
    </AuthenticatedAppShell>
  );
}
