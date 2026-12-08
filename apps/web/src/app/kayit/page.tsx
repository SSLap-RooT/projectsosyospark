import type { Metadata } from 'next';
import { AuthLayout } from '../../features/auth/auth-layout';
import { AccountTypeSelector } from '../../features/auth/account-type-selector';
import { redirectIfAuthenticated } from '../../features/auth/require-auth';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kayıt',
  robots: { index: false, follow: false },
};

export default async function TrRegisterPage() {
  await redirectIfAuthenticated('tr');
  const messages = getMessages('tr');

  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout
        locale="tr"
        messages={messages}
        title="SosyoSpark'a nasıl katılmak istiyorsun?"
        lead="Hesap türünü seçerek başla."
      >
        <AccountTypeSelector locale="tr" messages={messages} />
      </AuthLayout>
    </>
  );
}
