import React, { useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  messageUnreadCountsSchema,
  unreadCountResponseSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import {
  IconArrowLeft,
  IconBell,
  IconCalendar,
  IconCompass,
  IconHome,
  IconInbox,
  IconMoon,
  IconPlusCircle,
  IconSearch,
  IconSun,
  IconUser,
} from './icons';
import { useTheme, useThemeControl } from './ui';
import { webCopy } from './web-copy';
import { useLocale, useMessages } from './locale';
import { useApp } from './app-context';
import { api } from './runtime';
import { Avatar } from './remote-media';
import { useLiveUpdate } from './live-updates';

export type ShellDestination =
  | 'feed'
  | 'explore'
  | 'compose'
  | 'events'
  | 'profile'
  | 'menu'
  | 'notifications'
  | 'messages'
  | 'search';
export function NativeShell({
  user,
  active,
  canGoBack,
  onBack,
  onNavigate,
  children,
}: React.PropsWithChildren<{
  user: SessionUser;
  active: string;
  canGoBack: boolean;
  onBack: () => void;
  onNavigate: (name: ShellDestination) => void;
}>) {
  const { locale } = useLocale(),
    messages = useMessages(),
    { revision } = useApp();
  const refreshCounts = useRef<() => Promise<void>>(async () => {});
  useLiveUpdate(
    (event) => /^(notification|message|dm|group_chat|unread_count)\./.test(event.type),
    () => void refreshCounts.current(),
  );
  const [counts, setCounts] = useState({ notifications: 0, messages: 0 });
  useEffect(() => {
    let active = true,
      pending = false;
    const refresh = async () => {
      if (pending || AppState.currentState !== 'active') return;
      pending = true;
      try {
        const [notices, inbox] = await Promise.all([
          api('/api/v1/notifications/unread-count', {}, unreadCountResponseSchema.parse),
          api('/api/v1/messages/unread-counts', {}, messageUnreadCountsSchema.parse),
        ]);
        if (active) setCounts({ notifications: notices.unreadCount, messages: inbox.total });
      } catch {
      } finally {
        pending = false;
      }
    };
    refreshCounts.current = refresh;
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user.id, revision]);
  const badge = (count: number, icon: React.ReactNode) => (
    <View>
      {icon}
      {count ? (
        <View
          style={{
            position: 'absolute',
            top: -6,
            right: -8,
            minWidth: 16,
            borderRadius: 10,
            backgroundColor: '#e8415b',
            paddingHorizontal: 3,
          }}
        >
          <Text style={{ color: '#fff', fontSize: 10, textAlign: 'center' }}>
            {count > 99 ? '99+' : count}
          </Text>
        </View>
      ) : null}
    </View>
  );
  const c = useTheme(),
    theme = useThemeControl();
  const current =
    active === 'feed'
      ? 'feed'
      : active === 'explore' || active === 'saved'
        ? 'explore'
        : active === 'events' || active === 'event'
          ? 'events'
          : ['profile', 'settings', 'notifications'].includes(active)
            ? 'profile'
            : active === 'compose'
              ? 'compose'
              : '';
  const tabs = [
    { name: 'feed', Icon: IconHome, title: webCopy[locale].mobileNav.home },
    { name: 'explore', Icon: IconCompass, title: webCopy[locale].mobileNav.explore },
    { name: 'compose', Icon: IconPlusCircle, title: `+ ${webCopy[locale].mobileNav.create}` },
    { name: 'events', Icon: IconCalendar, title: webCopy[locale].mobileNav.events },
    { name: 'profile', Icon: IconUser, title: webCopy[locale].mobileNav.profile },
  ] as const;
  const iconButton = (label: string, content: React.ReactNode, action: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={action}
      style={s.iconButton}
    >
      {content}
    </Pressable>
  );
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={[s.topbar, { backgroundColor: c.card, borderColor: c.border }]}>
        {canGoBack
          ? iconButton('Geri', <IconArrowLeft size={22} color={c.text} />, onBack)
          : iconButton(
              'Menü',
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Path
                  d="M4 6h16M4 12h16M4 18h16"
                  stroke={c.text}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>,
              () => onNavigate('menu'),
            )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="SosyoSpark Ana Sayfa"
          onPress={() => onNavigate('feed')}
          style={s.brand}
        >
          <Image
            source={require('../assets/sosyospark-logo.webp')}
            style={{ width: 28, height: 28 }}
          />
        </Pressable>
        <View style={{ flex: 1 }} />
        {iconButton(
          theme.dark ? 'Açık temaya geç' : 'Koyu temaya geç',
          theme.dark ? <IconSun size={20} color={c.text} /> : <IconMoon size={20} color={c.text} />,
          () => {
            const next = theme.dark ? 'light' : 'dark';
            theme.setMode(next);
            void api('/api/v1/profile/me', {
              method: 'PATCH',
              body: { themePreference: next },
            }).catch(() => {});
          },
        )}
        {iconButton(webCopy[locale].a11y.openSearch, <IconSearch size={22} color={c.text} />, () =>
          onNavigate('search'),
        )}
        {iconButton(
          `${messages.desktopNav.messages} · ${counts.messages}`,
          badge(counts.messages, <IconInbox size={22} color={c.text} />),
          () => onNavigate('messages'),
        )}
        {iconButton(
          `${webCopy[locale].a11y.openNotifications} · ${counts.notifications}`,
          badge(counts.notifications, <IconBell size={22} color={c.text} />),
          () => onNavigate('notifications'),
        )}
        {iconButton(
          webCopy[locale].a11y.openProfileMenu,
          <Avatar uri={user.profile.avatarUrl} name={user.profile.displayName} size={28} />,
          () => onNavigate('profile'),
        )}
      </View>
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
      <View
        accessibilityRole="tablist"
        style={[s.tabbar, { backgroundColor: c.card, borderColor: c.border }]}
      >
        {tabs.map(({ name, Icon, title }) => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityLabel={title}
            accessibilityState={{ selected: current === name }}
            onPress={() => onNavigate(name)}
            style={s.tab}
          >
            {current === name && !theme.dark ? (
              <View style={[s.dot, { backgroundColor: c.accent }]} />
            ) : null}
            <Icon
              size={name === 'compose' ? 26 : 24}
              color={current === name || name === 'compose' ? c.accent : c.muted}
            />
            <Text
              numberOfLines={1}
              style={[
                s.label,
                {
                  color: current === name || name === 'compose' ? c.accent : c.muted,
                  fontWeight: current === name ? '600' : '500',
                },
              ]}
            >
              {title}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  topbar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingHorizontal: 4,
  },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  brand: { minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  tabbar: { flexDirection: 'row', flexShrink: 0, minHeight: 56, borderTopWidth: 1 },
  tab: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  label: { fontFamily: 'PlusJakartaSans', fontSize: 10, lineHeight: 11 },
  dot: { position: 'absolute', width: 5.6, height: 5.6, borderRadius: 3, top: 3.2 },
});
