import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { postLoginPath } from '../../features/auth/account-kind';
import { fetchSession } from '../../features/auth/session';
import { LocationLaunch } from '../../features/pwa/location-launch';

export const metadata: Metadata = {
  title: 'SosyoSpark açılıyor',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const session = await fetchSession();
  const user = session.authenticated ? session.user : null;
  const accountPath = user ? postLoginPath(user, 'tr') : '/';
  if (
    user &&
    (user.accountKind !== 'member' ||
      !user.location ||
      (user.interestSurveyRequired && !user.interestSurveyCompleted))
  ) {
    redirect(accountPath);
  }
  const accountArea = user?.location
    ? {
        provinceSlug: user.location.provinceSlug,
        provinceName: user.location.provinceName,
        districtSlug: user.location.districtSlug,
        districtName: user.location.districtName,
      }
    : null;
  return <LocationLaunch accountArea={accountArea} accountPath={accountPath} />;
}
