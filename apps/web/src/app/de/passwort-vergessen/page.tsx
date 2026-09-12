import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { ForgotPasswordForm } from '../../../features/auth/forgot-password-form';
import { getPasswordResetCopy } from '../../../features/auth/password-reset-copy';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const metadata: Metadata = {
  title: 'Passwort vergessen',
  robots: { index: false, follow: false },
};

export default function DeForgotPasswordPage() {
  const messages = getMessages('de');
  const copy = getPasswordResetCopy('de');
  return (
    <>
      <HtmlLang locale="de" />
      <AuthLayout locale="de" messages={messages} title={copy.forgotTitle} lead={copy.forgotLead}>
        <ForgotPasswordForm locale="de" messages={messages} />
      </AuthLayout>
    </>
  );
}
