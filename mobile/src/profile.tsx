import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import {
  feedResponseSchema,
  friendsResponseSchema,
  getPublicUserProfileResponseSchema,
  profileEventsResponseSchema,
  profileGroupsResponseSchema,
  storyArchiveResponseSchema,
  showcaseItemsResponseSchema,
  sessionUserSchema,
  type PublicUserProfile,
  type SessionUser,
  type Post,
  type UserSummary,
} from '@sosyospark/contracts';
import type { Route } from '../App';
import { api } from './runtime';
import { errorMessage } from './api-client';
import { DataResource } from './data';
import { Avatar, RemoteImage } from './remote-media';
import { NativeVideo, chooseMedia, uploadMedia } from './media';
import { StoryViewer } from './stories';
import { Button, Card, Txt, styles, useAction, useTheme } from './ui';
import { appendUnique, profilePanelPath, profileTabs, type ProfileTab } from './profile-data';
import {
  IconCalendar,
  IconUser,
  IconUsers,
  IconGroups,
  IconStory,
  IconHash,
  IconShoppingBag,
  IconImage,
} from './icons';

const icons = {
  posts: IconCalendar,
  about: IconUser,
  friends: IconUsers,
  events: IconCalendar,
  groups: IconGroups,
  stories: IconStory,
  interests: IconHash,
  showcase: IconShoppingBag,
};

