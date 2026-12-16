import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  createGroupPostRequestSchema,
  uploadPostMediaResponseSchema,
  type Group,
  type Post,
} from '@sosyospark/contracts';
import * as groups from './reference-api/groups';
import { useApp } from './app-context';
import { Query, Pages } from './screen-kit';
import { useMessages } from './locale';
import { useTheme, useThemeControl, useAction, Button, Txt } from './ui';
import { Avatar, RemoteImage } from './remote-media';
import {
  IconCalendar,
  IconChevronRight,
  IconComment,
  IconImage,
  IconMore,
  IconSend,
  IconSettings,
  IconSmile,
  IconUsers,
  IconVideo,
} from './icons';
import { ActionSheet } from './action-sheet';
import { chooseMedia, uploadMedia, NativeVideo } from './media';
import { useKeyboardFocus } from './keyboard-focus';
import { api } from './runtime';
import { dateTime } from './format';

export function NativeGroupPage({
  slug,
  renderPost,
}: {
  slug: string;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
}) {
  return (
    <Query identity={`group/${slug}`} load={() => groups.fetchGroup(slug)}>
      {(group, refresh) => (
        <GroupDetail key={group.slug} group={group} refresh={refresh} renderPost={renderPost} />
      )}
    </Query>
  );
}

function GroupDetail({
  group,
  refresh,
  renderPost,
}: {
  group: Group;
  refresh: () => void;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
}) {
  const c = useTheme(),
    { dark } = useThemeControl(),
    m = useMessages(),
    t = m.groups,
    { navigate } = useApp(),
    { busy, run } = useAction();
  const [tab, setTab] = useState('posts'),
    [more, setMore] = useState(false),
    [postsRevision, setPostsRevision] = useState(0);
  const member = group.viewerMembership?.status === 'active',
    banned = group.viewerMembership?.status === 'banned';
  const changed = () => {
    refresh();
    setPostsRevision((value) => value + 1);
  };
  const chat = () => navigate({ name: 'groupChat', group: group.slug, channel: 'genel' });
  const action = (label: string, icon: React.ReactNode, onPress: () => void, primary = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={[
        s.button,
        {
          backgroundColor: primary ? c.accent : dark ? '#2B303B' : c.card,
          borderColor: primary || !dark ? c.accent : '#2B303B',
          opacity: busy ? 0.5 : 1,
        },
      ]}
    >
      {icon}
      <Text
        style={[
          s.text,
          { color: primary ? c.onAccent : dark ? c.text : c.accent, fontWeight: '600' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
  const note = banned
    ? t.bannedNote
    : group.status === 'draft'
      ? t.draftNote
      : group.status === 'pending_approval'
        ? t.pendingNote
        : group.status === 'rejected'
          ? t.rejectedNote
          : group.status === 'changes_requested'
            ? t.changesNote
            : null;
  const panel = (children: React.ReactNode) => (
    <View style={[s.panel, { backgroundColor: c.card, borderColor: c.border }]}>{children}</View>
  );
  const about = panel(
    <>
      <Text style={[s.panelTitle, { color: c.text, borderColor: c.border }]}>{t.about}</Text>
      {group.viewerCanManage && Date.now() - Date.parse(group.createdAt) < 604800000 ? (
        <>
          <Txt>
            İlk hafta · Karşılama metni ve kurallarını paylaş. Anketle uygun günü seç ve grubun
            adına buluşma planla.
          </Txt>
          <Button title="Buluşma planla" onPress={() => navigate({ name: 'eventCreate' })} />
        </>
      ) : null}
      <Button secondary title="Grubun etkinliklerine bak" onPress={() => setTab('events')} />
      <Text style={[s.text, { color: c.muted, padding: 20 }]}>{group.description}</Text>
    </>,
  );
  return (
    <View style={{ marginHorizontal: -4, gap: 16 }}>
      <View style={[s.panel, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={{ height: 120, backgroundColor: '#449AD9' }}>
          {group.coverUrl ? (
            <RemoteImage uri={group.coverUrl} style={{ width: '100%', height: 120 }} />
          ) : null}
        </View>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ marginTop: -48, padding: 3, borderRadius: 60, backgroundColor: c.card }}>
              <Avatar uri={group.avatarUrl} name={group.name} size={112} />
            </View>
            <View style={{ flex: 1, minWidth: 0, paddingTop: 8, gap: 4 }}>
              <Text
                accessibilityRole="header"
                style={[s.text, { fontSize: 20, lineHeight: 24, fontWeight: '700', color: c.text }]}
              >
                {group.name}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                <Text style={[s.text, { color: c.muted }]}>
                  {t.categoryLabels[group.category.slug as keyof typeof t.categoryLabels] ??
                    group.category.nameKey}{' '}
                  · {group.scope === 'province' ? t.scopeProvince : t.scopeDistrict}
                </Text>
                <Text style={[s.text, { color: c.muted }]}>
                  {group.memberCount} {t.members}
                </Text>
                <Text style={[s.text, { color: c.muted }]}>
                  {group.postCount} {t.posts}
                </Text>
                {group.friendsInGroupCount > 0 ? (
                  <Text style={[s.text, { color: c.muted }]}>
                    {m.social.friendsInGroup.replace('{n}', String(group.friendsInGroupCount))}
                  </Text>
                ) : null}
              </View>
              <Text
                style={[
                  s.text,
                  {
                    alignSelf: 'flex-start',
                    fontSize: 12,
                    lineHeight: 18,
                    borderRadius: 20,
                    paddingHorizontal: 8,
                    backgroundColor:
                      group.status === 'active' ? (dark ? '#173B32' : '#E4F4EE') : c.bg,
                    color: group.status === 'active' ? (dark ? '#90D8BD' : '#287660') : c.muted,
                  },
                ]}
              >
                {group.status === 'active' ? '● ' : ''}
                {m.states[group.status] ?? group.status}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {group.status === 'active' && !member && !banned
              ? action(
                  t.join,
                  <IconUsers size={16} color={c.onAccent} />,
                  () =>
                    void run(async () => {
                      await groups.joinGroup(group.slug);
                      changed();
                    }),
                  true,
                )
              : null}
            {member &&
            ['active', 'draft', 'pending_approval', 'changes_requested'].includes(group.status)
              ? action(t.openChat, <IconComment size={17} color={c.onAccent} />, chat, true)
              : null}
            {group.viewerCanSubmit
              ? action(
                  t.submit,
                  null,
                  () =>
                    void run(async () => {
                      await groups.submitGroup(group.slug);
                      changed();
                    }),
                )
              : null}
            {group.viewerCanManage
              ? action(t.manage, <IconSettings size={16} color={c.accent} />, () =>
                  navigate({ name: 'groupManage', slug: group.slug }),
                )
              : null}
            {member ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Grup seçenekleri"
                onPress={() => setMore(true)}
                style={s.iconButton}
              >
                <IconMore size={20} color={c.muted} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          style={{ flexGrow: 0, borderTopWidth: 1, borderColor: c.border }}
          contentContainerStyle={{ paddingHorizontal: 4, gap: 2 }}
        >
          {[
            { id: 'posts', label: t.tabPosts },
            { id: 'about', label: t.tabAbout },
            { id: 'members', label: t.tabMembers },
            { id: 'events', label: t.tabEvents },
            ...(member ? [{ id: 'chat', label: t.tabChat }] : []),
          ].map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: tab === item.id }}
              onPress={() => (item.id === 'chat' ? chat() : setTab(item.id))}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                justifyContent: 'center',
                borderBottomWidth: 2,
                borderColor: tab === item.id ? c.accent : 'transparent',
              }}
            >
              <Text
                style={[
                  s.text,
                  {
                    color: tab === item.id ? c.accent : c.muted,
                    fontWeight: tab === item.id ? '600' : '400',
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {group.spokespersons.length
        ? panel(
            <>
              <Text style={[s.panelTitle, { color: c.text, borderColor: c.border }]}>
                {t.spokespersons}
              </Text>
              {group.spokespersons.map((person) => (
                <Pressable
                  key={person.username}
                  accessibilityRole="button"
                  accessibilityLabel={person.displayName}
                  onPress={() => navigate({ name: 'profile', username: person.username })}
                  style={s.member}
                >
                  <Avatar name={person.displayName} size={36} />
                  <View style={{ flex: 1 }}>
                    <Txt>{person.displayName}</Txt>
                    <Txt muted>
                      @{person.username} · {t.spokespersonRole}
                    </Txt>
                  </View>
                </Pressable>
              ))}
            </>,
          )
        : null}
      {note ? panel(<Text style={[s.text, { color: c.muted, padding: 16 }]}>{note}</Text>) : null}
      {tab === 'about'
        ? panel(<Text style={[s.text, { color: c.muted, padding: 20 }]}>{group.description}</Text>)
        : null}
      {tab === 'members' ? (
        <Query
          embedded
          identity={`${group.slug}/members`}
          load={() => groups.fetchGroupMembers(group.slug)}
        >
          {(members) =>
            members.length ? (
              panel(
                members.map((person) => (
                  <Pressable
                    key={person.username}
                    accessibilityRole="button"
                    accessibilityLabel={person.displayName}
                    onPress={() => navigate({ name: 'profile', username: person.username })}
                    style={[s.member, { borderColor: c.border, borderBottomWidth: 1 }]}
                  >
                    <Avatar uri={person.avatarUrl} name={person.displayName} size={48} />
                    <View style={{ flex: 1 }}>
                      <Txt>{person.displayName}</Txt>
                      <Txt muted>
                        @{person.username} · {t.roleLabels[person.role]}
                      </Txt>
                    </View>
                  </Pressable>
                )),
              )
            ) : (
              <Txt muted>Henüz bir üye yok.</Txt>
            )
          }
        </Query>
      ) : null}
      {tab === 'events' ? (
        <Query
          embedded
          identity={`${group.slug}/events`}
          load={() => groups.fetchGroupManagedEvents(group.slug)}
        >
          {(events) =>
            events.length ? (
              <View style={{ gap: 12 }}>
                {events.map((event) => (
                  <Pressable
                    key={event.publicId}
                    accessibilityRole="button"
                    accessibilityLabel={event.title}
                    onPress={() => navigate({ name: 'event', slug: event.slug })}
                    style={[s.panel, s.member, { backgroundColor: c.card, borderColor: c.border }]}
                  >
                    <View
                      style={{
                        width: 52,
                        height: 52,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 8,
                        backgroundColor: c.bg,
                      }}
                    >
                      <IconCalendar size={22} color={c.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt>{event.title}</Txt>
                      <Txt muted>{dateTime(event.startsAt)}</Txt>
                      <Txt muted>{m.states[event.status] ?? event.status}</Txt>
                    </View>
                    <IconChevronRight size={18} color={c.muted} />
                  </Pressable>
                ))}
              </View>
            ) : (
              panel(<Text style={[s.text, { padding: 20, color: c.muted }]}>{t.emptyEvents}</Text>)
            )
          }
        </Query>
      ) : null}
      {tab === 'posts' ? (
        <View style={{ gap: 20 }}>
          {member && group.status === 'active' ? (
            <GroupComposer group={group} onSaved={changed} />
          ) : !member && group.status === 'active' ? (
            panel(<Text style={[s.text, { color: c.muted, padding: 16 }]}>{t.joinNote}</Text>)
          ) : null}
          <Pages
            embedded
            identity={`${group.slug}/posts/${postsRevision}`}
            load={async (cursor) => {
              const data = await groups.fetchGroupPosts(group.slug, cursor);
              return { items: data.posts, nextCursor: data.nextCursor };
            }}
            itemKey={(post) => post.publicId}
            empty={t.emptyPosts}
            render={(post, reload) =>
              renderPost(post, () => {
                reload();
                refresh();
              })
            }
          />
          {about}
        </View>
      ) : null}
      <ActionSheet visible={more} title="Grup seçenekleri" onClose={() => setMore(false)}>
        <Button
          secondary
          title={t.leave}
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await groups.leaveGroup(group.slug);
              setMore(false);
              changed();
            })
          }
        />
      </ActionSheet>
    </View>
  );
}

const emojis = ['👋', '👍', '❤️', '😂', '🎉', '🔥', '✅', '👀', '🙏', '😊', '😮', '💯'] as const;
export function GroupComposer({ group, onSaved }: { group: Group; onSaved: () => void }) {
  const c = useTheme(),
    m = useMessages(),
    { user } = useApp(),
    focus = useKeyboardFocus(),
    { busy, run } = useAction();
  const [body, setBody] = useState(''),
    [emoji, setEmoji] = useState(false),
    [media, setMedia] = useState<{ token: string; uri: string; video: boolean }[]>([]);
  const limit = Math.min(4, user.premium.postMediaLimit);
  const canPost = group.status === 'active' && group.viewerMembership?.status === 'active';
  const pick = (video: boolean) =>
    void run(async () => {
      const asset = await chooseMedia(video ? 'video' : false);
      if (!asset) return;
      const uploaded = await uploadMedia(
        '/api/v1/posts/media',
        asset,
        uploadPostMediaResponseSchema.parse,
      );
      setMedia((old) => [
        ...old,
        { token: uploaded.mediaToken, uri: asset.uri, video: uploaded.media.mediaType === 'video' },
      ]);
    });
  const tool = (label: string, Icon: typeof IconImage, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy || disabled}
      onPress={onPress}
      style={[s.iconButton, { opacity: busy || disabled ? 0.45 : 1 }]}
    >
      <Icon size={22} color={c.accent} />
    </Pressable>
  );
  return (
    <View style={[s.panel, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={{ flexDirection: 'row', padding: 12, gap: 12, alignItems: 'flex-start' }}>
        <Avatar uri={user.profile.avatarUrl} name={user.profile.displayName} size={44} />
        <TextInput
          accessibilityLabel={m.groups.postPlaceholder}
          placeholder={m.groups.postPlaceholder}
          placeholderTextColor={c.muted}
          multiline
          maxLength={2000}
          editable={!busy && canPost}
          value={body}
          onChangeText={setBody}
          onFocus={(e) => focus(e.nativeEvent.target)}
          style={[
            s.text,
            { flex: 1, minHeight: 42, paddingVertical: 8, textAlignVertical: 'top', color: c.text },
          ]}
        />
      </View>
      {media.map((item) => (
        <View key={item.token} style={{ padding: 12, gap: 8 }}>
          {item.video ? (
            <NativeVideo local uri={item.uri} />
          ) : (
            <Image
              source={{ uri: item.uri }}
              style={{ width: '100%', height: 180, borderRadius: 8 }}
            />
          )}
          <Button
            secondary
            title="Kaldır"
            disabled={busy}
            onPress={() => setMedia((old) => old.filter((v) => v.token !== item.token))}
          />
        </View>
      ))}
      {emoji ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 12 }}>
          {emojis.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={value}
              onPress={() => {
                setBody((old) => `${old}${value}`.slice(0, 2000));
                setEmoji(false);
              }}
              style={s.iconButton}
            >
              <Text style={{ fontSize: 24 }}>{value}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: 8,
          borderTopWidth: 1,
          borderColor: c.border,
        }}
      >
        {tool(m.feed.addImages, IconImage, () => pick(false), media.length >= limit || !canPost)}
        {tool(m.feed.addVideo, IconVideo, () => pick(true), media.length >= limit || !canPost)}
        {tool(m.feed.addEmoji, IconSmile, () => setEmoji(!emoji), !canPost)}
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={m.groups.post}
          disabled={busy || !canPost || (!body.trim() && !media.length)}
          onPress={() =>
            void run(async () => {
              await api(`/api/v1/groups/${encodeURIComponent(group.slug)}/posts`, {
                method: 'POST',
                body: createGroupPostRequestSchema.parse({
                  scope: group.scope,
                  body: body.trim() || null,
                  mediaTokens: media.map((item) => item.token),
                }),
              });
              setBody('');
              setMedia([]);
              onSaved();
            })
          }
          style={[
            s.button,
            {
              backgroundColor: c.accent,
              borderColor: c.accent,
              opacity: busy || !canPost || (!body.trim() && !media.length) ? 0.45 : 1,
            },
          ]}
        >
          <IconSend size={16} color={c.onAccent} />
          <Text style={[s.text, { color: c.onAccent, fontWeight: '600' }]}>{m.groups.post}</Text>
        </Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  text: { fontFamily: 'PlusJakartaSans', fontSize: 14, lineHeight: 23.8 },
  panel: { borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  panelTitle: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    fontSize: 18,
    lineHeight: 30.6,
    fontFamily: 'PlusJakartaSans',
    fontWeight: '600',
    borderBottomWidth: 1,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 68,
  },
});
