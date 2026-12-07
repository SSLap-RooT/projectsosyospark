import {
  PublicProfileRoute,
  publicProfileMetadata,
  type PublicProfileRouteProps,
} from '../../../features/public/public-profile-route';

export const dynamic = 'force-dynamic';

export function generateMetadata(props: PublicProfileRouteProps) {
  return publicProfileMetadata('tr', props);
}

export default function Page({ params }: PublicProfileRouteProps) {
  return <PublicProfileRoute locale="tr" params={params} />;
}
