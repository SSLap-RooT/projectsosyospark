import { redirect } from 'next/navigation';

export default async function EnUserShowcaseRedirectPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  redirect(`/en/user/${encodeURIComponent(username)}?tab=showcase`);
}
