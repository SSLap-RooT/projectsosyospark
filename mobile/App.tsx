import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import {
  sessionResponseSchema,
  feedResponseSchema,
  eventsResponseSchema,
  eventResponseSchema,
  groupsResponseSchema,
  groupResponseSchema,
  friendsResponseSchema,
  friendRequestsResponseSchema,
  dmConversationsResponseSchema,
  dmConversationResponseSchema,
  dmMessagesResponseSchema,
  notificationsResponseSchema,
  getPublicUserProfileResponseSchema,
  getPostResponseSchema,
  postCommentsResponseSchema,
  postEligibilityResponseSchema,
  notificationPreferencesResponseSchema,
  groupChannelsResponseSchema,
  groupChatMessagesResponseSchema,
  cityDiscoverResponseSchema,
  mentionSearchResponseSchema,
  uploadPostMediaResponseSchema,
  POST_MEDIA_MAX_ITEMS,
  organizationProfileResponseSchema,
  promoCampaignResponseSchema,
  promoParticipationResponseSchema,
  type PublicOrganizationProfile,
  type PromoCampaign,
  type SessionUser,
  type Post,
  type Event as SparkEvent,
  type Group,
  type PublicUserProfile,
  type NotificationPreferences,
  type PostEligibilityResponse,
} from '@sosyospark/contracts';
import { api, clearSession, getSession, onSessionExpired, API_ORIGIN } from './src/runtime';
import { ApiError, errorMessage } from './src/api-client';
import { registerPush, unregisterPush } from './src/notifications';
import { pushRoute } from './src/push-route';
import { AuthEntry } from './src/auth-entry';
import { DataResource } from './src/data';
import {
  OrganizationsPage,
  CampaignsPage,
  CampaignCodesPage,
  SavedPage,
  CalendarPage,
  PassportPage,
  BadgesPage,
  NewsPage,
  NewsArticle,
} from './src/library';
import { NativeShell } from './src/shell';
import { IconClose } from './src/icons';
import { endNativeSession } from './src/session-actions';
import { StoryStrip } from './src/stories';
import { PharmaciesPage } from './src/pharmacies';
import { chooseMedia, uploadMedia, NativeVideo } from './src/media';
import { useFonts } from 'expo-font';
import { LocationOnboarding, InterestOnboarding } from './src/onboarding';
import { SelectField } from './src/forms';
import {
  ProfileSettings,
  SecuritySettings,
  AppearanceSettings,
  LocationSettings,
} from './src/account';
import {
  Button,
  Card,
  Field,
  ThemeProvider,
  Txt,
  styles,
  useAction,
  useTheme,
  useThemeControl,
} from './src/ui';

export type Route =
  | {
      name:
        | 'feed'
        | 'events'
        | 'friends'
        | 'messages'
        | 'notifications'
        | 'menu'
        | 'groups'
        | 'compose'
        | 'settings'
        | 'support'
        | 'explore'
        | 'search'
        | 'editProfile'
        | 'security'
        | 'appearance'
        | 'locationSettings'
        | 'organizations'
        | 'businesses'
        | 'campaigns'
        | 'campaignCodes'
        | 'saved'
        | 'calendar'
        | 'badges'
        | 'news'
        | 'pharmacies';
    }
  | { name: 'post'; id: string }
  | { name: 'event'; slug: string }
  | { name: 'group'; slug: string }
  | { name: 'profile'; username: string }
  | { name: 'conversation'; id: string }
  | { name: 'groupChat'; group: string; channel: string }
  | { name: 'organization'; slug: string }
  | { name: 'campaign'; id: string }
  | { name: 'passport'; username?: string }
  | { name: 'newsArticle'; slug: string };
type Context = {
  user: SessionUser;
  navigate: (route: Route) => void;
  logout: () => Promise<void>;
  updateUser: (user: SessionUser) => void;
  setComposeBusy: (busy: boolean) => void;
  revision: number;
};
const AppContext = createContext<Context | null>(null);
const useApp = () => useContext(AppContext)!;
const encoded = encodeURIComponent;
const date = (value: string) =>
  new Date(value).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' });
const imageUrl = (value: string | null | undefined) =>
  value ? new URL(value, API_ORIGIN).toString() : undefined;

function Resource<T>(props: {
  path: string;
  parse: (value: unknown) => T;
  children: (data: T, refresh: () => void) => React.ReactNode;
  interval?: number;
}) {
  const { revision } = useApp();
  return <DataResource {...props} revision={revision} />;
}

function PostCard({ post, refresh }: { post: Post; refresh: () => void }) {
  const { navigate } = useApp();
  const { busy, run } = useAction();
  return (
    <Card>
      <Button
        secondary
        title={post.organization?.name ?? post.author.displayName}
        onPress={() => navigate({ name: 'profile', username: post.author.username })}
      />
      <Txt muted>{date(post.publishedAt)}</Txt>
      {post.body ? <Txt>{post.body}</Txt> : null}
      {post.event ? (
        <Button
          secondary
          title={post.event.title}
          onPress={() => navigate({ name: 'event', slug: post.event!.slug })}
        />
      ) : null}
      {post.media
        .filter((media) => media.mediaType === 'image')
        .map((media) => (
          <Image
            key={media.id}
            accessibilityLabel="Gönderi fotoğrafı"
            source={{ uri: imageUrl(media.url) }}
            style={styles.image}
            resizeMode="cover"
          />
        ))}
      {post.media
        .filter((media) => media.mediaType === 'video')
        .map((media) => (
          <NativeVideo key={media.id} uri={imageUrl(media.url)!} />
        ))}
      {post.poll ? (
        <View style={{ gap: 8 }}>
          <Txt>{post.poll.question}</Txt>
          {post.poll.options.map((option) => (
            <Button
              secondary
              key={option.publicId}
              title={`${option.body} · ${option.voteCount}`}
              disabled={busy || Boolean(post.poll?.viewerOptionPublicId)}
              onPress={() =>
                void run(async () => {
                  await api(`/api/v1/posts/${post.publicId}/poll-vote`, {
                    method: 'POST',
                    body: { optionPublicId: option.publicId },
                  });
                  refresh();
                })
              }
            />
          ))}
        </View>
      ) : null}
      <View style={styles.row}>
        <Button
          secondary
          title={`${post.likedByViewer ? 'Beğenildi' : 'Beğen'} · ${post.likeCount}`}
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await api(`/api/v1/posts/${post.publicId}/like`, {
                method: post.likedByViewer ? 'DELETE' : 'POST',
              });
              refresh();
            })
          }
        />
        <Button
          secondary
          title={`Yorumlar · ${post.commentCount}`}
          onPress={() => navigate({ name: 'post', id: post.publicId })}
        />
        {post.viewerCanDelete ? (
          <Button
            secondary
            title="Sil"
            disabled={busy}
            onPress={() =>
              Alert.alert('Gönderiyi sil', 'Bu gönderiyi silmek istediğinden emin misin?', [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Sil',
                  style: 'destructive',
                  onPress: () =>
                    void run(async () => {
                      await api(`/api/v1/posts/${post.publicId}`, { method: 'DELETE' });
                      refresh();
                    }),
                },
              ])
            }
          />
        ) : null}
      </View>
    </Card>
  );
}

