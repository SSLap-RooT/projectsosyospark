import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { AccountTypeSelector } from '../../../features/auth/account-type-selector';
import { redirectIfAuthenticated } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Register',
  robots: { index: false, follow: false },
};

export default async function EnRegisterPage() {
  await redirectIfAuthenticated('en');
  const messages = getMessages('en');

  return (
    <>
      <HtmlLang locale="en" />
      <AuthLayout
        locale="en"
        messages={messages}
        title="How do you want to join SosyoSpark?"
        lead="Choose an account type to continue."
      >
        <AccountTypeSelector locale="en" messages={messages} />
      </AuthLayout>
    </>
  );
}
