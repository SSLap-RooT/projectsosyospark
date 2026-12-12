import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { UserBadge } from '@sosyospark/contracts';
import { useTheme, useThemeControl, Txt } from './ui';
import { useLocale, useMessages } from './locale';
import { RemoteImage } from './remote-media';
import { IconCalendar, IconCheck, IconChevronRight, IconGroups, IconTag, IconUsers } from './icons';
import { parseDateValue } from './date-value';

export function ProfileBadgeStrip({ badges }: { badges: UserBadge[] }) {
  const c = useTheme(),
    { dark } = useThemeControl(),
    { locale } = useLocale();
  const [selected, setSelected] = useState<UserBadge | null>(null);
  if (!badges.length) return null;
  return (
    <>
      <View style={s.badges}>
        {badges.map((badge) => (
          <Pressable
            key={badge.slug}
            accessibilityRole="button"
            accessibilityLabel={badge.name[locale]}
            onPress={() => setSelected(badge)}
            style={[s.badge, { backgroundColor: dark ? '#2B303B' : '#F3F7FB' }]}
          >
            {badge.iconUrl ? (
              <RemoteImage
                uri={badge.iconUrl}
                resizeMode="contain"
                style={{ width: 28, height: 28 }}
              />
            ) : (
              <BadgeGlyph category={badge.category} />
            )}
          </Pressable>
        ))}
      </View>
      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rozet bilgisini kapat"
          onPress={() => setSelected(null)}
          style={s.overlay}
        >
          {selected ? (
            <View style={[s.tooltip, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[s.name, { color: c.text }]}>{selected.name[locale]}</Text>
              <Txt>{selected.description[locale]}</Txt>
              <Txt muted>
                {parseDateValue(selected.earnedAt)?.toLocaleDateString(
                  locale === 'tr' ? 'tr-TR' : locale,
                ) ?? '—'}
              </Txt>
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}
function BadgeGlyph({ category }: { category: UserBadge['category'] }) {
  const c = useTheme();
  const Icon =
    category === 'event'
      ? IconCalendar
      : category === 'community'
        ? IconGroups
        : category === 'social'
          ? IconUsers
          : category === 'campaign'
            ? IconTag
            : IconCheck;
  return <Icon size={24} color={c.accent} />;
}
export function ProfileGroupList({
  groups,
  onOpen,
}: {
  groups: { slug: string; name: string; memberCount: number }[];
  onOpen: (slug: string) => void;
}) {
  const c = useTheme(),
    { dark } = useThemeControl(),
    m = useMessages();
  return (
    <View style={[s.groupPanel, { borderColor: c.border, backgroundColor: c.card }]}>
      {groups.length ? (
        groups.map((group) => (
          <Pressable
            key={group.slug}
            accessibilityRole="button"
            accessibilityLabel={`${group.name}, ${group.memberCount} ${m.shell.memberCount}`}
            onPress={() => onOpen(group.slug)}
            style={[s.group, { borderColor: c.border }]}
          >
            <View style={[s.visual, { backgroundColor: dark ? '#17344B' : '#E1F2FF' }]}>
              <IconGroups size={22} color={c.accent} />
            </View>
            <View style={{ flex: 1, gap: 4.8 }}>
              <Text numberOfLines={2} style={[s.groupTitle, { color: c.text }]}>
                {group.name}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4.8 }}>
                <IconUsers size={15} color={c.muted} />
                <Text style={[s.meta, { color: c.muted }]}>
                  {group.memberCount} {m.shell.memberCount}
                </Text>
              </View>
            </View>
            <IconChevronRight size={18} color={c.muted} />
          </Pressable>
        ))
      ) : (
        <View style={{ alignItems: 'center', gap: 8, padding: 20 }}>
          <IconGroups size={24} color={c.muted} />
          <Txt large>{m.social.tabGroups}</Txt>
          <Txt muted>{m.social.emptyProfileGroups}</Txt>
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  badge: { width: 44, height: 44, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  overlay: {
    flex: 1,
    padding: 24,
    backgroundColor: '#00000055',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tooltip: { width: '100%', maxWidth: 320, padding: 16, borderRadius: 8, borderWidth: 1, gap: 8 },
  name: { fontFamily: 'PlusJakartaSans', fontSize: 14, lineHeight: 20, fontWeight: '600' },
  groupPanel: { padding: 20, borderWidth: 1, borderRadius: 8, gap: 12 },
  group: {
    minHeight: 84,
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  visual: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupTitle: { fontFamily: 'PlusJakartaSans', fontSize: 14, fontWeight: '600', lineHeight: 18.2 },
  meta: { fontFamily: 'PlusJakartaSans', fontSize: 14, lineHeight: 18.9 },
});