function Feed() {
  const { navigate, user } = useApp();
  const [cursor, setCursor] = useState<string | null>(null);
  return (
    <Resource
      path={`/api/v1/feed?limit=20${cursor ? `&cursor=${encoded(cursor)}` : ''}`}
      parse={feedResponseSchema.parse}
    >
      {(data, refresh) => (
        <>
          <StoryStrip viewerUserId={user.id} />
          <Button title="Bir şey paylaş" onPress={() => navigate({ name: 'compose' })} />
          {data.posts.length ? (
            data.posts.map((post) => <PostCard key={post.publicId} post={post} refresh={refresh} />)
          ) : (
            <Card>
              <Txt>Henüz bir paylaşım yok. Etkinlikleri keşfetmeye başlayabilirsin.</Txt>
            </Card>
          )}
          {data.nextCursor ? (
            <Button
              secondary
              title="Sonraki paylaşımlar"
              onPress={() => setCursor(data.nextCursor)}
            />
          ) : null}
          {cursor ? (
            <Button secondary title="En yeni paylaşımlara dön" onPress={() => setCursor(null)} />
          ) : null}
        </>
      )}
    </Resource>
  );
}

function ComposeForm({ eligibility }: { eligibility: PostEligibilityResponse }) {
  const { navigate, user, setComposeBusy } = useApp();
  const [body, setBody] = useState(''),
    [selection, setSelection] = useState<{ eventPublicId?: string; interestPublicId?: string }>({});
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [scope, setScope] = useState<'district' | 'province'>('district'),
    [showInFeed, setShowInFeed] = useState(false);
  const feedAvailable = Boolean(
    eligibility.events.find((event) => event.publicId === selection.eventPublicId)
      ?.remainingFeedPosts,
  );
  const [media, setMedia] = useState<{ token: string; uri: string; video: boolean }[]>([]);
  const { busy, run } = useAction();
  useEffect(() => {
    setComposeBusy(busy);
    return () => setComposeBusy(false);
  }, [busy, setComposeBusy]);
  return (
    <Card>
      <Txt large>Yeni paylaşım</Txt>
      <Txt muted>Paylaşımını bir etkinliğe veya ilgi alanına bağla.</Txt>
      {eligibility.events
        .filter((event) => event.remainingPosts > 0)
        .map((event) => (
          <Button
            secondary
            key={event.publicId}
            title={`${selection.eventPublicId === event.publicId ? '✓ ' : ''}${event.title}`}
            disabled={busy}
            onPress={() => {
              if (selection.eventPublicId !== event.publicId) setMedia([]);
              setSelection({ eventPublicId: event.publicId });
            }}
          />
        ))}
      {eligibility.interests.map((interest) => (
        <Button
          secondary
          key={interest.publicId}
          title={`${selection.interestPublicId === interest.publicId ? '✓ ' : ''}${interest.name}`}
          disabled={busy}
          onPress={() => {
            if (selection.interestPublicId !== interest.publicId) setMedia([]);
            setSelection({ interestPublicId: interest.publicId });
          }}
        />
      ))}
      <Field
        label="Ne paylaşmak istersin?"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={2000}
      />
      <View style={styles.row}>
        <Switch
          accessibilityLabel="Yalnızca arkadaşlarım görsün"
          value={friendsOnly}
          onValueChange={setFriendsOnly}
        />
        <Txt>Yalnızca arkadaşlarım</Txt>
      </View>
      <SelectField
        label="Kapsam"
        value={scope}
        options={[
          { id: 'district', name: 'İlçe' },
          { id: 'province', name: 'İl' },
        ]}
        disabled={busy}
        onChange={(value) => {
          if (value === 'district' || value === 'province') setScope(value);
        }}
      />
      {selection.eventPublicId ? (
        <View style={styles.row}>
          <Switch
            value={feedAvailable && showInFeed}
            disabled={busy || !feedAvailable}
            onValueChange={setShowInFeed}
            accessibilityLabel="Ana akışta da göster"
          />
          <Txt>Ana akışta da göster</Txt>
        </View>
      ) : null}
      {media.map((item) => (
        <View key={item.token} style={{ gap: 8 }}>
          {item.video ? (
            <NativeVideo uri={item.uri} />
          ) : (
            <Image source={{ uri: item.uri }} style={styles.image} />
          )}
          <Button
            secondary
            disabled={busy}
            title="Medyayı kaldır"
            onPress={() => setMedia((old) => old.filter((m) => m.token !== item.token))}
          />
        </View>
      ))}
      <Button
        secondary
        title="Fotoğraf veya video ekle"
        disabled={
          busy ||
          media.length >= Math.min(POST_MEDIA_MAX_ITEMS, user.premium.postMediaLimit) ||
          (!selection.eventPublicId && !selection.interestPublicId)
        }
        onPress={() =>
          void run(async () => {
            const asset = await chooseMedia(Boolean(selection.eventPublicId));
            if (!asset) return;
            const query = selection.eventPublicId
              ? `?eventPublicId=${encoded(selection.eventPublicId)}`
              : '';
            const result = await uploadMedia(
              `/api/v1/posts/media${query}`,
              asset,
              uploadPostMediaResponseSchema.parse,
            );
            setMedia((old) => [
              ...old,
              {
                token: result.mediaToken,
                uri: asset.uri,
                video: result.media.mediaType === 'video',
              },
            ]);
          })
        }
      />
      <Button
        title="Paylaş"
        disabled={
          busy ||
          (!body.trim() && !media.length) ||
          (!selection.eventPublicId && !selection.interestPublicId)
        }
        onPress={() =>
          void run(async () => {
            await api('/api/v1/posts', {
              method: 'POST',
              body: {
                ...selection,
                body: body.trim() || null,
                scope,
                visibility: friendsOnly ? 'friends' : 'same_city',
                showInFeed: Boolean(selection.interestPublicId) || (feedAvailable && showInFeed),
                mediaTokens: media.map((item) => item.token),
              },
            });
            navigate({ name: 'feed' });
          })
        }
      />
    </Card>
  );
}

