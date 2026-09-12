import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { ForgotPasswordForm } from '../../../features/auth/forgot-password-form';
import { getPasswordResetCopy } from '../../../features/auth/password-reset-copy';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const metadata: Metadata = {
  title: 'Forgot password',
  robots: { index: false, follow: false },
};

export default function EnForgotPasswordPage() {
  const messages = getMessages('en');
  const copy = getPasswordResetCopy('en');
  return (
    <>
      <HtmlLang locale="en" />
      <AuthLayout locale="en" messages={messages} title={copy.forgotTitle} lead={copy.forgotLead}>
        <ForgotPasswordForm locale="en" messages={messages} />
      </AuthLayout>
    </>
  );
}
