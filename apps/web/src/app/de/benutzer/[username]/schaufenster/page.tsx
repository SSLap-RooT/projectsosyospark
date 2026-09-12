import { redirect } from 'next/navigation';

export default async function DeUserShowcaseRedirectPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  redirect(`/de/benutzer/${encodeURIComponent(username)}?tab=showcase`);
}