function PostDetail({ id }: { id: string }) {
  const [comment, setComment] = useState(''),
    [version, setVersion] = useState(0);
  const { busy, run } = useAction();
  return (
    <Resource
      key={`${id}:${version}`}
      path={`/api/v1/posts/${id}`}
      parse={getPostResponseSchema.parse}
    >
      {(data, refresh) => (
        <>
          <PostCard post={data.post} refresh={refresh} />
          <Field
            label="Yorumun"
            value={comment}
            onChangeText={setComment}
            multiline
            maxLength={1000}
          />
          <Button
            title="Yorum gönder"
            disabled={busy || !comment.trim()}
            onPress={() =>
              void run(async () => {
                await api(`/api/v1/posts/${id}/comments`, {
                  method: 'POST',
                  body: { body: comment },
                });
                setComment('');
                setVersion((v) => v + 1);
              })
            }
          />
          <Comments id={id} />
        </>
      )}
    </Resource>
  );
}
function Comments({ id }: { id: string }) {
  const [comments, setComments] = useState<ReturnType<
    typeof postCommentsResponseSchema.parse
  > | null>(null);
  useEffect(() => {
    let active = true;
    void api(`/api/v1/posts/${id}/comments?limit=50`, {}, postCommentsResponseSchema.parse)
      .then((value) => {
        if (active) setComments(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <View>
      {comments?.comments.map((comment) => (
        <Card key={comment.publicId}>
          <Txt>{comment.author.displayName}</Txt>
          <Txt>{comment.body}</Txt>
          <Txt muted>{date(comment.createdAt)}</Txt>
        </Card>
      ))}
    </View>
  );
}

function EventCard({ event }: { event: SparkEvent }) {
  const { navigate } = useApp();
  return (
    <Card>
      {event.coverUrl ? (
        <Image
          source={{ uri: imageUrl(event.coverUrl) }}
          style={styles.image}
          accessibilityLabel="Etkinlik görseli"
        />
      ) : null}
      <Txt large>{event.title}</Txt>
      <Txt muted>
        {date(event.startsAt)} · {event.districtName ?? event.provinceName}
      </Txt>
      <Txt>{event.summary ?? event.description.slice(0, 180)}</Txt>
      <Txt muted>
        {event.confirmedCount}/{event.capacity} katılımcı
      </Txt>
      <Button
        title="Etkinliği incele"
        onPress={() => navigate({ name: 'event', slug: event.slug })}
      />
    </Card>
  );
}

function EventDetail({ slug }: { slug: string }) {
  const { busy, run } = useAction();
  return (
    <Resource path={`/api/v1/events/${encoded(slug)}`} parse={eventResponseSchema.parse}>
      {({ event }, refresh) => (
        <>
          <EventCard event={event} />
          <Card>
            <Txt>{event.description}</Txt>
            {event.venueName ? <Txt>{event.venueName}</Txt> : null}
            {event.addressText ? <Txt>{event.addressText}</Txt> : null}
            {event.viewerCanJoin ? (
              <Button
                title="Katılıyorum"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await api(`/api/v1/events/${encoded(slug)}/join`, { method: 'POST' });
                    refresh();
                  })
                }
              />
            ) : null}
            {event.viewerCanMarkPresent ? (
              <Button
                title="Buradayım"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await api(`/api/v1/events/${encoded(slug)}/present`, { method: 'POST' });
                    refresh();
                  })
                }
              />
            ) : null}
            {event.viewerParticipation ? (
              <Txt>
                Katılım durumun:{' '}
                {event.viewerParticipation.status === 'confirmed'
                  ? 'Katılıyorsun'
                  : event.viewerParticipation.status === 'waitlisted'
                    ? 'Bekleme listesindesin'
                    : 'Kayıtlı'}
              </Txt>
            ) : null}
          </Card>
        </>
      )}
    </Resource>
  );
}

function Friends() {
  const { navigate } = useApp();
  const [requests, setRequests] = useState(false),
    [cursor, setCursor] = useState<string | null>(null);
  const { busy, run } = useAction();
  if (requests)
    return (
      <Resource
        path={`/api/v1/friend-requests/incoming?limit=30${cursor ? `&cursor=${encoded(cursor)}` : ''}`}
        parse={friendRequestsResponseSchema.parse}
      >
        {(data, refresh) => (
          <>
            <Button
              secondary
              title="Arkadaşlarıma dön"
              onPress={() => {
                setRequests(false);
                setCursor(null);
              }}
            />
            {!data.requests.length ? (
              <Card>
                <Txt>Bekleyen arkadaşlık isteğin yok.</Txt>
              </Card>
            ) : null}
            {data.requests.map((request) => (
              <Card key={request.publicId}>
                <Button
                  secondary
                  title={request.requester.displayName}
                  onPress={() =>
                    navigate({ name: 'profile', username: request.requester.username })
                  }
                />
                <View style={styles.row}>
                  <Button
                    title="Kabul et"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await api(`/api/v1/friend-requests/${request.publicId}/accept`, {
                          method: 'POST',
                        });
                        refresh();
                      })
                    }
                  />
                  <Button
                    secondary
                    title="Reddet"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await api(`/api/v1/friend-requests/${request.publicId}/reject`, {
                          method: 'POST',
                        });
                        refresh();
                      })
                    }
                  />
                </View>
              </Card>
            ))}
            {data.nextCursor ? (
              <Button secondary title="Diğer istekler" onPress={() => setCursor(data.nextCursor)} />
            ) : null}
          </>
        )}
      </Resource>
    );
  return (
    <Resource
      path={`/api/v1/friends?limit=30${cursor ? `&cursor=${encoded(cursor)}` : ''}`}
      parse={friendsResponseSchema.parse}
    >
      {(data) => (
        <>
          <Button
            title="Arkadaşlık istekleri"
            onPress={() => {
              setRequests(true);
              setCursor(null);
            }}
          />
          {!data.friends.length ? (
            <Card>
              <Txt>Arkadaşlarını etkinliklerde bulabilirsin.</Txt>
            </Card>
          ) : null}
          {data.friends.map((friend) => (
            <Card key={friend.username}>
              <Button
                secondary
                title={friend.displayName}
                onPress={() => navigate({ name: 'profile', username: friend.username })}
              />
            </Card>
          ))}
          {data.nextCursor ? (
            <Button secondary title="Diğer arkadaşlar" onPress={() => setCursor(data.nextCursor)} />
          ) : null}
        </>
      )}
    </Resource>
  );
}

