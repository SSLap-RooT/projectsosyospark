import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { OnboardingLocation } from '../../../features/auth/onboarding-location';
import { requireMemberOnboarding } from '../../../features/auth/require-auth';
import { authPath } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Konum',
  robots: { index: false, follow: false },
  other: {
    'Cache-Control': 'no-store',
  },
};

export default async function TrOnboardingLocationPage() {
  await requireMemberOnboarding('tr', authPath('tr', 'onboardingLocation'));
  const messages = getMessages('tr');

  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout
        locale="tr"
        messages={messages}
        title={messages.onboarding.locationTitle}
        lead={messages.onboarding.locationLead}
      >
        <Suspense>
          <OnboardingLocation locale="tr" messages={messages} />
        </Suspense>
      </AuthLayout>
    </>
  );
}
