import type { Metadata } from 'next';
import { AuthLayout } from '../../features/auth/auth-layout';
import { ResetPasswordForm } from '../../features/auth/reset-password-form';
import { getPasswordResetCopy } from '../../features/auth/password-reset-copy';
import { HtmlLang } from '../../features/locale/html-lang';
import { getMessages } from '../../features/locale';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Yeni şifre oluştur',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function TrResetPasswordPage({ searchParams }: PageProps) {
  const messages = getMessages('tr');
  const copy = getPasswordResetCopy('tr');
  const params = await searchParams;
  const token = typeof params.token === 'string' ? params.token : '';
  return (
    <>
      <HtmlLang locale="tr" />
      <AuthLayout locale="tr" messages={messages} title={copy.resetTitle} lead={copy.resetLead}>
        <ResetPasswordForm locale="tr" messages={messages} token={token} />
      </AuthLayout>
    </>
  );
}