function ProfileCard({ profile, refresh }: { profile: PublicUserProfile; refresh: () => void }) {
  const { user, navigate } = useApp();
  const { busy, run } = useAction();
  return (
    <Card>
      {profile.avatar.avatarUrl ? (
        <Image
          source={{ uri: imageUrl(profile.avatar.avatarUrl) }}
          style={{ width: 80, height: 80, borderRadius: 40 }}
          accessibilityLabel="Profil fotoğrafı"
        />
      ) : null}
      <Txt large>{profile.displayName}</Txt>
      <Txt muted>@{profile.username}</Txt>
      <Txt>{profile.bio}</Txt>
      {user.profile.username === profile.username ? (
        <Button
          secondary
          title="Profili düzenle"
          onPress={() => navigate({ name: 'editProfile' })}
        />
      ) : null}
      {profile.location ? (
        <Txt muted>
          {profile.location.districtName}, {profile.location.provinceName}
        </Txt>
      ) : null}
      {user.profile.username !== profile.username ? (
        <>
          {profile.friendshipStatus === 'none' ? (
            <Button
              title="Arkadaşlık isteği gönder"
              disabled={busy || profile.viewer.blocksViewer || profile.viewer.blockedByViewer}
              onPress={() =>
                void run(async () => {
                  await api(`/api/v1/users/${encoded(profile.username)}/friend-request`, {
                    method: 'POST',
                  });
                  refresh();
                })
              }
            />
          ) : null}
          <Button
            secondary
            title="Mesaj gönder"
            disabled={busy || profile.viewer.blockedByViewer}
            onPress={() =>
              void run(async () => {
                const data = await api(
                  '/api/v1/conversations',
                  { method: 'POST', body: { username: profile.username } },
                  dmConversationResponseSchema.parse,
                );
                navigate({ name: 'conversation', id: data.conversation.publicId });
              })
            }
          />
          <Button
            secondary
            title={profile.viewer.blockedByViewer ? 'Engeli kaldır' : 'Kullanıcıyı engelle'}
            disabled={busy}
            onPress={() =>
              Alert.alert(
                'Kullanıcı engeli',
                profile.viewer.blockedByViewer
                  ? 'Bu kullanıcının engeli kaldırılsın mı?'
                  : 'Bu kullanıcıyla etkileşimlerini engellemek istiyor musun?',
                [
                  { text: 'Vazgeç', style: 'cancel' },
                  {
                    text: 'Onayla',
                    onPress: () =>
                      void run(async () => {
                        await api(`/api/v1/users/${encoded(profile.username)}/block`, {
                          method: profile.viewer.blockedByViewer ? 'DELETE' : 'POST',
                        });
                        refresh();
                      }),
                  },
                ],
              )
            }
          />
        </>
      ) : null}
    </Card>
  );
}

function Messages() {
  const { navigate } = useApp();
  return (
    <Resource
      path="/api/v1/conversations?limit=30"
      parse={dmConversationsResponseSchema.parse}
      interval={10_000}
    >
      {(data) => (
        <>
          {!data.conversations.length ? (
            <Card>
              <Txt>Henüz bir sohbetin yok.</Txt>
            </Card>
          ) : null}
          {data.conversations.map((conversation) => (
            <Card key={conversation.publicId}>
              <Button
                secondary
                title={`${conversation.peer.displayName}${conversation.unreadCount ? ` · ${conversation.unreadCount} yeni` : ''}`}
                onPress={() => navigate({ name: 'conversation', id: conversation.publicId })}
              />
              <Txt muted>{conversation.lastMessagePreview ?? 'Sohbeti aç'}</Txt>
            </Card>
          ))}
        </>
      )}
    </Resource>
  );
}

function Conversation({ id }: { id: string }) {
  const [text, setText] = useState(''),
    [version, setVersion] = useState(0);
  const { busy, run } = useAction();
  return (
    <Resource
      key={version}
      path={`/api/v1/conversations/${id}/messages?limit=50`}
      parse={dmMessagesResponseSchema.parse}
      interval={3000}
    >
      {(data, refresh) => (
        <>
          {data.messages.toReversed().map((message) => (
            <Card key={message.publicId}>
              <Txt muted>
                {message.mine ? 'Sen' : message.senderUsername} · {date(message.createdAt)}
              </Txt>
              <Txt>{message.body}</Txt>
            </Card>
          ))}
          <Field label="Mesajın" value={text} onChangeText={setText} multiline maxLength={2000} />
          <Button
            title="Gönder"
            disabled={busy || !text.trim()}
            onPress={() =>
              void run(async () => {
                await api(`/api/v1/conversations/${id}/messages`, {
                  method: 'POST',
                  body: { body: text },
                });
                setText('');
                setVersion((v) => v + 1);
              })
            }
          />
          <Button
            secondary
            title="Okundu olarak işaretle"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await api(`/api/v1/conversations/${id}/read`, { method: 'POST', body: {} });
                refresh();
              })
            }
          />
        </>
      )}
    </Resource>
  );
}

const noticeNames: Record<string, string> = {
  system_message: 'Yönetici duyurusu',
  friend_request_received: 'Arkadaşlık isteği',
  friend_request_accepted: 'Arkadaşlık isteğin kabul edildi',
  post_liked: 'Paylaşımın beğenildi',
  post_commented: 'Paylaşımına yorum yapıldı',
  post_mentioned: 'Bir paylaşımda senden bahsedildi',
  event_update: 'Etkinlik güncellemesi',
  event_reminder: 'Etkinlik hatırlatması',
  organization_announcement: 'Kuruluş duyurusu',
};
function NotificationList() {
  const { busy, run } = useAction();
  const { navigate } = useApp();
  const [cursor, setCursor] = useState<string | null>(null);
  return (
    <Resource
      path={`/api/v1/notifications?limit=30${cursor ? `&cursor=${encoded(cursor)}` : ''}`}
      parse={notificationsResponseSchema.parse}
    >
      {(data, refresh) => (
        <>
          <Button
            secondary
            title="Tümünü okundu işaretle"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await api('/api/v1/notifications/read-all', { method: 'POST' });
                refresh();
              })
            }
          />
          {!data.notifications.length ? (
            <Card>
              <Txt>Yeni bir bildirimin yok.</Txt>
            </Card>
          ) : null}
          {data.notifications.map((notice) => (
            <Card key={notice.publicId}>
              <Txt large>
                {typeof notice.metadata.subject === 'string'
                  ? notice.metadata.subject
                  : (noticeNames[notice.type] ?? 'Yeni bildirim')}
              </Txt>
              {notice.actor ? <Txt>{notice.actor.displayName}</Txt> : null}
              {typeof notice.metadata.body === 'string' ? <Txt>{notice.metadata.body}</Txt> : null}
              <Txt muted>
                {date(notice.createdAt)}
                {notice.readAt ? '' : ' · Yeni'}
              </Txt>
              <Button
                secondary
                title="Görüntüle"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await api(`/api/v1/notifications/${notice.publicId}/read`, { method: 'POST' });
                    if (notice.type === 'friend_request_received') navigate({ name: 'friends' });
                    else if (notice.entityType === 'post' && notice.entityPublicId)
                      navigate({ name: 'post', id: notice.entityPublicId });
                    else refresh();
                  })
                }
              />
            </Card>
          ))}
          {data.nextCursor ? (
            <Button
              secondary
              title="Önceki bildirimler"
              onPress={() => setCursor(data.nextCursor)}
            />
          ) : null}
        </>
      )}
    </Resource>
  );
}

