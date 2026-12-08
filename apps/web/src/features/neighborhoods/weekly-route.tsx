import type { Metadata } from 'next';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { fetchSession } from '../auth/session';
import { buildDistrictPath, getMessages, type Locale } from '../locale';
import { AuthenticatedAppShell } from '../shell/authenticated-app-shell';
import { PublicDetailGate, publicApiBase } from '../public/public-detail-gate';
import { WeeklyQuestionDetail } from './weekly-poll';
import { weeklyPath } from './shared';
import { isOperatorAccount, postLoginPath } from '../auth/account-kind';
import { OperatorFrame } from '../operator/operator-frame';

export const loadWeeklyQuestion = cache(async (id: string): Promise<WeeklyQuestion | null> => {
  const response = await fetch(
    publicApiBase() + '/weekly-questions?post=' + encodeURIComponent(id),
    { cache: 'no-store' },
  );
  if (!response.ok) return null;
  const rows = (await response.json()) as WeeklyQuestion[];
  return rows[0] ?? null;
});
export async function weeklyMetadata(locale: Locale, id: string): Promise<Metadata> {
  const q = await loadWeeklyQuestion(id);
  return {
    title: q ? q.question + ' · SosyoSpark' : 'SosyoSpark',
    alternates: { canonical: weeklyPath(locale, id) },
  };
}
export async function WeeklyQuestionRoute({ locale, id }: { locale: Locale; id: string }) {
  const q = await loadWeeklyQuestion(id);
  if (!q) notFound();
  const session = await fetchSession();
  const location = session.authenticated ? session.user.location : null;
  const homeHref = buildDistrictPath(
    locale,
    location?.provinceSlug ?? q.provinceSlug,
    location?.districtSlug ?? q.districtSlug,
  );
  if (session.authenticated && isOperatorAccount(session.user)) {
    return (
      <OperatorFrame
        locale={locale}
        messages={getMessages(locale)}
        kind={session.user.accountKind}
        section="home"
        user={session.user}
      >
        <WeeklyQuestionDetail
          id={id}
          locale={locale}
          authenticated
          canVote={false}
          homeHref={postLoginPath(session.user, locale)}
        />
      </OperatorFrame>
    );
  }
  return (
    <PublicDetailGate
      locale={locale}
      active="home"
      homeHref={homeHref}
      authed={
        <AuthenticatedAppShell
          locale={locale}
          messages={getMessages(locale)}
          returnPath={weeklyPath(locale, id)}
          active="home"
          rail={false}
        >
          <WeeklyQuestionDetail
            id={id}
            locale={locale}
            authenticated
            canVote={location?.districtId === q.districtId}
            homeHref={homeHref}
          />
        </AuthenticatedAppShell>
      }
      fetchPreview={async () => ({
        provinceLabel: q.district.split(' · ')[0] ?? '',
        districtLabel: q.district.split(' · ')[1] ?? '',
        node: (
          <WeeklyQuestionDetail
            id={id}
            locale={locale}
            authenticated={false}
            canVote={false}
            homeHref={homeHref}
          />
        ),
      })}
    />
  );
}
