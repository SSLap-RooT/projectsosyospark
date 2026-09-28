import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { EmailVerificationPanel } from '../../../features/auth/email-verification-panel';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'E-Mail-Adresse bestätigen',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ token?: string | string[]; email?: string | string[] }>;
}

export default async function DeEmailVerificationPage({ searchParams }: PageProps) {
  const messages = getMessages('de');
  const params = await searchParams;
  const token = typeof params.token === 'string' ? params.token : '';
  const email = typeof params.email === 'string' ? params.email : '';
  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout
        locale="de"
        messages={messages}
        title={messages.emailVerification.title}
        lead={messages.emailVerification.lead}
      >
        <EmailVerificationPanel
          locale="de"
          messages={messages}
          token={token}
          initialEmail={email}
        />
      </AuthLayout>
    </>
  );
}