function GroupCard({ group }: { group: Group }) {
  const { navigate } = useApp();
  return (
    <Card>
      <Txt large>{group.name}</Txt>
      <Txt>{group.description}</Txt>
      <Txt muted>{group.memberCount} üye</Txt>
      <Button title="Grubu aç" onPress={() => navigate({ name: 'group', slug: group.slug })} />
    </Card>
  );
}
function GroupDetail({ slug }: { slug: string }) {
  const { busy, run } = useAction();
  const { navigate } = useApp();
  return (
    <Resource path={`/api/v1/groups/${encoded(slug)}`} parse={groupResponseSchema.parse}>
      {({ group }, refresh) => (
        <>
          <GroupCard group={group} />
          {group.viewerMembership?.status === 'active' ? (
            <Card>
              <Button
                secondary
                title="Gruptan ayrıl"
                disabled={busy || group.viewerMembership.role === 'owner'}
                onPress={() =>
                  void run(async () => {
                    await api(`/api/v1/groups/${encoded(slug)}/membership`, { method: 'DELETE' });
                    refresh();
                  })
                }
              />
              <GroupChannels slug={slug} navigate={navigate} />
            </Card>
          ) : (
            <Button
              title="Gruba katıl"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await api(`/api/v1/groups/${encoded(slug)}/join`, { method: 'POST' });
                  refresh();
                })
              }
            />
          )}
        </>
      )}
    </Resource>
  );
}
function GroupChannels({ slug, navigate }: { slug: string; navigate: Context['navigate'] }) {
  const [channels, setChannels] = useState<ReturnType<
    typeof groupChannelsResponseSchema.parse
  > | null>(null);
  useEffect(() => {
    let active = true;
    void api(`/api/v1/groups/${encoded(slug)}/channels`, {}, groupChannelsResponseSchema.parse)
      .then((v) => {
        if (active) setChannels(v);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [slug]);
  return (
    <View style={{ gap: 8 }}>
      {channels?.channels.map((channel) => (
        <Button
          secondary
          key={channel.slug}
          title={channel.name}
          onPress={() => navigate({ name: 'groupChat', group: slug, channel: channel.slug })}
        />
      ))}
    </View>
  );
}
function GroupChat({ group, channel }: { group: string; channel: string }) {
  const [body, setBody] = useState('');
  const { busy, run } = useAction();
  const path = `/api/v1/groups/${encoded(group)}/channels/${encoded(channel)}`;
  return (
    <Resource
      path={`${path}/messages?limit=50`}
      parse={groupChatMessagesResponseSchema.parse}
      interval={3000}
    >
      {(data, refresh) => (
        <>
          {data.messages.toReversed().map((message) => (
            <Card key={message.publicId}>
              <Txt muted>{message.senderUsername}</Txt>
              <Txt>{message.deleted ? 'Mesaj kaldırıldı' : message.body}</Txt>
            </Card>
          ))}
          <Field
            label="Gruba mesajın"
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={2000}
          />
          <Button
            title="Gönder"
            disabled={busy || !body.trim()}
            onPress={() =>
              void run(async () => {
                await api(`${path}/messages`, { method: 'POST', body: { body } });
                setBody('');
                refresh();
              })
            }
          />
        </>
      )}
    </Resource>
  );
}

const preferenceNames: Partial<Record<keyof NotificationPreferences, string>> = {
  friendRequestReceived: 'Arkadaşlık istekleri',
  friendRequestAccepted: 'Kabul edilen istekler',
  postLiked: 'Beğeniler',
  postCommented: 'Yorumlar',
  postMentioned: 'Paylaşımlarda bahsedilme',
  commentMentioned: 'Yorumlarda bahsedilme',
  groupMembership: 'Grup üyeliği',
  eventUpdate: 'Etkinlikler',
  organizationUpdates: 'Kuruluş duyuruları',
};
function Settings() {
  const { busy, run } = useAction();
  return (
    <Resource
      path="/api/v1/notifications/preferences"
      parse={notificationPreferencesResponseSchema.parse}
    >
      {({ preferences }, refresh) => (
        <Card>
          <Txt large>Bildirim tercihleri</Txt>
          {Object.entries(preferenceNames).map(([key, label]) => (
            <View style={styles.row} key={key}>
              <Switch
                accessibilityLabel={label}
                value={preferences[key as keyof NotificationPreferences]}
                disabled={busy}
                onValueChange={(value) =>
                  void run(async () => {
                    await api('/api/v1/notifications/preferences', {
                      method: 'PATCH',
                      body: { [key]: value },
                    });
                    refresh();
                  })
                }
              />
              <Txt>{label}</Txt>
            </View>
          ))}
          <Button
            title="Telefon bildirimlerini etkinleştir"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const enabled = await registerPush(true);
                Alert.alert(
                  'Bildirimler',
                  enabled
                    ? 'Telefon bildirimleri etkin.'
                    : 'Bildirimler etkinleştirilemedi. Telefon ayarlarını kontrol edebilirsin.',
                );
              })
            }
          />
          <Button
            secondary
            title="Telefonun bildirim ayarlarını aç"
            onPress={() => {
              void Linking.openSettings();
            }}
          />
        </Card>
      )}
    </Resource>
  );
}

function Support() {
  const [subject, setSubject] = useState(''),
    [body, setBody] = useState('');
  const { busy, run } = useAction();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Card>
        <Txt large>Destek</Txt>
        <Field label="Konu" value={subject} onChangeText={setSubject} maxLength={180} />
        <Field label="Mesajın" value={body} onChangeText={setBody} multiline maxLength={8000} />
        <Button
          title="Destek talebi gönder"
          disabled={busy || subject.trim().length < 3 || body.trim().length < 10}
          onPress={() =>
            void run(async () => {
              await api('/api/v1/contact', {
                method: 'POST',
                body: { topic: 'support', subject, body },
              });
              setSubject('');
              setBody('');
              Alert.alert('Talebin alındı', 'Destek ekibi talebini inceleyecek.');
            })
          }
        />
      </Card>
    </ScrollView>
  );
}

