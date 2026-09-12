import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AppShell } from '../../../features/shell/app-shell';
import { buildDistrictPath, getMessages } from '../../../features/locale';
import { parseDistrictParams } from '../../../lib/district-params';
import { requireMember } from '../../../features/auth/require-auth';
import { authPath } from '../../../features/auth/routes';

interface PageProps {
  params: Promise<{ province: string; district: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { province, district } = await params;
  return {
    title: `${province} / ${district}`,
    description: 'SosyoSpark arayüz önizlemesi',
  };
}

export default async function DistrictShellPage({ params }: PageProps) {
  const raw = await params;
  const parsed = parseDistrictParams(raw);
  if (!parsed) {
    notFound();
  }

  // Reserved first segments handled by dedicated routes / middleware.
  if (parsed.province === 'en' || parsed.province === 'de' || parsed.province === 'tr') {
    notFound();
  }

  const user = await requireMember('tr', buildDistrictPath('tr', parsed.province, parsed.district));
  if (!user.location) {
    redirect(authPath('tr', 'onboardingLocation'));
  }
  if (
    user.location.provinceSlug !== parsed.province ||
    user.location.districtSlug !== parsed.district
  ) {
    redirect(buildDistrictPath('tr', user.location.provinceSlug, user.location.districtSlug));
  }
  if (user.interestSurveyRequired && !user.interestSurveyCompleted) {
    redirect(authPath('tr', 'onboardingInterests'));
  }

  return (
    <AppShell
      messages={getMessages('tr')}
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
