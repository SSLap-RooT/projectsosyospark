import type { Metadata } from 'next';
import { AuthLayout } from '../../features/auth/auth-layout';
import { ForgotPasswordForm } from '../../features/auth/forgot-password-form';
import { getPasswordResetCopy } from '../../features/auth/password-reset-copy';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';

export const metadata: Metadata = {
  title: 'Şifremi unuttum',
  robots: { index: false, follow: false },
};

export default function TrForgotPasswordPage() {
  const messages = getMessages('tr');
  const copy = getPasswordResetCopy('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout locale="tr" messages={messages} title={copy.forgotTitle} lead={copy.forgotLead}>
        <ForgotPasswordForm locale="tr" messages={messages} />
      </AuthLayout>
    </>
  );
}
