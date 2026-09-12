import { redirect } from 'next/navigation';
import { requireAuth } from '../../../../features/auth/require-auth';
import { authPath } from '../../../../features/auth/routes';
import { buildDistrictPath } from '../../../../features/locale';
import { StoryPage } from '../../../../features/feed/story-page';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const user = await requireAuth('de', `/de/geschichten/${publicId}`);
  if (!user.location) {
    redirect(authPath('de', 'onboardingLocation'));
  }

  return (
    <StoryPage
      publicId={publicId}
      locale="de"
      backHref={buildDistrictPath('de', user.location.provinceSlug, user.location.districtSlug)}
    />
  );
}
