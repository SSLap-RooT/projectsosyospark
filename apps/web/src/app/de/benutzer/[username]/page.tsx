import {
  PublicProfileRoute,
  publicProfileMetadata,
  type PublicProfileRouteProps,
} from '../../../../features/public/public-profile-route';

export const dynamic = 'force-dynamic';

export function generateMetadata(props: PublicProfileRouteProps) {
  return publicProfileMetadata('de', props);
}

export default function Page({ params }: PublicProfileRouteProps) {
  return <PublicProfileRoute locale="de" params={params} />;
}
