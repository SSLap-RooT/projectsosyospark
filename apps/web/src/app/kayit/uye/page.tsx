import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { RegisterForm } from '../../../features/auth/register-form';
import { redirectIfAuthenticated } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Üye kaydı',
  robots: { index: false, follow: false },
};

export default async function Page() {
  await redirectIfAuthenticated('tr');
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout
        mode="register"
        locale="tr"
        messages={messages}
        title="Üye ol"
        lead={messages.auth.registerLead}
      >
        <RegisterForm locale="tr" messages={messages} intent="member" />
      </AuthLayout>
    </>
  );
}
