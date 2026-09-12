import { HtmlLang } from '../../../features/locale/html-lang';
import { buildDistrictPath, getMessages } from '../../../features/locale';
import { PostDetailPage } from '../../../features/feed/post-detail-page';
import { AuthenticatedAppShell } from '../../../features/shell/authenticated-app-shell';
import { requireAuth } from '../../../features/auth/require-auth';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('tr');
  const user = await requireAuth('tr', `/gonderi/${publicId}`);
  const homeHref = user.location
    ? buildDistrictPath('tr', user.location.provinceSlug, user.location.districtSlug)
    : '/';

  return (
    <>
      <HtmlLang locale="tr" />
      <AuthenticatedAppShell
        locale="tr"
        messages={messages}
        returnPath={`/gonderi/${publicId}`}
        active="home"
        user={user}
      >
        <PostDetailPage publicId={publicId} locale="tr" messages={messages} backHref={homeHref} />
      </AuthenticatedAppShell>
    </>
  );
}
