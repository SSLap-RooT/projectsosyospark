import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { LoginForm } from '../../../features/auth/login-form';
import { redirectIfAuthenticated } from '../../../features/auth/require-auth';
import { sanitizeReturnUrl } from '../../../features/auth/routes';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Anmelden',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ returnUrl?: string; passwordReset?: string }>;
}

export default async function DeLoginPage({ searchParams }: PageProps) {
  await redirectIfAuthenticated('de');
  const messages = getMessages('de');
  const params = await searchParams;
  const returnUrl = sanitizeReturnUrl(params.returnUrl, '');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout
        mode="login"
        locale="de"
        messages={messages}
        title={messages.auth.loginTitle}
        lead={messages.auth.loginLead}
      >
        <LoginForm
          locale="de"
          messages={messages}
          returnUrl={returnUrl}
          passwordReset={params.passwordReset === 'success'}
        />
      </AuthLayout>
    </>
  );
}
