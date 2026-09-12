import type { Metadata } from 'next';
import { AuthLayout } from '../../../../features/auth/auth-layout';
import { OperatorRegisterForm } from '../../../../features/auth/operator-register-form';
import { redirectIfAuthenticated } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Unternehmen', robots: { index: false, follow: false } };

export default async function Page() {
  await redirectIfAuthenticated('de');
  const messages = getMessages('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout
        locale="de"
        messages={messages}
        title="Unternehmenskonto"
        lead="Geben Sie die Unternehmensdaten ein. Nach der Registrierung öffnet sich der Unternehmensbereich, nicht der Mitglieder-Feed."
      >
        <OperatorRegisterForm locale="de" messages={messages} kind="business" />
      </AuthLayout>
    </>
  );
}
