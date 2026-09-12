import type { AccountKind, SessionUser } from '@sosyospark/contracts';
import { buildDistrictPath, type Locale } from '../locale';
import { authPath } from './routes';

export function postLoginPath(user: SessionUser, locale: Locale): string {
  if (user.accountKind === 'business') {
    return authPath(locale, 'businessPanel');
  }
  if (user.accountKind === 'institution') {
    return authPath(locale, 'institutionPanel');
  }
  if (user.hasLocation && user.location) {
    if (user.interestSurveyRequired && !user.interestSurveyCompleted) {
      return authPath(locale, 'onboardingInterests');
    }
    return buildDistrictPath(locale, user.location.provinceSlug, user.location.districtSlug);
  }
  return authPath(locale, 'onboardingLocation');
}

export function isMemberAccount(user: Pick<SessionUser, 'accountKind'>): boolean {
  return user.accountKind === 'member';
}

export function isOperatorAccount(
  user: Pick<SessionUser, 'accountKind'>,
): user is Pick<SessionUser, 'accountKind'> & { accountKind: 'business' | 'institution' } {
  return user.accountKind === 'business' || user.accountKind === 'institution';
}

export function resolvePostLoginPath(user: SessionUser, locale: Locale, returnUrl: string): string {
  const landing = postLoginPath(user, locale);
  if (user.accountKind !== 'member') {
    return landing;
  }
  return returnUrl || landing;
}

export type { AccountKind };
