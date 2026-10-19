import type { Metadata } from 'next';
import { AuthLayout } from '../../features/auth/auth-layout';
import { LoginForm } from '../../features/auth/login-form';
import { redirectIfAuthenticated } from '../../features/auth/require-auth';
import { sanitizeReturnUrl } from '../../features/auth/routes';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Giriş',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ returnUrl?: string; passwordReset?: string }>;
}

export default async function TrLoginPage({ searchParams }: PageProps) {
  await redirectIfAuthenticated('tr');
  const messages = getMessages('tr');
  const params = await searchParams;
  const returnUrl = sanitizeReturnUrl(params.returnUrl, '');

  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout
        mode="login"
        locale="tr"
        messages={messages}
        title={messages.auth.loginTitle}
        lead={messages.auth.loginLead}
      >
        <LoginForm
          locale="tr"
          messages={messages}
          returnUrl={returnUrl}
          passwordReset={params.passwordReset === 'success'}
        />
      </AuthLayout>
    </>
  );
}
