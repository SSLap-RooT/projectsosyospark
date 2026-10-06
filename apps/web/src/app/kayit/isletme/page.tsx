import type { Metadata } from 'next';
import { AuthLayout } from '../../../features/auth/auth-layout';
import { OperatorRegisterForm } from '../../../features/auth/operator-register-form';
import { redirectIfAuthenticated } from '../../../features/auth/require-auth';
import { HtmlLang } from '../../../features/locale/html-lang';
import { getMessages } from '../../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'İşletme kaydı',
  robots: { index: false, follow: false },
};

export default async function Page() {
  await redirectIfAuthenticated('tr');
  const messages = getMessages('tr');
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout
        locale="tr"
        messages={messages}
        title="İşletme hesabı"
        lead="İşletme bilgilerinizi girip e-posta adresinizi doğrulayın. Ardından panelde logo ve belgelerinizi yükleyerek başvurunuzu tamamlayın."
      >
        <OperatorRegisterForm locale="tr" messages={messages} kind="business" />
      </AuthLayout>
    </>
  );
}
