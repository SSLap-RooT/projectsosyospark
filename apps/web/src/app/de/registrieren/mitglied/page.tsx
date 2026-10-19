import type { Metadata } from 'next';
import { AuthLayout } from '../../../../features/auth/auth-layout';
import { RegisterForm } from '../../../../features/auth/register-form';
import { redirectIfAuthenticated } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mitglied', robots: { index: false, follow: false } };

export default async function Page() {
  await redirectIfAuthenticated('de');
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout
        mode="register"
        locale="de"
        messages={messages}
        title="Mitgliedskonto erstellen"
        lead={messages.auth.registerLead}
      >
        <RegisterForm locale="de" messages={messages} intent="member" />
      </AuthLayout>
    </>
  );
}
