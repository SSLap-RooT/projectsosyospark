'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  sessionResponseSchema,
  type PremiumEntitlementSummary,
  type SessionUser,
} from '@sosyospark/contracts';
import { useOnlinePresence } from './use-online-presence';
import { ComposeProvider } from '../feed/compose-sheet';
import { authPath } from '../auth/routes';
import { cachedRequest } from '../auth/client-request-cache';
import { fetchUnreadCount, primeUnreadCount, NOTIFICATION_COUNT_CHANGED } from '../feed/feed-api';
import { fetchUnreadCounts } from '../messages/dm-api';
import { acquireRealtimeStream } from '../messages/realtime-stream';
import { MessengerProvider } from '../messages/messenger-dock';
import type { Locale, Messages } from '../locale';
import { MobileBottomNav, type MobileNavKey } from './mobile-bottom-nav';
import { MobileMenu } from './mobile-menu';
import { RightRail } from './right-rail';
import { SideNav } from './side-nav';
import { Topbar, type TopbarUser } from './topbar';
import type { ShellNavKey } from './shell-nav';

export interface ShellFrameProps {
  messages: Messages;
  locale: Locale;
  provinceLabel: string;
  districtLabel: string;
  homeHref: string;
  active: ShellNavKey;
  mobileActive?: MobileNavKey | undefined;
  user?: TopbarUser | null;
  premium?: PremiumEntitlementSummary;
  /** Hide the right rail on dense pages (admin-like tables, detail pages). */
  rail?: boolean;
  isAdmin?: boolean;
  composeUser?: SessionUser;
  children: ReactNode;
}

async function fetchManagesOrganization(): Promise<boolean> {
  return cachedRequest('shell:manages-organization', 60_000, async () => {
    const response = await fetch('/api/v1/organizations/mine?limit=1', {
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
    });
    if (!response.ok) return false;
    const payload = (await response.json()) as { organizations?: unknown[] };
    return (payload.organizations?.length ?? 0) > 0;
  });
}

async function fetchAuctionAccess(): Promise<boolean> {
  return cachedRequest('shell:auction-access', 60_000, async () => {
    const response = await fetch('/api/v1/auctions/access', {
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
    });
    if (!response.ok) return false;
    const payload = (await response.json()) as { allowed?: boolean };
    return Boolean(payload.allowed);
  });
}

/**
 * Single authenticated frame: topbar, left nav, main column, right rail and the
 * mobile tab bar. Notification counts and admin access live here so no page has
 * to re-implement them.
 */