function Menu() {
  const { user, navigate, logout } = useApp();
  const { busy, run } = useAction();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card>
        <Txt large>
          {user.profile.firstName} {user.profile.lastName}
        </Txt>
        <Txt muted>@{user.profile.username}</Txt>
        <Button
          secondary
          title="Profilim"
          onPress={() => navigate({ name: 'profile', username: user.profile.username })}
        />
        <Button secondary title="Gruplar" onPress={() => navigate({ name: 'groups' })} />
        <Button secondary title="Arkadaşlar" onPress={() => navigate({ name: 'friends' })} />
        <Button secondary title="Kuruluşlar" onPress={() => navigate({ name: 'organizations' })} />
        <Button secondary title="İşletmeler" onPress={() => navigate({ name: 'businesses' })} />
        <Button secondary title="Kampanyalar" onPress={() => navigate({ name: 'campaigns' })} />
        <Button secondary title="Haberler" onPress={() => navigate({ name: 'news' })} />
        <Button
          secondary
          title="Nöbetçi eczaneler"
          onPress={() => navigate({ name: 'pharmacies' })}
        />
        <Button secondary title="Kaydedilenler" onPress={() => navigate({ name: 'saved' })} />
        <Button secondary title="Takvimim" onPress={() => navigate({ name: 'calendar' })} />
        <Button secondary title="Sosyal pasaport" onPress={() => navigate({ name: 'passport' })} />
        <Button secondary title="Rozetler" onPress={() => navigate({ name: 'badges' })} />
        <Button
          secondary
          title="Profili düzenle"
          onPress={() => navigate({ name: 'editProfile' })}
        />
        <Button secondary title="Güvenlik" onPress={() => navigate({ name: 'security' })} />
        <Button secondary title="Konum" onPress={() => navigate({ name: 'locationSettings' })} />
        <Button secondary title="Görünüm" onPress={() => navigate({ name: 'appearance' })} />
        <Button secondary title="Bildirimler" onPress={() => navigate({ name: 'notifications' })} />
        <Button
          secondary
          title="Bildirim ayarları"
          onPress={() => navigate({ name: 'settings' })}
        />
        <Button secondary title="Yardım ve destek" onPress={() => navigate({ name: 'support' })} />
        <Button
          secondary
          title="Gizlilik politikası"
          onPress={() => {
            void Linking.openURL('https://sosyospark.com/gizlilik');
          }}
        />
        <Button secondary title="Çıkış yap" disabled={busy} onPress={() => void run(logout)} />
      </Card>
    </ScrollView>
  );
}

function OrganizationCard({ organization }: { organization: PublicOrganizationProfile }) {
  const { navigate } = useApp();
  return (
    <Card>
      {organization.logoUrl ? (
        <Image
          source={{ uri: imageUrl(organization.logoUrl) }}
          style={{ width: 48, height: 48, borderRadius: 8 }}
        />
      ) : null}
      <Txt large>{organization.displayName}</Txt>
      <Txt muted>
        {organization.district.name} · {organization.province.name}
      </Txt>
      <Txt>{organization.description}</Txt>
      <Button
        secondary
        title="İncele"
        onPress={() => navigate({ name: 'organization', slug: organization.slug })}
      />
    </Card>
  );
}

function CampaignCard({ campaign }: { campaign: PromoCampaign }) {
  const { navigate } = useApp();
  return (
    <Card>
      {campaign.imageUrl ? (
        <Image source={{ uri: imageUrl(campaign.imageUrl) }} style={styles.image} />
      ) : null}
      <Txt large>{campaign.title}</Txt>
      <Txt muted>{campaign.organizationName}</Txt>
      <Txt>{campaign.benefitText}</Txt>
      <Button
        secondary
        title="Kampanyayı incele"
        onPress={() => navigate({ name: 'campaign', id: campaign.publicId })}
      />
    </Card>
  );
}

function Explore() {
  const { navigate } = useApp();
  const [category, setCategory] = useState('all');
  const labels = {
    all: 'Tümü',
    people: 'İnsanlar',
    events: 'Etkinlikler',
    groups: 'Gruplar',
    businesses: 'İşletmeler',
    campaigns: 'Kampanyalar',
  };
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.page}>
        <Txt large>Keşfet</Txt>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
        >
          {Object.entries(labels).map(([key, label]) => (
            <Button
              key={key}
              secondary={category !== key}
              title={label}
              onPress={() => setCategory(key)}
            />
          ))}
        </ScrollView>
      </View>
      <Resource
        path={`/api/v1/discover/city?category=${encoded(category)}&limit=12`}
        parse={cityDiscoverResponseSchema.parse}
      >
        {(data) => (
          <>
            <Txt muted>
              {data.provinceName} / {data.districtName}
            </Txt>
            {category === 'all' || category === 'people' ? (
              <>
                <Txt large>Yakınındaki insanlar</Txt>
                {(category === 'all' ? data.people.slice(0, 6) : data.people).map((person) => (
                  <Card key={person.username}>
                    <Txt large>{person.displayName}</Txt>
                    <Txt muted>@{person.username}</Txt>
                    <Button
                      secondary
                      title="Profili gör"
                      onPress={() => navigate({ name: 'profile', username: person.username })}
                    />
                  </Card>
                ))}
                {!data.people.length ? <Txt muted>Şu an gösterilecek kişi yok.</Txt> : null}
              </>
            ) : null}
            {category === 'all' || category === 'events' ? (
              <>
                <Txt large>Yaklaşan etkinlikler</Txt>
                {(category === 'all' ? data.events.slice(0, 3) : data.events).map((event) => (
                  <EventCard key={event.publicId} event={event} />
                ))}
                {!data.events.length ? <Txt muted>Yaklaşan etkinlik bulunamadı.</Txt> : null}
              </>
            ) : null}
            {category === 'all' || category === 'groups' ? (
              <>
                <Txt large>Yakınındaki gruplar</Txt>
                {(category === 'all' ? data.groups.slice(0, 3) : data.groups).map((group) => (
                  <GroupCard key={group.publicId} group={group} />
                ))}
                {!data.groups.length ? <Txt muted>Gösterilecek grup yok.</Txt> : null}
              </>
            ) : null}
            {category === 'all' || category === 'businesses' ? (
              <>
                <Txt large>Yakınındaki işletmeler</Txt>
                {(category === 'all' ? data.businesses.slice(0, 3) : data.businesses).map(
                  (organization) => (
                    <OrganizationCard key={organization.publicId} organization={organization} />
                  ),
                )}
                {!data.businesses.length ? <Txt muted>Gösterilecek işletme yok.</Txt> : null}
              </>
            ) : null}
            {category === 'all' || category === 'campaigns' ? (
              <>
                <Txt large>Yerel fırsatlar</Txt>
                {(category === 'all' ? data.campaigns.slice(0, 3) : data.campaigns).map(
                  (campaign) => (
                    <CampaignCard key={campaign.publicId} campaign={campaign} />
                  ),
                )}
                {!data.campaigns.length ? <Txt muted>Aktif kampanya yok.</Txt> : null}
              </>
            ) : null}
          </>
        )}
      </Resource>
    </View>
  );
}

