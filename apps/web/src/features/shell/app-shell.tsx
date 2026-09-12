import type { PremiumEntitlementSummary, SessionUser } from '@sosyospark/contracts';
import type { ReactNode } from 'react';
import { FeedExperience } from '../feed/feed';
import { buildDistrictPath } from '../locale';
import type { Locale, Messages } from '../locale';
import { ShellFrame } from './shell-frame';
import { ShellPreview } from './shell-preview';
import { mobileNavKeyFor, type ShellNavKey } from './shell-nav';
import type { TopbarUser } from './topbar';

export interface AppShellProps {
  messages: Messages;
  province: string;
  district: string;
  locale?: Locale;
  /**
   * `undefined`/`null` — unauthenticated district shell.
   * object — authenticated shell with account menu and navigation.
   */
  user?: TopbarUser | null;
  feedUser?: SessionUser;
  premium?: PremiumEntitlementSummary;
  active?: ShellNavKey;
  /** Feed-style pages get the discovery rail; dense pages do not. */
  rail?: boolean;
  isAdmin?: boolean;
  children?: ReactNode;
}

function titleCaseSlug(value: string): string {
  return value
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function AppShell({
  messages,
  province,
  district,
  locale = 'tr',
  user,
  feedUser,
  premium,
  active = 'home',
  rail,
  isAdmin,
  children,
}: AppShellProps) {
  const homeHref = buildDistrictPath(locale, province, district);
  const authenticated = Boolean(user);
  const showRail = rail ?? (authenticated && active === 'home');
  const main =
    children ??
    (feedUser ? (
      <FeedExperience messages={messages} locale={locale} user={feedUser} />
    ) : (
      <ShellPreview
        messages={messages}
        locale={locale}
        provinceLabel={titleCaseSlug(province)}
        districtLabel={titleCaseSlug(district)}
      />
    ));

  return (
    <ShellFrame
      messages={messages}
      locale={locale}
      provinceLabel={titleCaseSlug(province)}
      districtLabel={titleCaseSlug(district)}
      homeHref={homeHref}
      active={active}
      mobileActive={mobileNavKeyFor(active)}
      rail={showRail}
      {...(user !== undefined ? { user } : {})}
      {...(feedUser ? { composeUser: feedUser } : {})}
      {...(premium ? { premium } : {})}
      {...(isAdmin !== undefined ? { isAdmin } : {})}
    >
      {main}
    </ShellFrame>
  );
}
