import type { Metadata } from 'next';
import { AuthLayout } from '../../../../features/auth/auth-layout';
import { OperatorRegisterForm } from '../../../../features/auth/operator-register-form';
import { redirectIfAuthenticated } from '../../../../features/auth/require-auth';
import { HtmlLang } from '../../../../features/locale/html-lang';
import { getMessages } from '../../../../features/locale';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Business', robots: { index: false, follow: false } };

export default async function Page() {
  await redirectIfAuthenticated('en');
  const messages = getMessages('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthLayout
        locale="en"
        messages={messages}
        title="Business account"
        lead="Enter the business details. After registration you land on the Business panel, not the member feed."
      >
        <OperatorRegisterForm locale="en" messages={messages} kind="business" />
      </AuthLayout>
    </>
  );
}
