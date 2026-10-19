import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { AccountTypeSelector } from '../../../features/auth/account-type-selector';
import { RegisterForm } from '../../../features/auth/register-form';
import { redirectIfAuthenticated } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Register',
  robots: { index: false, follow: false },
};

export default async function EnRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const organization = (await searchParams).type === 'organization';
  await redirectIfAuthenticated('en');
  const messages = getMessages('en');

  return (
    <>
      <HtmlLang locale="en" />
      <AuthLayout
        mode={organization ? undefined : 'register'}
        locale="en"
        messages={messages}
        title="How do you want to join SosyoSpark?"
        lead="Choose an account type to continue."
      >
        {organization ? (
          <AccountTypeSelector locale="en" messages={messages} />
        ) : (
          <RegisterForm locale="en" messages={messages} />
        )}
      </AuthLayout>
    </>
  );
}
