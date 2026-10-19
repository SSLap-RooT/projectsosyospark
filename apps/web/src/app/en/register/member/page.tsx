import type { Metadata } from 'next';
import { AuthLayout } from '../../../../features/auth/auth-layout';
import { RegisterForm } from '../../../../features/auth/register-form';
import { redirectIfAuthenticated } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Member', robots: { index: false, follow: false } };

export default async function Page() {
  await redirectIfAuthenticated('en');
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthLayout
        mode="register"
        locale="en"
        messages={messages}
        title="Create member account"
        lead={messages.auth.registerLead}
      >
        <RegisterForm locale="en" messages={messages} intent="member" />
      </AuthLayout>
    </>
  );
}