function PeopleSearch() {
  const { navigate } = useApp();
  const [term, setTerm] = useState(''),
    [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(term.trim()), 250);
    return () => clearTimeout(timer);
  }, [term]);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.page}>
        <Field
          label="Kişi ara"
          value={term}
          onChangeText={setTerm}
          autoFocus
          autoCapitalize="none"
        />
      </View>
      {query.length >= 2 ? (
        <Resource
          path={`/api/v1/posts/mentions/search?q=${encoded(query)}&limit=8`}
          parse={mentionSearchResponseSchema.parse}
        >
          {({ users }) =>
            users.length ? (
              users.map((user) => (
                <Card key={user.userId}>
                  <Txt>{user.displayName}</Txt>
                  <Txt muted>@{user.username}</Txt>
                  <Button
                    secondary
                    title="Profili gör"
                    onPress={() => navigate({ name: 'profile', username: user.username })}
                  />
                </Card>
              ))
            ) : (
              <Txt muted>Kişi bulunamadı.</Txt>
            )
          }
        </Resource>
      ) : null}
    </View>
  );
}

function OrganizationDetail({ slug }: { slug: string }) {
  const { busy, run } = useAction();
  return (
    <Resource
      path={`/api/v1/organizations/${encoded(slug)}`}
      parse={organizationProfileResponseSchema.parse}
    >
      {({ organization }, refresh) => (
        <>
          <OrganizationCard organization={organization} />
          <Card>
            <Txt>{organization.addressText}</Txt>
            <Txt muted>{organization.followerCount} takipçi</Txt>
            {organization.publicPhone ? (
              <Button
                secondary
                title={organization.publicPhone}
                onPress={() => void Linking.openURL(`tel:${organization.publicPhone}`)}
              />
            ) : null}
            {organization.publicEmail ? (
              <Button
                secondary
                title={organization.publicEmail}
                onPress={() => void Linking.openURL(`mailto:${organization.publicEmail}`)}
              />
            ) : null}
            <Button
              disabled={busy}
              title={organization.followedByViewer ? 'Takibi bırak' : 'Takip et'}
              onPress={() =>
                void run(async () => {
                  await api(`/api/v1/organizations/${encoded(slug)}/follow`, {
                    method: organization.followedByViewer ? 'DELETE' : 'POST',
                  });
                  refresh();
                })
              }
            />
          </Card>
        </>
      )}
    </Resource>
  );
}

function CampaignDetail({ id }: { id: string }) {
  const { busy, run } = useAction();
  const [code, setCode] = useState<string | null>(null);
  return (
    <Resource path={`/api/v1/campaigns/${encoded(id)}`} parse={promoCampaignResponseSchema.parse}>
      {({ campaign }, refresh) => (
        <>
          <CampaignCard campaign={campaign} />
          <Card>
            <Txt>{campaign.description}</Txt>
            <Txt large>Kullanım koşulları</Txt>
            <Txt>{campaign.termsText}</Txt>
            <Txt muted>{date(campaign.endsAt)} tarihine kadar</Txt>
            {code ? (
              <>
                <Txt large>Kampanya kodun</Txt>
                <Txt>{code}</Txt>
              </>
            ) : (
              <Button
                disabled={busy}
                title={campaign.viewerJoined ? 'Kodumu göster' : 'Kampanyaya katıl'}
                onPress={() =>
                  void run(async () => {
                    const result = await api(
                      `/api/v1/campaigns/${encoded(id)}/join`,
                      { method: 'POST' },
                      promoParticipationResponseSchema.parse,
                    );
                    setCode(result.participation.code);
                    refresh();
                  })
                }
              />
            )}
          </Card>
        </>
      )}
    </Resource>
  );
}

function Screen({ route }: { route: Route }) {
  const { user: viewer, updateUser, navigate } = useApp();
  switch (route.name) {
    case 'organizations':
      return <OrganizationsPage onOpen={navigate} />;
    case 'businesses':
      return <OrganizationsPage onOpen={navigate} businesses />;
    case 'campaigns':
      return <CampaignsPage onOpen={navigate} />;
    case 'campaignCodes':
      return <CampaignCodesPage onOpen={navigate} />;
    case 'saved':
      return <SavedPage onOpen={navigate} />;
    case 'calendar':
      return <CalendarPage onOpen={navigate} />;
    case 'passport':
      return <PassportPage username={route.username} />;
    case 'badges':
      return <BadgesPage />;
    case 'news':
      return <NewsPage onOpen={navigate} />;
    case 'newsArticle':
      return <NewsArticle slug={route.slug} />;
    case 'pharmacies':
      return <PharmaciesPage user={viewer} />;
    case 'editProfile':
      return <ProfileSettings user={viewer} onSaved={updateUser} />;
    case 'security':
      return <SecuritySettings />;
    case 'appearance':
      return <AppearanceSettings user={viewer} onSaved={updateUser} />;
    case 'locationSettings':
      return <LocationSettings user={viewer} />;
    case 'explore':
      return <Explore />;
    case 'search':
      return <PeopleSearch />;
    case 'organization':
      return <OrganizationDetail slug={route.slug} />;
    case 'campaign':
      return <CampaignDetail id={route.id} />;
    case 'feed':
      return <Feed />;
    case 'events':
      return (
        <Resource path="/api/v1/events?limit=30" parse={eventsResponseSchema.parse}>
          {(data) => (
            <>
              {data.events.length ? (
                data.events.map((event) => <EventCard key={event.publicId} event={event} />)
              ) : (
                <Card>
                  <Txt>Bu bölgede henüz bir etkinlik yok.</Txt>
                </Card>
              )}
            </>
          )}
        </Resource>
      );
    case 'event':
      return <EventDetail slug={route.slug} />;
    case 'friends':
      return <Friends />;
    case 'messages':
      return <Messages />;
    case 'conversation':
      return <Conversation id={route.id} />;
    case 'notifications':
      return <NotificationList />;
    case 'post':
      return <PostDetail id={route.id} />;
    case 'compose':
      return (
        <Resource path="/api/v1/posts/eligibility" parse={postEligibilityResponseSchema.parse}>
          {(eligibility) => <ComposeForm eligibility={eligibility} />}
        </Resource>
      );
    case 'profile':
      return (
        <Resource
          path={`/api/v1/users/${encoded(route.username)}`}
          parse={getPublicUserProfileResponseSchema.parse}
        >
          {({ user }, refresh) => <ProfileCard profile={user} refresh={refresh} />}
        </Resource>
      );
    case 'groups':
      return (
        <Resource path="/api/v1/groups?limit=30" parse={groupsResponseSchema.parse}>
          {(data) => (
            <>
              {data.groups.map((group) => (
                <GroupCard key={group.publicId} group={group} />
              ))}
            </>
          )}
        </Resource>
      );
    case 'group':
      return <GroupDetail slug={route.slug} />;
    case 'groupChat':
      return <GroupChat group={route.group} channel={route.channel} />;
    case 'settings':
      return <Settings />;
    case 'support':
      return <Support />;
    case 'menu':
      return <Menu />;
  }
}

