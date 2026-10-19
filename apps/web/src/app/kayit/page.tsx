import type { Metadata } from 'next';
import { AuthLayout } from '../../features/auth/auth-layout';
import { AccountTypeSelector } from '../../features/auth/account-type-selector';
import { RegisterForm } from '../../features/auth/register-form';
import { redirectIfAuthenticated } from '../../features/auth/require-auth';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kayıt',
  robots: { index: false, follow: false },
};

export default async function TrRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const organization = (await searchParams).type === 'organization';
  await redirectIfAuthenticated('tr');
  const messages = getMessages('tr');

  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout
        mode={organization ? undefined : 'register'}
        locale="tr"
        messages={messages}
        title="SosyoSpark'a nasıl katılmak istiyorsun?"
        lead="Hesap türünü seçerek başla."
      >
        {organization ? (
          <AccountTypeSelector locale="tr" messages={messages} />
        ) : (
          <RegisterForm locale="tr" messages={messages} />
        )}
      </AuthLayout>
    </>
  );
}
