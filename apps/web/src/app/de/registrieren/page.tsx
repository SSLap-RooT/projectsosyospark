import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { AccountTypeSelector } from '../../../features/auth/account-type-selector';
import { RegisterForm } from '../../../features/auth/register-form';
import { redirectIfAuthenticated } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Registrieren',
  robots: { index: false, follow: false },
};

export default async function DeRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const organization = (await searchParams).type === 'organization';
  await redirectIfAuthenticated('de');
  const messages = getMessages('de');

  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout
        mode={organization ? undefined : 'register'}
        locale="de"
        messages={messages}
        title="Wie möchten Sie SosyoSpark beitreten?"
        lead="Wählen Sie einen Kontotyp."
      >
        {organization ? (
          <AccountTypeSelector locale="de" messages={messages} />
        ) : (
          <RegisterForm locale="de" messages={messages} />
        )}
      </AuthLayout>
    </>
  );
}