function AppShell() {
  const appearance = useThemeControl();
  const [user, setUser] = useState<SessionUser | null>(null),
    [booting, setBooting] = useState(true),
    [bootError, setBootError] = useState<unknown>(null);
  const [routes, setRoutes] = useState<Route[]>([{ name: 'feed' }]),
    [revision, setRevision] = useState(0);
  const [composeOpen, setComposeOpen] = useState(false),
    [composeBusy, setComposeBusy] = useState(false);
  const theme = useTheme();
  const navigate = useCallback((route: Route) => {
    if (route.name === 'compose') {
      setComposeOpen(true);
      return;
    }
    setComposeOpen(false);
    if (route.name === 'feed') setRoutes([{ name: 'feed' }]);
    else setRoutes((old) => [...old, route]);
  }, []);
  const boot = useCallback(async () => {
    setBooting(true);
    setBootError(null);
    try {
      if (await getSession()) {
        const result = await api<{ authenticated: boolean }>('/api/v1/auth/session');
        if (!result.authenticated) {
          await clearSession();
          setUser(null);
        } else setUser(sessionResponseSchema.parse(result).user);
      }
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) setBootError(error);
    } finally {
      setBooting(false);
    }
  }, []);
  useEffect(() => {
    onSessionExpired(() => {
      setUser(null);
      setComposeOpen(false);
      setRoutes([{ name: 'feed' }]);
    });
    void boot();
  }, [boot]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (routes.length <= 1) return false;
      setRoutes((old) => old.slice(0, -1));
      return true;
    });
    return () => back.remove();
  }, [routes.length]);
  useEffect(() => {
    if (!user) return;
    void registerPush(false).catch(() => {});
    const token = Notifications.addPushTokenListener(() => {
      void registerPush(false).catch(() => {});
    });
    const received = Notifications.addNotificationReceivedListener(() => setRevision((v) => v + 1));
    const handle = (response: Notifications.NotificationResponse) => {
      navigate(pushRoute(response.notification.request.content.data));
      void Notifications.clearLastNotificationResponseAsync();
    };
    const tapped = Notifications.addNotificationResponseReceivedListener(handle);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handle(response);
    });
    const active = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setRevision((v) => v + 1);
        void registerPush(false).catch(() => {});
      }
    });
    return () => {
      token.remove();
      received.remove();
      tapped.remove();
      active.remove();
    };
  }, [user?.id, navigate]);
  const logout = async () => {
    await endNativeSession({
      unregisterDevice: unregisterPush,
      revokeSession: () => api('/api/v1/auth/logout', { method: 'POST' }),
      clearLocalSession: clearSession,
    });
    setUser(null);
    setComposeOpen(false);
    setRoutes([{ name: 'feed' }]);
  };
  const route = routes[routes.length - 1]!;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={appearance.dark ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {booting ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <ActivityIndicator accessibilityLabel="Hesabın yükleniyor" color={theme.accent} />
          </View>
        ) : bootError ? (
          <View style={styles.page}>
            <Txt>{errorMessage(bootError)}</Txt>
            <Button
              title="Yeniden dene"
              onPress={() => {
                void boot();
              }}
            />
          </View>
        ) : !user ? (
          <AuthEntry onLogin={setUser} />
        ) : user.accountKind === 'member' && !user.hasLocation ? (
          <LocationOnboarding onComplete={setUser} />
        ) : user.accountKind === 'member' &&
          user.interestSurveyRequired &&
          !user.interestSurveyCompleted ? (
          <InterestOnboarding onComplete={setUser} />
        ) : (
          <AppContext.Provider
            value={{ user, navigate, logout, revision, updateUser: setUser, setComposeBusy }}
          >
            <NativeShell
              user={user}
              active={route.name}
              canGoBack={routes.length > 1}
              onBack={() => setRoutes((old) => old.slice(0, -1))}
              onNavigate={(name) => {
                if (name === 'profile')
                  setRoutes([{ name: 'profile', username: user.profile.username }]);
                else if (name === 'compose') navigate({ name: 'compose' });
                else setRoutes([{ name }]);
              }}
            >
              <Screen key={JSON.stringify(route)} route={route} />
            </NativeShell>
            <Modal
              visible={composeOpen}
              transparent
              animationType="slide"
              onRequestClose={() => {
                if (!composeBusy) setComposeOpen(false);
              }}
            >
              <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              >
                <View
                  style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.5)', justifyContent: 'flex-end' }}
                >
                  <View
                    style={{
                      height: '90%',
                      backgroundColor: theme.bg,
                      borderTopLeftRadius: 16,
                      borderTopRightRadius: 16,
                    }}
                  >
                    <View style={[styles.row, { padding: 16, justifyContent: 'space-between' }]}>
                      <Txt large>Paylaş</Txt>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Kapat"
                        disabled={composeBusy}
                        onPress={() => setComposeOpen(false)}
                        style={{
                          minWidth: 44,
                          minHeight: 44,
                          justifyContent: 'center',
                          alignItems: 'center',
                        }}
                      >
                        <IconClose size={24} color={theme.text} />
                      </Pressable>
                    </View>
                    {composeOpen ? <Screen route={{ name: 'compose' }} /> : null}
                  </View>
                </View>
              </KeyboardAvoidingView>
            </Modal>
          </AppContext.Provider>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans: require('./assets/PlusJakartaSans-Variable.ttf'),
  });
  if (!fontsLoaded && !fontError)
    return (
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, justifyContent: 'center' }}>
          <ActivityIndicator accessibilityLabel="Yükleniyor" color="#50B5FF" />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