export function NativeProfile({
  username,
  viewer,
  revision,
  navigate,
  onSaved,
  renderActions,
  renderPost,
}: {
  username: string;
  viewer: SessionUser;
  revision: number;
  navigate: (route: Route) => void;
  onSaved: (user: SessionUser) => void;
  renderActions: (profile: PublicUserProfile, refresh: () => void) => React.ReactNode;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
}) {
  const c = useTheme();
  const [tab, setTab] = useState<ProfileTab>('posts'),
    [reload, setReload] = useState(0);
  const own = viewer.profile.username === username;
  const [hasShowcase, setHasShowcase] = useState(own && viewer.premium.isPremium);
  useEffect(() => {
    const controller = new AbortController();
    void api(
      `/api/v1/showcase/items/user/${encodeURIComponent(username)}`,
      { signal: controller.signal },
      showcaseItemsResponseSchema.parse,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setHasShowcase(
          data.items.some((item) => ['active', 'reserved', 'sold'].includes(item.status)) ||
            (data.isOwner && data.accessState !== 'expired') ||
            (own && viewer.premium.isPremium),
        );
      })
      .catch(() => {});
    return () => controller.abort();
  }, [username, own, viewer.premium.isPremium, reload, revision]);
  const { busy, run } = useAction();
  const refresh = () => setReload((v) => v + 1);
  const changePhoto = (kind: 'avatar' | 'cover') =>
    void run(async () => {
      const asset = await chooseMedia(false);
      if (!asset) return;
      const user = await uploadMedia(`/api/v1/profile/${kind}`, asset, (value) =>
        sessionUserSchema.parse((value as { user: unknown }).user),
      );
      onSaved(user);
      refresh();
    });
  const photoButton = (kind: 'avatar' | 'cover') => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        kind === 'cover' ? 'Kapak fotoğrafını değiştir' : 'Profil fotoğrafını değiştir'
      }
      disabled={busy}
      onPress={() => changePhoto(kind)}
      style={[s.photoButton, { backgroundColor: c.card, borderColor: c.border }]}
    >
      <IconImage size={20} color={c.text} />
    </Pressable>
  );
  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={false} onRefresh={refresh} tintColor={c.accent} />
      }
    >
      <DataResource
        embedded
        path={`/api/v1/users/${encodeURIComponent(username)}`}
        revision={revision + reload}
        parse={getPublicUserProfileResponseSchema.parse}
      >
        {({ user: profile }) => (
          <>
            <View style={[s.header, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={[s.cover, { backgroundColor: c.border }]}>
                {profile.coverUrl ? (
                  <RemoteImage
                    uri={profile.coverUrl}
                    style={s.cover}
                    accessibilityLabel="Kapak fotoğrafı"
                  />
                ) : null}
                {own ? photoButton('cover') : null}
              </View>
              <View style={s.identity}>
                <View style={[s.avatar, { borderColor: c.card, backgroundColor: c.card }]}>
                  <Avatar
                    uri={profile.avatar.avatarUrl}
                    name={profile.displayName}
                    size={92}
                    square
                  />
                  {own ? photoButton('avatar') : null}
                </View>
                <Txt large>{profile.displayName}</Txt>
                <Txt muted>@{profile.username}</Txt>
                {profile.location ? (
                  <Txt muted>
                    {profile.location.districtName} · {profile.location.provinceName}
                  </Txt>
                ) : null}
                <Txt muted>
                  Üyelik tarihi: {new Date(profile.memberSince).toLocaleDateString('tr-TR')}
                </Txt>
                <View style={[styles.row, { justifyContent: 'center' }]}>
                  {profile.badges.map((b) => (
                    <View key={b.slug} style={styles.row}>
                      {b.iconUrl ? (
                        <RemoteImage uri={b.iconUrl} style={{ width: 24, height: 24 }} />
                      ) : null}
                      <Txt>{b.name.tr}</Txt>
                    </View>
                  ))}
                </View>
                {profile.friendCount !== null ? <Txt>{profile.friendCount} arkadaş</Txt> : null}
                {own ? (
                  <View style={styles.row}>
                    <Button
                      secondary
                      title="Sosyal Pasaport"
                      onPress={() => navigate({ name: 'passport' })}
                    />
                    <Button
                      title="Profili düzenle"
                      onPress={() => navigate({ name: 'editProfile' })}
                    />
                  </View>
                ) : (
                  renderActions(profile, refresh)
                )}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator accessibilityRole="tablist">
                {profileTabs
                  .filter(([key]) => key !== 'showcase' || hasShowcase)
                  .map(([key, label]) => {
                    const Icon = icons[key];
                    return (
                      <Pressable
                        key={key}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: tab === key }}
                        onPress={() => setTab(key)}
                        style={[s.tab, { borderColor: tab === key ? c.accent : 'transparent' }]}
                      >
                        <Icon size={24} color={tab === key ? c.link : c.muted} />
                        <Text
                          style={{
                            color: tab === key ? c.link : c.muted,
                            fontFamily: 'PlusJakartaSans',
                            fontSize: 13,
                          }}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
              </ScrollView>
            </View>
            <ProfilePanel
              key={`${username}/${tab}/${reload}/${revision}`}
              profile={profile}
              tab={tab}
              own={own}
              navigate={navigate}
              renderPost={renderPost}
            />
          </>
        )}
      </DataResource>
    </ScrollView>
  );
}

function PagedList<T>({
  path,
  parse,
  items,
  itemKey,
  render,
  empty,
}: {
  path: string;
  parse: (value: unknown) => { nextCursor: string | null };
  items: (value: unknown) => T[];
  itemKey: (item: T) => string;
  render: (item: T, refresh: () => void) => React.ReactNode;
  empty: string;
}) {
  const [list, setList] = useState<T[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState<unknown>(null),
    [reload, setReload] = useState(0);
  const generation = useRef(0),
    pending = useRef(false),
    controller = useRef<AbortController | null>(null);
  const refs = useRef({ parse, items });
  refs.current = { parse, items };
  const refresh = () => setReload((v) => v + 1);
  const load = async (next: string | null, current: number) => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setError(null);
    const request = new AbortController();
    controller.current = request;
    try {
      const value = await api(`${path}${next ? `&cursor=${encodeURIComponent(next)}` : ''}`, {
        signal: request.signal,
      });
      const parsed = refs.current.parse(value);
      if (current !== generation.current) return;
      const incoming = refs.current.items(value);
      setList((old) => (next ? appendUnique(old, incoming, itemKey) : incoming));
      setCursor(parsed.nextCursor);
    } catch (e) {
      if (current === generation.current) setError(e);
    } finally {
      if (current === generation.current) {
        pending.current = false;
        setLoading(false);
      }
    }
  };
  useEffect(() => {
    const current = ++generation.current;
    pending.current = false;
    setList([]);
    setCursor(null);
    void load(null, current);
    return () => {
      generation.current++;
      controller.current?.abort();
    };
    // Parsers and item selectors are held in refs; path/reload define a new list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, reload]);
  return (
    <View style={{ gap: 12 }}>
      {error ? (
        <Card>
          <Txt>{errorMessage(error)}</Txt>
          <Button
            secondary
            title="Yeniden dene"
            onPress={() => {
              if (cursor && list.length) void load(cursor, generation.current);
              else refresh();
            }}
          />
        </Card>
      ) : null}
      {list.map((item) => (
        <React.Fragment key={itemKey(item)}>{render(item, refresh)}</React.Fragment>
      ))}
      {loading ? (
        <ActivityIndicator />
      ) : !error && !list.length ? (
        <Card>
          <Txt muted>{empty}</Txt>
        </Card>
      ) : null}
      {cursor ? (
        <Button
          secondary
          title="Daha fazla göster"
          disabled={loading}
          onPress={() => void load(cursor, generation.current)}
        />
      ) : null}
    </View>
  );
}

function ProfilePanel({
  profile,
  tab,
  own,
  navigate,
  renderPost,
}: {
  profile: PublicUserProfile;
  tab: ProfileTab;
  own: boolean;
  navigate: (route: Route) => void;
  renderPost: (post: Post, refresh: () => void) => React.ReactNode;
}) {
  const path = profilePanelPath(profile.username, tab);
  const [selectedStory, setSelectedStory] = useState<string | null>(null);
  if (tab === 'about')
    return (
      <Card>
        <Txt large translateText>
          Hakkında
        </Txt>
        <Txt>{profile.bio || 'Henüz bir açıklama eklenmemiş.'}</Txt>
      </Card>
    );
  if (tab === 'interests')
    return (
      <Card>
        <Txt large translateText>
          İlgi alanları
        </Txt>
        {profile.interests.map((interest) => (
          <Txt key={interest.publicId}>#{interest.name}</Txt>
        ))}
        {!profile.interests.length ? (
          <Txt muted translateText>
            Henüz ilgi alanı eklenmemiş.
          </Txt>
        ) : null}
        {own ? (
          <Button
            secondary
            title="İlgi alanlarını düzenle"
            onPress={() => navigate({ name: 'interests' })}
          />
        ) : null}
      </Card>
    );
  if (!path) return null;
  if (tab === 'posts')
    return (
      <PagedList<Post>
        path={path}
        parse={feedResponseSchema.parse}
        items={(v) => feedResponseSchema.parse(v).posts}
        itemKey={(p) => p.publicId}
        render={renderPost}
        empty="Henüz bir paylaşım yok."
      />
    );
  if (tab === 'friends' && profile.friendCount === null)
    return (
      <Card>
        <Txt muted translateText>
          Arkadaş listesi gizli.
        </Txt>
      </Card>
    );
  if (tab === 'friends')
    return (
      <PagedList<UserSummary>
        path={path}
        parse={friendsResponseSchema.parse}
        items={(v) => friendsResponseSchema.parse(v).friends}
        itemKey={(f) => f.username}
        empty="Henüz gösterilecek arkadaş yok."
        render={(friend) => (
          <Card>
            <View style={styles.row}>
              <Avatar uri={friend.avatar.avatarUrl} name={friend.displayName} />
              <View style={{ flex: 1 }}>
                <Txt>{friend.displayName}</Txt>
                <Txt muted>@{friend.username}</Txt>
              </View>
            </View>
            <Button
              secondary
              title="Profili gör"
              onPress={() => navigate({ name: 'profile', username: friend.username })}
            />
          </Card>
        )}
      />
    );
  if (tab === 'events')
    return (
      <DataResource embedded path={path} parse={profileEventsResponseSchema.parse}>
        {({ events }) =>
          events.length ? (
            events.map((event) => (
              <Card key={event.slug}>
                <Txt large>{event.title}</Txt>
                <Txt muted>{new Date(event.startsAt).toLocaleString('tr-TR')}</Txt>
                <Button
                  secondary
                  title="Etkinliği incele"
                  onPress={() => navigate({ name: 'event', slug: event.slug })}
                />
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted translateText>
                Henüz bir etkinlik yok.
              </Txt>
            </Card>
          )
        }
      </DataResource>
    );
  if (tab === 'groups')
    return (
      <DataResource embedded path={path} parse={profileGroupsResponseSchema.parse}>
        {({ groups }) =>
          groups.length ? (
            groups.map((group) => (
              <Card key={group.slug}>
                <Txt large>{group.name}</Txt>
                <Txt muted>{group.memberCount} üye</Txt>
                <Button
                  secondary
                  title="Grubu aç"
                  onPress={() => navigate({ name: 'group', slug: group.slug })}
                />
              </Card>
            ))
          ) : (
            <Card>
              <Txt muted translateText>
                Henüz bir grup yok.
              </Txt>
            </Card>
          )
        }
      </DataResource>
    );
  if (tab === 'stories')
    return (
      <>
        <DataResource embedded path={path} parse={storyArchiveResponseSchema.parse}>
          {({ stories }) =>
            stories.length ? (
              stories.map((story) => (
                <Card key={story.publicId}>
                  {story.media.mimeType.startsWith('video/') ? (
                    <NativeVideo uri={story.media.url} />
                  ) : (
                    <RemoteImage uri={story.media.url} style={styles.image} />
                  )}
                  {story.text ? <Txt>{story.text}</Txt> : null}
                  <Txt muted>{new Date(story.createdAt).toLocaleString('tr-TR')}</Txt>
                  <Button
                    secondary
                    title="Hikâyeyi aç"
                    onPress={() => setSelectedStory(story.publicId)}
                  />
                </Card>
              ))
            ) : (
              <Card>
                <Txt muted translateText>
                  Hikâye arşivinde henüz bir paylaşım yok.
                </Txt>
              </Card>
            )
          }
        </DataResource>
        <StoryViewer id={selectedStory} onClose={() => setSelectedStory(null)} />
      </>
    );
  return (
    <DataResource embedded path={path} parse={showcaseItemsResponseSchema.parse}>
      {({ items }) =>
        items.filter((i) => ['active', 'reserved', 'sold'].includes(i.status)).length ? (
          items
            .filter((i) => ['active', 'reserved', 'sold'].includes(i.status))
            .map((item) => (
              <Card key={item.publicId}>
                <RemoteImage uri={item.coverImageUrl} style={styles.image} />
                <Txt large>{item.title}</Txt>
                <Txt>
                  {(BigInt(item.priceKurus) / 100n).toString()},
                  {(BigInt(item.priceKurus) % 100n).toString().padStart(2, '0')} TL
                </Txt>
                <Button
                  secondary
                  title="Ürünü incele"
                  onPress={() => navigate({ name: 'showcaseItem', id: item.publicId })}
                />
              </Card>
            ))
        ) : (
          <Card>
            <Txt muted translateText>
              Vitrinde henüz bir ürün yok.
            </Txt>
          </Card>
        )
      }
    </DataResource>
  );
}
const s = StyleSheet.create({
  header: { borderRadius: 8, borderWidth: 1, marginBottom: 16 },
  cover: { width: '100%', height: 150, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  identity: { paddingHorizontal: 14, paddingBottom: 18, gap: 4, alignItems: 'center' },
  avatar: { marginTop: -54, marginBottom: 8, borderWidth: 4, borderRadius: 12 },
  photoButton: {
    position: 'absolute',
    right: 4,
    top: 4,
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tab: {
    minWidth: 95,
    minHeight: 112,
    paddingVertical: 15,
    paddingHorizontal: 9,
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
  },
});
