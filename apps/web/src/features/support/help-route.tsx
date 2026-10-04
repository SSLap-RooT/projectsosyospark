import { PageContainer, PageHeader } from '../../components/ui';
import { fetchSession } from '../auth/session';
import { getMessages, type Locale } from '../locale';
import { HtmlLang } from '../locale/html-lang';
import { LegalPage } from '../legal/legal-page';
import { AuthenticatedAppShell } from '../shell/authenticated-app-shell';
import { OperatorFrame } from '../operator/operator-frame';
import { HelpContent } from './help-page';
import { helpPath, supportCopy } from './support-copy';

export async function HelpRoute({ locale }: { locale: Locale }) {
  const session = await fetchSession();
  const t = supportCopy[locale];
  const content = (
    <PageContainer>
      <PageHeader title={t.help} lead={t.lead} />
      <HelpContent locale={locale} />
    </PageContainer>
  );
  if (session.authenticated) {
    const { user } = session;
    if (user.accountKind === 'business' || user.accountKind === 'institution') {
      return (
        <>
          <HtmlLang locale={locale} />
          <OperatorFrame
            locale={locale}
            messages={getMessages(locale)}
            kind={user.accountKind}
            section="settings"
            user={user}
          >
            {content}
          </OperatorFrame>
        </>
      );
    }
    return (
      <>
        <HtmlLang locale={locale} />
        <AuthenticatedAppShell
          locale={locale}
          messages={getMessages(locale)}
          active="settings"
          returnPath={helpPath(locale)}
          user={user}
          skipSurveyGate
        >
          {content}
        </AuthenticatedAppShell>
      </>
    );
  }
  return (
    <>
      <HtmlLang locale={locale} />
      <LegalPage title={t.help} lead={t.lead}>
        <HelpContent locale={locale} />
      </LegalPage>
    </>
  );
}
