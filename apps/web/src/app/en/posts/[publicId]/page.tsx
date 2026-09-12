import { HtmlLang } from '../../../../features/locale/html-lang';
import { buildDistrictPath, getMessages } from '../../../../features/locale';
import { PostDetailPage } from '../../../../features/feed/post-detail-page';
import { AuthenticatedAppShell } from '../../../../features/shell/authenticated-app-shell';
import { requireAuth } from '../../../../features/auth/require-auth';

export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const messages = getMessages('en');
  const user = await requireAuth('en', `/en/posts/${publicId}`);
  const homeHref = user.location
    ? buildDistrictPath('en', user.location.provinceSlug, user.location.districtSlug)
    : '/en';

  return (
    <>
      <HtmlLang locale="en" />
      <AuthenticatedAppShell
        locale="en"
        messages={messages}
        returnPath={`/en/posts/${publicId}`}
        active="home"
        user={user}
      >
        <PostDetailPage publicId={publicId} locale="en" messages={messages} backHref={homeHref} />
      </AuthenticatedAppShell>
    </>
  );
}
