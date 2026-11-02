import type { ReactNode } from 'react';
import type { Locale } from '../locale';
import { getMessages } from '../locale';
import { HtmlLang } from '../locale/html-lang';
import { fetchSession } from '../auth/session';
import { ShellFrame } from '../shell/shell-frame';
import { mobileNavKeyFor, type ShellNavKey } from '../shell/shell-nav';

/**
 * Same contract as PublicDetailGate, for list pages: the signed-in experience is
 * passed in untouched, and an anonymous visitor gets a public, indexable list
 * inside the frame instead of a 307 to the login screen.
 */
export async function PublicListGate({
  locale,
  authed,
  active,
  node,
}: {
  locale: Locale;
  authed: ReactNode;
  active: ShellNavKey;
  node: ReactNode;
}) {
  const session = await fetchSession();
  if (session.authenticated) {
    return (
      <>
        <HtmlLang locale={locale} />
        {authed}
      </>
    );
  }
  const messages = getMessages(locale);
  const mobileActive = mobileNavKeyFor(active);
  return (
    <>
      <HtmlLang locale={locale} />
      <ShellFrame
        messages={messages}
        locale={locale}
        provinceLabel=""
        districtLabel=""
        homeHref="/"
        active={active}
        {...(mobileActive ? { mobileActive } : {})}
        rail={false}
      >
        {node}
      </ShellFrame>
    </>
  );
}
