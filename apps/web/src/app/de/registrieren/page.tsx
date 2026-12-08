import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { AccountTypeSelector } from '../../../features/auth/account-type-selector';
import { redirectIfAuthenticated } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Registrieren',
  robots: { index: false, follow: false },
};

export default async function DeRegisterPage() {
  await redirectIfAuthenticated('de');
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout
        locale="de"
        messages={messages}
        title="Wie möchten Sie SosyoSpark beitreten?"
        lead="Wählen Sie einen Kontotyp."
      >
        <AccountTypeSelector locale="de" messages={messages} />
      </AuthLayout>
    </>
  );
}
