'use client';

import { BenefitsContext } from '../premium/benefits-context';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  sessionResponseSchema,
  type PremiumEntitlementSummary,
  type SessionUser,
} from '@sosyospark/contracts';
import { incomingSoundKey, notificationSound } from './notification-sound';
import { useOnlinePresence } from './use-online-presence';
import { ComposeProvider } from '../feed/compose-sheet';
import { authPath } from '../auth/routes';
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

async function fetchAuctionAccess(): Promise<boolean> {
  const response = await fetch('/api/v1/auctions/access', {
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) return false;
  const payload = (await response.json()) as { allowed?: boolean };
  return Boolean(payload.allowed);
}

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
  premium: initialPremium,
  rail = false,
  isAdmin: isAdminFromSession,
  composeUser,
  children,
}: ShellFrameProps) {
  const authenticated = Boolean(user);
  const [fresh, setFresh] = useState<{
    initial: typeof initialPremium;
    value: PremiumEntitlementSummary;
  }>();
  const premium = fresh && fresh.initial === initialPremium ? fresh.value : initialPremium;
  const memberId = composeUser?.id;

  useOnlinePresence(authenticated);
  const [unreadCount, setUnreadCount] = useState(0);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);
  const messageCountRequest = useRef(0);
  const [notificationRevision, setNotificationRevision] = useState(0);
  const [messageRevision, setMessageRevision] = useState(0);
  const [isAdmin, setIsAdmin] = useState(Boolean(isAdminFromSession));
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
          if (mounted && generation === accessGeneration && session.success) {
            setIsAdmin(session.data.user.platformRole !== 'standard_user');
            if (memberId && memberId === session.data.user.id) {
              const value = session.data.user.premium;
              setFresh((old) =>
                JSON.stringify(old?.initial === initialPremium ? old?.value : initialPremium) ===
                  JSON.stringify(value) && old?.initial === initialPremium
                  ? old
                  : { initial: initialPremium, value },
              );
            }
          }
        })
        .catch(() => undefined);
      void fetchAuctionAccess()
        .then((allowed) => {
          if (mounted && generation === accessGeneration) setCanAccessAuctions(allowed);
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
    const notificationPoll = window.setInterval(() => {
      refreshWhenVisible();
      if (memberId && document.visibilityState !== 'hidden') refreshAccess();
    }, 60_000);
    window.addEventListener('focus', refreshWhenVisible);
    window.addEventListener(NOTIFICATION_COUNT_CHANGED, refreshWhenVisible);
    const cleanupPolling = () => {
      window.clearInterval(notificationPoll);
      window.removeEventListener('focus', refreshWhenVisible);
      window.removeEventListener(NOTIFICATION_COUNT_CHANGED, refreshWhenVisible);
      window.removeEventListener('focus', refreshAccess);
      clearTimeout(accessTimer);
    };

    if (typeof EventSource === 'undefined')
      return () => {
        mounted = false;
        cleanupPolling();
      };
    const stream = acquireRealtimeStream();
    const sound = notificationSound();
    const announce = (event: Event) => {
      const key = incomingSoundKey(event);
      if (key) sound.play(key);
    };
    stream.addEventListener('notification.created', announce);
    stream.addEventListener('message.created', announce);
    stream.addEventListener('group_chat.message.created', announce);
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
      sound.dispose();
      stream.close();
      cleanupPolling();
    };
  }, [
    authenticated,
    isAdminFromSession,
    refreshMessageCount,
    refreshNotificationCount,
    initialPremium,
    memberId,
  ]);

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
            <MobileMenu
              locale={locale}
              messages={messages}
              active={active}
              isAdmin={isAdmin}
              canAccessAuctions={canAccessAuctions}
            />
          ) : null
        }
        {...(user !== undefined ? { user } : {})}
        {...(profileHref ? { profileHref } : {})}
        {...(settingsHref ? { settingsHref } : {})}
        {...(loginHref ? { loginHref } : {})}
      />

      <div className={`app-body${rail ? '' : ' app-body--wide'}`}>
        {/* Misafirde de aynı iskelet görünür; bağlantılar giriş ekranına düşer. */}
        <div className="app-nav">
          <SideNav
            messages={messages}
            locale={locale}
            homeHref={homeHref}
            active={active}
            unreadCount={messageUnreadCount}
            isAdmin={isAdmin}
            canAccessAuctions={canAccessAuctions}
          />
        </div>

        <main id="main-content" className="app-main" tabIndex={-1}>
          {children}
        </main>

        {rail ? (
          <aside className="app-rail" aria-label={messages.shell.discoverSection}>
            <RightRail
              showNeighborhood={active === 'home' && Boolean(composeUser)}
              messages={messages}
              locale={locale}
              {...(premium ? { premium } : {})}
            />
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
    <BenefitsContext.Provider value={premium}>
      <ComposeProvider
        messages={messages}
        locale={locale}
        user={
          premium && premium !== composeUser.premium ? { ...composeUser, premium } : composeUser
        }
      >
        {frame}
      </ComposeProvider>
    </BenefitsContext.Provider>
  );
}
