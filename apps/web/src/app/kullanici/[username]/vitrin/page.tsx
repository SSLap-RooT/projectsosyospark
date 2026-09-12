import { redirect } from 'next/navigation';

export default async function UserShowcaseRedirectPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  redirect(`/kullanici/${encodeURIComponent(username)}?tab=showcase`);
}
