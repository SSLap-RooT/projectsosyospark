import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AuthLayout } from '../../../../features/auth/auth-layout';
import { OnboardingLocation } from '../../../../features/auth/onboarding-location';
import { requireMemberOnboarding } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Standort',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function DeOnboardingLocationPage() {
  await requireMemberOnboarding('de', authPath('de', 'onboardingLocation'));
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout
        locale="de"
        messages={messages}
        title={messages.onboarding.locationTitle}
        lead={messages.onboarding.locationLead}
      >
        <Suspense>
          <OnboardingLocation locale="de" messages={messages} />
        </Suspense>
      </AuthLayout>
    </>
  );
}
