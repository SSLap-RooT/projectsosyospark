import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { loadWebEnv } from '@sosyospark/config';
import type { Locale } from '../locale';
import { getMessages } from '../locale';
import { HtmlLang } from '../locale/html-lang';
import { fetchSession } from '../auth/session';
import { ShellFrame } from '../shell/shell-frame';
import { mobileNavKeyFor, type ShellNavKey } from '../shell/shell-nav';

export function publicApiBase(): string {
  return `${loadWebEnv().API_INTERNAL_URL}/api/v1/public`;
}

/**
 * Renders the full member/operator experience for signed-in users (unchanged
 * behavior, including onboarding and account-kind redirects) and a public,
 * indexable preview for everyone else — logged-out visitors and search
 * crawlers.
 */
export async function PublicDetailGate({
  locale,
  authed,
  active,
  fetchPreview,
  homeHref = '/',
}: {
  locale: Locale;
  authed: ReactNode;
  active: ShellNavKey;
  homeHref?: string;
  fetchPreview: () => Promise<{
    provinceLabel: string;
    districtLabel: string;
    node: ReactNode;
  } | null>;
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
  const preview = await fetchPreview();
  if (!preview) notFound();
  const messages = getMessages(locale);
  const mobileActive = mobileNavKeyFor(active);
  return (
    <>
      <HtmlLang locale={locale} />
      <ShellFrame
        messages={messages}
        locale={locale}
        provinceLabel={preview.provinceLabel}
        districtLabel={preview.districtLabel}
        homeHref={homeHref}
        active={active}
        {...(mobileActive ? { mobileActive } : {})}
        rail={false}
      >
        {preview.node}
      </ShellFrame>
    </>
  );
}