export function ShellFrame({
  messages,
  locale,
  provinceLabel,
  districtLabel,
  homeHref,
  active,
  mobileActive,
  user,
  premium,
  rail = false,
  isAdmin: isAdminFromSession,
  composeUser,
  children,
}: ShellFrameProps) {
  const authenticated = Boolean(user);
  useOnlinePresence(authenticated);
  const [unreadCount, setUnreadCount] = useState(0);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);
  const messageCountRequest = useRef(0);
  const [notificationRevision, setNotificationRevision] = useState(0);
  const [messageRevision, setMessageRevision] = useState(0);
  const [isAdmin, setIsAdmin] = useState(Boolean(isAdminFromSession));
  const [managesOrganization, setManagesOrganization] = useState(false);
  const [canAccessAuctions, setCanAccessAuctions] = useState(false);

  useEffect(() => {
    if (isAdminFromSession !== undefined) setIsAdmin(isAdminFromSession);
  }, [isAdminFromSession]);

  const refreshNotificationCount = useCallback(
    (force = false) => {
      if (!authenticated) return;
      void fetchUnreadCount({ force })
        .then(setUnreadCount)
        .catch(() => undefined);
    },
    [authenticated],
  );

  const refreshMessageCount = useCallback(
    (force = false) => {
      if (!authenticated) return;
      const generation = ++messageCountRequest.current;
      void fetchUnreadCounts({ force })
        .then((counts) => {
          if (generation === messageCountRequest.current) setMessageUnreadCount(counts.total);
        })
        .catch(() => undefined);
    },
    [authenticated],
  );

  useEffect(() => {
    if (!authenticated) return undefined;
    let mounted = true;
    let accessGeneration = 0;
    let accessTimer: ReturnType<typeof setTimeout> | undefined;
    const refreshAccess = () => {
      const generation = ++accessGeneration;
      void fetch('/api/v1/auth/session', {
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      })
        .then(async (response) => {
          if (!response.ok) return;
          const session = sessionResponseSchema.safeParse(await response.json());
          if (mounted && generation === accessGeneration && session.success)
            setIsAdmin(session.data.user.platformRole !== 'standard_user');
        })
        .catch(() => undefined);
    };
    const queueAccessRefresh = () => {
      clearTimeout(accessTimer);
      accessTimer = setTimeout(refreshAccess, 250);
    };
    refreshAccess();
    window.addEventListener('focus', refreshAccess);
    refreshNotificationCount();
    refreshMessageCount();
    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'hidden') refreshNotificationCount(true);
    };
    const notificationPoll = window.setInterval(refreshWhenVisible, 60_000);
    window.addEventListener('focus', refreshWhenVisible);
    window.addEventListener(NOTIFICATION_COUNT_CHANGED, refreshWhenVisible);
    const cleanupPolling = () => {
      window.clearInterval(notificationPoll);
      window.removeEventListener('focus', refreshWhenVisible);
      window.removeEventListener(NOTIFICATION_COUNT_CHANGED, refreshWhenVisible);
      window.removeEventListener('focus', refreshAccess);
      clearTimeout(accessTimer);
    };

    /*
     * Organization management is only a real destination once the viewer owns or
     * staffs an organization, so ask the API instead of showing a dead entry.
     */
    void fetchManagesOrganization()
      .then((allowed) => {
        if (mounted) setManagesOrganization(allowed);
      })
      .catch(() => undefined);

    void fetchAuctionAccess()
      .then((allowed) => {
        if (mounted) setCanAccessAuctions(allowed);
      })
      .catch(() => undefined);

    if (typeof EventSource === 'undefined')
      return () => {
        mounted = false;
        cleanupPolling();
      };
    const stream = acquireRealtimeStream();
    const onNotificationCreated = (event: Event) => {
      queueAccessRefresh();
      try {
        const payload = JSON.parse(String((event as MessageEvent).data)) as {
          unreadCount?: unknown;
        };
        if (typeof payload.unreadCount === 'number') {
          primeUnreadCount(payload.unreadCount);
          setUnreadCount(payload.unreadCount);
        } else {
          refreshNotificationCount(true);
        }
      } catch {
        refreshNotificationCount(true);
      }
      setNotificationRevision((current) => current + 1);
    };
    const onNotificationInvalidated = () => {
      refreshNotificationCount(true);
      refreshMessageCount(true);
      setMessageRevision((current) => current + 1);
      setNotificationRevision((current) => current + 1);
    };
    const onMessage = () => {
      refreshMessageCount(true);
      setMessageRevision((current) => current + 1);
    };
    stream.addEventListener('notification.created', onNotificationCreated);
    stream.addEventListener('notification.unread_count_invalidated', onNotificationInvalidated);
    stream.addEventListener('unread_count.updated', onMessage);
    stream.addEventListener('unread_count.updated', queueAccessRefresh);
    stream.addEventListener('message.created', onMessage);
    stream.addEventListener('conversation.updated', onMessage);
    stream.addEventListener('open', () => {
      onMessage();
      refreshNotificationCount(true);
    });
    return () => {
      mounted = false;
      stream.close();
      cleanupPolling();
    };
  }, [authenticated, isAdminFromSession, refreshMessageCount, refreshNotificationCount]);

  const notificationsHref = authPath(locale, 'notifications');
  const profileHref = authenticated ? authPath(locale, 'profile') : undefined;
  const settingsHref = authenticated ? authPath(locale, 'security') : undefined;
  const loginHref = authenticated ? undefined : authPath(locale, 'login');
  const composeHref = `${homeHref}#composer`;
  const frameContent = (
    <div className="app">
      <a className="app-skip" href="#main-content">
        {messages.skipToContent}
      </a>

      <Topbar
        messages={messages}
        locale={locale}
        provinceLabel={provinceLabel}
        districtLabel={districtLabel}
        homeHref={homeHref}
        locationHref={authPath(locale, 'locationSettings')}
        notificationsHref={notificationsHref}
        messagesHref={authPath(locale, 'messages')}
        friendsHref={authPath(locale, 'friends')}
        unreadCount={unreadCount}
        messageUnreadCount={messageUnreadCount}
        notificationRevision={notificationRevision}
        messageRevision={messageRevision}
        onNotificationsChanged={() => refreshNotificationCount(true)}
        notificationsActive={active === 'notifications'}
        mobileMenu={
          authenticated ? (
            <MobileMenu locale={locale} messages={messages} active={active} isAdmin={isAdmin} />
          ) : null
        }
        {...(user !== undefined ? { user } : {})}
        {...(profileHref ? { profileHref } : {})}
        {...(settingsHref ? { settingsHref } : {})}
        {...(loginHref ? { loginHref } : {})}
      />

      <div className={`app-body${rail ? '' : ' app-body--wide'}`}>
        {authenticated ? (
          <div className="app-nav">
            <SideNav
              messages={messages}
              locale={locale}
              homeHref={homeHref}
              active={active}
              unreadCount={messageUnreadCount}
              isAdmin={isAdmin}
              managesOrganization={managesOrganization}
              canAccessAuctions={canAccessAuctions}
            />
          </div>
        ) : null}

        <main id="main-content" className="app-main" tabIndex={-1}>
          {children}
        </main>

        {rail ? (
          <aside className="app-rail" aria-label={messages.shell.discoverSection}>
            <RightRail messages={messages} locale={locale} {...(premium ? { premium } : {})} />
          </aside>
        ) : null}
      </div>

      <MobileBottomNav
        messages={messages}
        active={mobileActive}
        homeHref={homeHref}
        exploreHref={authPath(locale, 'explore')}
        eventsHref={authPath(locale, 'events')}
        composeHref={composeHref}
        {...(profileHref ? { profileHref } : {})}
        {...(loginHref ? { loginHref } : {})}
      />
    </div>
  );

  const frame = authenticated ? (
    <MessengerProvider locale={locale} unreadCount={messageUnreadCount}>
      {frameContent}
    </MessengerProvider>
  ) : (
    frameContent
  );

  if (!composeUser) {
    return frame;
  }

  return (
    <ComposeProvider messages={messages} locale={locale} user={composeUser}>
      {frame}
    </ComposeProvider>
  );
}
