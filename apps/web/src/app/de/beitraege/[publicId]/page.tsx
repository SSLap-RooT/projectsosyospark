import { HtmlLang } from '../../../../features/locale/html-lang';
import { buildDistrictPath, getMessages } from '../../../../features/locale';
import { PostDetailPage } from '../../../../features/feed/post-detail-page';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { requireAuth } from '../../../../features/auth/require-auth';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('de');
  const user = await requireAuth('de', `/de/beitraege/${publicId}`);
  const homeHref = user.location
    ? buildDistrictPath('de', user.location.provinceSlug, user.location.districtSlug)
    : '/de';

  return (
    <>
      <HtmlLang locale="de" />
      <AuthenticatedAppShell
        locale="de"
        messages={messages}
        returnPath={`/de/beitraege/${publicId}`}
        active="home"
        user={user}
      >
        <PostDetailPage publicId={publicId} locale="de" messages={messages} backHref={homeHref} />
      </AuthenticatedAppShell>
    </>
  );
}
