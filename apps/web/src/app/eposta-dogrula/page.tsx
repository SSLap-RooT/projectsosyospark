import type { Metadata } from 'next';
import { AuthLayout } from '../../features/auth/auth-layout';
import { EmailVerificationPanel } from '../../features/auth/email-verification-panel';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'E-posta adresini doğrula',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ token?: string | string[]; email?: string | string[] }>;
}

export default async function EmailVerificationPage({ searchParams }: PageProps) {
  const messages = getMessages('tr');
  const params = await searchParams;
  const token = typeof params.token === 'string' ? params.token : '';
  const email = typeof params.email === 'string' ? params.email : '';
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout
        locale="tr"
        messages={messages}
        title={messages.emailVerification.title}
        lead={messages.emailVerification.lead}
      >
        <EmailVerificationPanel
          locale="tr"
          messages={messages}
          token={token}
          initialEmail={email}
        />
      </AuthLayout>
    </>
  );
}
