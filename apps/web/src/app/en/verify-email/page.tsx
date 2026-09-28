import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { EmailVerificationPanel } from '../../../features/auth/email-verification-panel';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Verify your email address',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ token?: string | string[]; email?: string | string[] }>;
}

export default async function EnEmailVerificationPage({ searchParams }: PageProps) {
  const messages = getMessages('en');
  const params = await searchParams;
  const token = typeof params.token === 'string' ? params.token : '';
  const email = typeof params.email === 'string' ? params.email : '';
  return (
    <>
      <HtmlLang locale="en" />
      <AuthLayout
        locale="en"
        messages={messages}
        title={messages.emailVerification.title}
        lead={messages.emailVerification.lead}
      >
        <EmailVerificationPanel
          locale="en"
          messages={messages}
          token={token}
          initialEmail={email}
        />
      </AuthLayout>
    </>
  );
}
