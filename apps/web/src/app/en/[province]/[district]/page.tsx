import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AppShell } from '../../../../features/shell/app-shell';
import { buildDistrictPath, getMessages } from '../../../../features/locale';
import { parseDistrictParams } from '../../../../lib/district-params';
import { requireMember } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';

interface PageProps {
  params: Promise<{ province: string; district: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { province, district } = await params;
  return {
    title: `${province} / ${district}`,
    description: 'SosyoSpark UI preview',
  };
}

export default async function EnDistrictShellPage({ params }: PageProps) {
  const parsed = parseDistrictParams(await params);
  if (!parsed) {
    notFound();
  }

  const user = await requireMember('en', buildDistrictPath('en', parsed.province, parsed.district));
  if (!user.location) {
    redirect(authPath('en', 'onboardingLocation'));
  }
  if (
    user.location.provinceSlug !== parsed.province ||
    user.location.districtSlug !== parsed.district
  ) {
    redirect(buildDistrictPath('en', user.location.provinceSlug, user.location.districtSlug));
  }
  if (user.interestSurveyRequired && !user.interestSurveyCompleted) {
    redirect(authPath('en', 'onboardingInterests'));
  }

  return (
    <AppShell
      messages={getMessages('en')}
      locale="en"
      province={parsed.province}
      district={parsed.district}
      user={{
        displayName: user.profile.displayName,
        username: user.profile.username,
        avatarUrl: user.profile.avatarUrl,
      }}
      premium={user.premium}
      isAdmin={user.platformRole !== 'standard_user'}
      feedUser={user}
    />
  );
}
