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
    description: 'SosyoSpark UI-Vorschau',
  };
}

export default async function DeDistrictShellPage({ params }: PageProps) {
  const parsed = parseDistrictParams(await params);
  if (!parsed) {
    notFound();
  }

  const user = await requireMember('de', buildDistrictPath('de', parsed.province, parsed.district));
  if (!user.location) {
    redirect(authPath('de', 'onboardingLocation'));
  }
  if (
    user.location.provinceSlug !== parsed.province ||
    user.location.districtSlug !== parsed.district
  ) {
    redirect(buildDistrictPath('de', user.location.provinceSlug, user.location.districtSlug));
  }
  if (user.interestSurveyRequired && !user.interestSurveyCompleted) {
    redirect(authPath('de', 'onboardingInterests'));
  }

  return (
    <AppShell
      messages={getMessages('de')}
      locale="de"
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
