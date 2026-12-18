import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  useWindowDimensions,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeFrame } from './safe-frame';
import * as Crypto from 'expo-crypto';
import {
  newsPostParts,
  createPostRequestSchema,
  createGroupPostRequestSchema,
  createPostResponseSchema,
  getPostResponseSchema,
  feedResponseSchema,
  postEligibilityResponseSchema,
  uploadPostMediaResponseSchema,
  postFriendTagOptionsResponseSchema,
  postBusinessTagOptionsResponseSchema,
  postCommentsResponseSchema,
  createPostCommentRequestSchema,
  createPostCommentResponseSchema,
  postLikesResponseSchema,
  updatePostCommentRequestSchema,
  adPlacementResponseSchema,
  type Post,
  type PostComment,
  type PostEligibilityResponse,
  type SponsoredFeedItem,
} from '@sosyospark/contracts';
import { api, API_ORIGIN } from './runtime';
import { useApp } from './app-context';
import { Query, Pages, Tabs } from './screen-kit';
import { useMessages, useLocale } from './locale';
import { dateTime } from './format';
import { Button, Card, Field, Txt, styles, useAction, useTheme } from './ui';
import { Avatar, RemoteImage } from './remote-media';
import { chooseMedia, uploadMedia, NativeVideo } from './media';
import { CheckboxField, SelectField } from './forms';
import { ReportForm } from './safety-pages';
import { ActionSheet } from './action-sheet';
import { useLiveUpdate } from './live-updates';
import { StoryStrip } from './stories';
import { NativeWeeklyStrip } from './weekly-questions';
import { NativeForm, text } from './native-form';
import { routeFromWebUrl } from './web-navigation';
import { fillRailAdSlots, interleaveFeedAds } from './reference-api/adsPlacement';
import * as saved from './reference-api/saved';
import { IconHeart, IconComment, IconRepost, IconBookmark, IconMore, IconClose } from './icons';

export function NativePostCard({
  post: incomingPost,
  refresh,
  depth = 0,
  allowRepost = true,
  initialComments = false,
}: {
  post: Post;
  refresh: () => void;
  depth?: number;
  allowRepost?: boolean;
  initialComments?: boolean;
}) {
  const { navigate, user } = useApp(),
    c = useTheme(),
    m = useMessages(),
    { busy, run } = useAction();
  const audience = {
    tr: {
      label: 'Herkese açık yap',
      title: 'Gönderi tüm üyelere açılsın mı?',
      detail:
        'Tüm şehirlerdeki oturum açmış kullanıcılar bu gönderiyi görebilecek. İlgi alanı şartı aranmayacak. Bu işlem geri alınamaz.',
      badge: 'Tüm üyeler',
    },
    en: {
      label: 'Share with all members',
      title: 'Make this post visible to all members?',
      detail:
        'Signed-in users in all cities can see this post regardless of interests. This cannot be undone.',
      badge: 'All members',
    },
    de: {
      label: 'Für alle Mitglieder freigeben',
      title: 'Diesen Beitrag für alle Mitglieder freigeben?',
      detail:
        'Angemeldete Nutzer aller Städte können diesen Beitrag unabhängig von Interessen sehen. Das lässt sich nicht rückgängig machen.',
      badge: 'Alle Mitglieder',
    },
  }[useLocale().locale];
  const [post, setPost] = useState(incomingPost),
    [unavailable, setUnavailable] = useState(false);
  const postVersion = useRef(0);
  const acceptPost = (next: Post) => {
    postVersion.current++;
    setPost(next);
  };
  useEffect(() => {
    if (!busy) {
      acceptPost(incomingPost);
      setUnavailable(false);
    }
  }, [incomingPost]);
  const reloadPost = async () => {
    if (busy) return;
    const version = postVersion.current;
    try {
      const data = await api(
        `/api/v1/posts/${incomingPost.publicId}`,
        {},
        getPostResponseSchema.parse,
      );
      if (version === postVersion.current) acceptPost(data.post);
    } catch (error) {
      if (
        version === postVersion.current &&
        error &&
        typeof error === 'object' &&
        'status' in error &&
        [403, 404, 410].includes(Number(error.status))
      )
        setUnavailable(true);
    }
  };
  useLiveUpdate(
    (event) =>
      event.postPublicId === incomingPost.publicId &&
      ['post.updated', 'post.counts_invalidated'].includes(event.type),
    () => void reloadPost(),
  );
  const [likers, setLikers] = useState(false);
  const [more, setMore] = useState<'menu' | 'report' | null>(null),
    [share, setShare] = useState(false),
    [comments, setComments] = useState(initialComments);
  const [media, setMedia] = useState<number | null>(null);
  const profile = post.organization
    ? { name: 'organization' as const, slug: post.organization.slug }
    : { name: 'profile' as const, username: post.author.username };
  const member = user.accountKind === 'member';
  const article = post.news ? newsPostParts(post.body, post.news.title) : null;
  const orderedMedia = [...post.media].sort((a, b) => a.position - b.position);
  const action = (label: string, icon: React.ReactNode, onPress: () => void, count?: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={{
        minWidth: 44,
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      }}
    >
      {icon}
      {count !== undefined ? <Txt muted>{count}</Txt> : null}
    </Pressable>
  );
  if (unavailable) return null;
  return (
    <Card>
      <View style={[styles.row, { flexWrap: 'nowrap' }]}>
        <Pressable
          style={[styles.row, { flex: 1, minHeight: 44 }]}
          accessibilityRole="button"
          accessibilityLabel={post.organization?.name ?? post.author.displayName}
          onPress={() => navigate(profile)}
        >
          <Avatar
            uri={post.organization?.logoUrl ?? post.author.avatarUrl}
            name={post.organization?.name ?? post.author.displayName}
          />
          <View style={{ flex: 1 }}>
            <Txt>{post.organization?.name ?? post.author.displayName}</Txt>
            <Txt muted>
              {dateTime(post.publishedAt)}
              {post.membersOnly
                ? ' · ' + audience.badge
                : post.visibility === 'friends'
                  ? ' · ' + m.feed.friendsBadge
                  : ''}
              {post.editedAt ? ' · Düzenlendi' : ''}
            </Txt>
          </View>
        </Pressable>
        {action('Gönderi seçenekleri', <IconMore size={22} color={c.muted} />, () =>
          setMore('menu'),
        )}
      </View>
      {post.boosted ? <Txt muted>{m.feed.boostedBadge}</Txt> : null}
      {post.interest ? <Txt muted>{post.interest.name}</Txt> : null}
      {!article && post.body ? <PostText post={post} /> : null}
      {post.event ? (
        <Button
          secondary
          title={post.event.title}
          onPress={() => navigate({ name: 'event', slug: post.event!.slug })}
        />
      ) : null}
      <View style={[styles.row, { gap: 4 }]}>
        {orderedMedia.map((item, index) => (
          <View key={item.id} style={{ width: post.media.length > 1 ? '49%' : '100%' }}>
            {item.mediaType === 'video' ? (
              <NativeVideo uri={item.url} />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fotoğrafı tam ekran aç"
                onPress={() => setMedia(index)}
              >
                <RemoteImage uri={item.url} style={styles.image} />
              </Pressable>
            )}
          </View>
        ))}
      </View>
      {article ? (
        <>
          <Txt large bold>
            {article.title}
          </Txt>
          {article.body ? <PostText post={post} body={article.body} /> : null}
        </>
      ) : null}
      {post.friendTags.length ? (
        <View style={styles.row}>
          <Txt muted>{m.feed.taggedWith}</Txt>
          {post.friendTags.map((friend) => (
            <Pressable
              key={friend.userId}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center' }}
              onPress={() => navigate({ name: 'profile', username: friend.username })}
            >
              <Txt>{friend.displayName}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      {post.businessTags.length ? (
        <View style={styles.row}>
          <Txt muted>{m.feed.taggedBusinessAt}</Txt>
          {post.businessTags.map((business) => (
            <Button
              key={business.publicId}
              secondary
              title={business.name}
              onPress={() => navigate({ name: 'organization', slug: business.slug })}
            />
          ))}
        </View>
      ) : null}
      {post.originalPost && depth < 2 ? (
        <NativePostCard post={post.originalPost} refresh={refresh} depth={depth + 1} />
      ) : post.kind === 'repost' ? (
        <Txt muted>{m.feed.repostUnavailable}</Txt>
      ) : null}
      {post.poll ? (
        <View style={{ gap: 6 }}>
          <Txt>{post.poll.question}</Txt>
          {post.poll.options.map((option) => (
            <Button
              key={option.publicId}
              secondary={!option.votedByViewer}
              title={`${option.body}${post.poll!.viewerOptionPublicId || (post.poll!.closesAt && Date.parse(post.poll!.closesAt) <= Date.now()) ? ` · ${option.voteCount}` : ''}`}
              disabled={
                busy ||
                !member ||
                !!post.poll!.viewerOptionPublicId ||
                (!!post.poll!.closesAt && Date.parse(post.poll!.closesAt) <= Date.now())
              }
              onPress={() =>
                void run(async () => {
                  const data = await api(
                    `/api/v1/posts/${post.publicId}/poll-vote`,
                    {
                      method: 'POST',
                      body: { optionPublicId: option.publicId },
                    },
                    getPostResponseSchema.parse,
                  );
                  acceptPost(data.post);
                })
              }
            />
          ))}
          <Txt muted>
            {post.poll.totalVotes} {m.feed.pollVotes}
          </Txt>
        </View>
      ) : null}
      {member ? (
        <View
          style={[
            styles.row,
            { justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border },
          ]}
        >
          {action(
            post.likedByViewer ? 'Beğenmekten vazgeç' : 'Beğen',
            <IconHeart size={22} color={post.likedByViewer ? '#D73558' : c.muted} />,
            () =>
              void run(async () => {
                const previous = post;
                acceptPost({
                  ...post,
                  likedByViewer: !post.likedByViewer,
                  likeCount: Math.max(0, post.likeCount + (post.likedByViewer ? -1 : 1)),
                });
                try {
                  const data = await api(
                    `/api/v1/posts/${post.publicId}/like`,
                    { method: previous.likedByViewer ? 'DELETE' : 'POST' },
                    getPostResponseSchema.parse,
                  );
                  acceptPost(data.post);
                } catch (error) {
                  acceptPost(previous);
                  throw error;
                }
              }),
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Beğenenler · ${post.likeCount}`}
            disabled={busy}
            onPress={() => setLikers(true)}
            style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
          >
            <Txt muted>{post.likeCount}</Txt>
          </Pressable>
          {action(
            'Yorumlar',
            <IconComment size={22} color={c.muted} />,
            () => setComments(!comments),
            post.commentCount,
          )}
          {allowRepost
            ? action('Paylaş', <IconRepost size={22} color={c.muted} />, () => setShare(!share))
            : null}
          <Bookmark entityType="post" id={post.publicId} />
        </View>
      ) : null}
      <ActionSheet
        visible={more !== null}
        title={more === 'report' ? m.feed.report : 'Gönderi seçenekleri'}
        onClose={() => setMore(null)}
      >
        {more === 'report' ? (
          <ReportForm targetType="post" targetPublicId={post.publicId} />
        ) : (
          <>
            <Button
              secondary
              title="Gönderiyi aç"
              onPress={() => {
                setMore(null);
                navigate({ name: 'post', id: post.publicId });
              }}
            />
            <Button
              secondary
              title="Dışarıda paylaş"
              onPress={() => {
                setMore(null);
                void Share.share({ message: `${API_ORIGIN}/gonderi/${post.publicId}` });
              }}
            />
            {member && !post.viewerCanDelete ? (
              <Button secondary title={m.feed.report} onPress={() => setMore('report')} />
            ) : null}
            {post.viewerCanDelete &&
            post.visibility === 'friends' &&
            !post.organization &&
            !post.news ? (
              <Button
                secondary
                title={audience.label}
                disabled={busy}
                onPress={() =>
                  Alert.alert(audience.title, audience.detail, [
                    { text: m.shell.cancel, style: 'cancel' },
                    {
                      text: audience.label,
                      onPress: () =>
                        void run(async () => {
                          const result = await api(
                            `/api/v1/posts/${post.publicId}/open-to-members`,
                            { method: 'POST' },
                            getPostResponseSchema.parse,
                          );
                          acceptPost(result.post);
                          setMore(null);
                        }),
                    },
                  ])
                }
              />
            ) : null}
            {post.viewerCanDelete && !post.news ? (
              <Button
                secondary
                title="Gönderiyi sil"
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
                          setMore(null);
                          setUnavailable(true);
                        }),
                    },
                  ])
                }
              />
            ) : null}
          </>
        )}
      </ActionSheet>
      {share ? (
        <>
          <Button
            secondary
            title="Bağlantıyı paylaş"
            onPress={() => void Share.share({ message: `${API_ORIGIN}/gonderi/${post.publicId}` })}
          />
          <NativePostComposer
            embedded
            repost={post.publicId}
            onSaved={() => {
              setShare(false);
              refresh();
            }}
          />
        </>
      ) : null}
      <ActionSheet visible={likers} title="Beğenenler" onClose={() => setLikers(false)}>
        {likers ? (
          <Pages
            embedded
            identity={`post-likes/${post.publicId}`}
            load={async (cursor) => {
              const data = await api(
                `/api/v1/posts/${post.publicId}/likes?limit=30${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
                {},
                postLikesResponseSchema.parse,
              );
              return { items: data.users, nextCursor: data.nextCursor };
            }}
            itemKey={(person) => person.username}
            empty="Henüz beğenen yok."
            render={(person) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={person.displayName}
                onPress={() => {
                  setLikers(false);
                  navigate({ name: 'profile', username: person.username });
                }}
                style={[styles.row, { minHeight: 56 }]}
              >
                <Avatar uri={person.avatarUrl} name={person.displayName} />
                <Txt>{person.displayName}</Txt>
              </Pressable>
            )}
          />
        ) : null}
      </ActionSheet>
      {comments ? (
        <NativeComments
          id={post.publicId}
          onChanged={(next) => {
            if (next) acceptPost(next);
            else void reloadPost();
          }}
        />
      ) : null}
      <Modal
        visible={media !== null}
        statusBarTranslucent
        navigationBarTranslucent
        animationType="fade"
        onRequestClose={() => setMedia(null)}
      >
        <SafeFrame style={{ backgroundColor: c.bg }}>
          {media !== null ? (
            <>
              <Button secondary title="Kapat" onPress={() => setMedia(null)} />
              <View style={{ flex: 1, justifyContent: 'center' }}>
                {orderedMedia[media]?.mediaType === 'video' ? (
                  <NativeVideo uri={orderedMedia[media]!.url} />
                ) : (
                  <RemoteImage
                    uri={orderedMedia[media]?.url}
                    resizeMode="contain"
                    style={{ width: '100%', height: '90%' }}
                  />
                )}
              </View>
              <View style={styles.row}>
                <Button
                  secondary
                  title="Önceki"
                  disabled={media <= 0}
                  onPress={() => setMedia(media - 1)}
                />
                <Txt>
                  {media + 1}/{post.media.length}
                </Txt>
                <Button
                  secondary
                  title="Sonraki"
                  disabled={media >= post.media.length - 1}
                  onPress={() => setMedia(media + 1)}
                />
              </View>
            </>
          ) : null}
        </SafeFrame>
      </Modal>
    </Card>
  );
}
function PostText({ post, body = post.body }: { post: Post; body?: string | null }) {
  const c = useTheme(),
    { navigate } = useApp();
  const parts = (body ?? '').split(/(https?:\/\/[^\s<>]+|@[a-zA-Z0-9_.]+)/g);
  return (
    <Text
      selectable
      style={{ fontFamily: 'PlusJakartaSans', color: c.text, fontSize: 14, lineHeight: 23 }}
    >
      {parts.map((part, index) => {
        const mention = post.mentions.find((item) => `@${item.username}` === part);
        if (mention)
          return (
            <Text
              key={index}
              accessibilityRole="link"
              style={{ color: c.link }}
              onPress={() => navigate({ name: 'profile', username: mention.username })}
            >
              {part}
            </Text>
          );
        if (/^https?:\/\//.test(part))
          return (
            <Text
              key={index}
              accessibilityRole="link"
              style={{ color: c.link }}
              onPress={() => {
                const target = routeFromWebUrl(part);
                if (target) navigate(target);
                else {
                  try {
                    const url = new URL(part);
                    if (
                      ['http:', 'https:'].includes(url.protocol) &&
                      !url.username &&
                      !url.password
                    )
                      void Linking.openURL(url.toString());
                  } catch {}
                }
              }}
            >
              {part}
            </Text>
          );
        return part;
      })}
    </Text>
  );
}
export function Bookmark({ entityType, id }: { entityType: saved.SavedEntityType; id: string }) {
  const c = useTheme(),
    { busy, run } = useAction();
  const [selected, setSelected] = useState(false),
    [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    setLoaded(false);
    void saved
      .fetchSavedStatus(entityType, id)
      .then((data) => {
        if (active) {
          setSelected(data.saved);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [entityType, id]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={selected ? 'Kaydedilenlerden kaldır' : 'Kaydet'}
      accessibilityState={{ selected, disabled: busy || !loaded }}
      disabled={busy || !loaded}
      style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}
      onPress={() =>
        void run(async () => {
          const previous = selected;
          setSelected(!previous);
          try {
            if (previous) await saved.unsaveItem(entityType, id);
            else await saved.saveItem(entityType, id);
          } catch (error) {
            setSelected(previous);
            throw error;
          }
        })
      }
    >
      <IconBookmark size={22} color={selected ? c.accent : c.muted} />
    </Pressable>
  );
}

export function NativePostPage({ id }: { id: string }) {
  return (
    <Query
      identity={`post/${id}`}
      load={() => api(`/api/v1/posts/${id}`, {}, getPostResponseSchema.parse)}
    >
      {({ post }, refresh) => (
        <>
          <NativePostCard post={post} refresh={refresh} initialComments />
        </>
      )}
    </Query>
  );
}
export function NativeComments({
  id,
  onChanged,
}: {
  id: string;
  onChanged: (post?: Post) => void;
}) {
  const [revision, setRevision] = useState(0),
    [added, setAdded] = useState<PostComment | null>(null),
    key = useRef(Crypto.randomUUID());
  const { user } = useApp();
  useLiveUpdate(
    (event) => event.postPublicId === id && event.type === 'post.counts_invalidated',
    () => setRevision((value) => value + 1),
  );
  const refresh = (next?: Post) => {
    setRevision((n) => n + 1);
    onChanged(next);
  };
  return (
    <>
      <Pages
        embedded
        identity={`post-comments/${id}`}
        reloadKey={revision}
        prependItem={added}
        load={async (cursor) => {
          const data = await api(
            `/api/v1/posts/${id}/comments?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
            {},
            postCommentsResponseSchema.parse,
          );
          return { items: data.comments, nextCursor: data.nextCursor };
        }}
        itemKey={(comment) => comment.publicId}
        empty="Henüz yorum yok."
        render={(comment) => <CommentCard comment={comment} postId={id} refresh={refresh} />}
      />
      {user.accountKind === 'member' ? (
        <NativeForm
          embedded
          resetAfterSave
          title="Yorum yaz"
          submitLabel="Gönder"
          fields={[{ name: 'body', label: 'Yorumun', kind: 'textarea', maxLength: 1000 }]}
          onSubmit={async (v) => {
            const data = await api(
              `/api/v1/posts/${id}/comments`,
              {
                method: 'POST',
                body: createPostCommentRequestSchema.parse({
                  body: text(v, 'body'),
                  clientMutationId: key.current,
                }),
              },
              createPostCommentResponseSchema.parse,
            );
            key.current = Crypto.randomUUID();
            setAdded(data.comment);
            onChanged(data.post);
          }}
        />
      ) : null}
    </>
  );
}
function CommentCard({
  comment,
  postId,
  refresh,
}: {
  comment: PostComment;
  postId: string;
  refresh: () => void;
}) {
  const { navigate, user } = useApp(),
    { busy, run } = useAction(),
    [editing, setEditing] = useState(false),
    [report, setReport] = useState(false);
  return (
    <Card>
      <View style={styles.row}>
        <Avatar uri={comment.author.avatarUrl} name={comment.author.displayName} size={32} />
        <Pressable
          accessibilityRole="button"
          onPress={() => navigate({ name: 'profile', username: comment.author.username })}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Txt>{comment.author.displayName}</Txt>
        </Pressable>
      </View>
      <Txt>{comment.body}</Txt>
      <Txt muted>{dateTime(comment.createdAt)}</Txt>
      {comment.viewerCanEdit ? (
        <Button secondary title="Düzenle" onPress={() => setEditing(!editing)} />
      ) : null}
      {editing ? (
        <NativeForm
          embedded
          title="Yorumu düzenle"
          fields={[{ name: 'body', label: 'Yorum', kind: 'textarea', maxLength: 1000 }]}
          initial={{ body: comment.body }}
          onSubmit={async (v) => {
            await api(`/api/v1/posts/${postId}/comments/${comment.publicId}`, {
              method: 'PATCH',
              body: updatePostCommentRequestSchema.parse({ body: text(v, 'body') }),
            });
            setEditing(false);
            refresh();
          }}
        />
      ) : null}
      {comment.viewerCanDelete ? (
        <Button
          secondary
          title="Sil"
          disabled={busy}
          onPress={() =>
            Alert.alert('Yorumu sil', 'Bu yorumu silmek istediğinden emin misin?', [
              { text: 'Vazgeç', style: 'cancel' },
              {
                text: 'Sil',
                style: 'destructive',
                onPress: () =>
                  void run(async () => {
                    await api(`/api/v1/posts/${postId}/comments/${comment.publicId}`, {
                      method: 'DELETE',
                    });
                    refresh();
                  }),
              },
            ])
          }
        />
      ) : null}
      {user.id !== comment.author.userId ? (
        <Button secondary title="Bildir" onPress={() => setReport(!report)} />
      ) : null}
      {report ? <ReportForm targetType="comment" targetPublicId={comment.publicId} /> : null}
    </Card>
  );
}

type ComposerProps = {
  markDraft?: (changed: boolean) => void;
  embedded?: boolean;
  eventId?: string;
  interestId?: string;
  fixedTarget?: boolean;
  groupSlug?: string;
  organizationId?: string;
  repost?: string;
  onSaved?: () => void;
};
export function NativePostComposer(props: ComposerProps) {
  if (props.groupSlug || props.organizationId)
    return <SelectedPostComposer {...props} eligibility={null} />;
  return (
    <Query
      embedded={props.embedded}
      identity={`composer-eligibility/${props.eventId}/${props.repost}`}
      load={() => api('/api/v1/posts/eligibility', {}, postEligibilityResponseSchema.parse)}
    >
      {(data) => <SelectedPostComposer {...props} eligibility={data} />}
    </Query>
  );
}
export function SelectedPostComposer({
  markDraft,
  eligibility,
  eventId,
  interestId,
  fixedTarget = false,
  groupSlug,
  organizationId,
  repost,
  onSaved,
}: ComposerProps & { eligibility: PostEligibilityResponse | null }) {
  const { user, navigate, setComposeBusy } = useApp(),
    { busy, run } = useAction(),
    m = useMessages();
  const [body, setBody] = useState(''),
    [target, setTarget] = useState(
      eventId ? `event:${eventId}` : interestId ? `interest:${interestId}` : '',
    ),
    [previewBody, preview] = useState(false),
    [scope, setScope] = useState<'district' | 'province'>('district'),
    [friendsOnly, setFriendsOnly] = useState(false),
    [showInFeed, setShowInFeed] = useState(false);
  const [media, setMedia] = useState<{ token: string; uri: string; video: boolean }[]>([]),
    [poll, setPoll] = useState(false),
    [question, setQuestion] = useState(''),
    [options, setOptions] = useState(['', '']);
  const [friendTags, setFriends] = useState<string[]>([]),
    [businessTags, setBusinesses] = useState<string[]>([]),
    [tags, setTags] = useState(false),
    [tagQuery, setTagQuery] = useState(''),
    [tagSearch, setTagSearch] = useState('');
  useEffect(() => {
    if (!tags || !tagQuery.trim()) {
      setTagSearch('');
      return;
    }
    const timer = setTimeout(() => setTagSearch(tagQuery.trim()), 180);
    return () => clearTimeout(timer);
  }, [tags, tagQuery]);
  const scoped = !!groupSlug || !!organizationId,
    selectedEvent = eligibility?.events.find((event) => `event:${event.publicId}` === target);
  const selectedInterest = eligibility?.interests.find(
    (interest) => `interest:${interest.publicId}` === target,
  );
  const allowed =
    scoped ||
    (!!selectedEvent && selectedEvent.remainingPosts > 0) ||
    (!!selectedInterest && eligibility!.interestPostsToday < eligibility!.interestPostsDailyLimit);
  const limit = Math.min(4, user.premium.postMediaLimit);
  useEffect(() => {
    markDraft?.(body.trim().length >= 40);
    return () => markDraft?.(false);
  }, [body, markDraft]);
  useEffect(() => {
    setComposeBusy(busy);
    return () => setComposeBusy(false);
  }, [busy, setComposeBusy]);
  const upload = async () => {
    const asset = await chooseMedia(!!selectedEvent && !scoped);
    if (!asset) return;
    const path = groupSlug
      ? `/api/v1/groups/${encodeURIComponent(groupSlug)}/posts/media`
      : organizationId
        ? `/api/v1/organizations/${organizationId}/posts/media`
        : `/api/v1/posts/media${selectedEvent ? `?eventPublicId=${selectedEvent.publicId}` : ''}`;
    const result = await uploadMedia(path, asset, uploadPostMediaResponseSchema.parse);
    setMedia((old) => [
      ...old,
      { token: result.mediaToken, uri: asset.uri, video: result.media.mediaType === 'video' },
    ]);
  };
  return (
    <Card>
      <Txt large>
        {fixedTarget
          ? (selectedEvent?.title ?? selectedInterest?.name)
          : repost
            ? m.feed.repostLabel
            : 'Bir şey paylaş'}
      </Txt>
      {!scoped && !fixedTarget ? (
        <>
          <SelectField
            label="Paylaşım alanı"
            value={target}
            disabled={busy || media.length > 0}
            onChange={setTarget}
            options={[
              { id: '', name: 'Seç' },
              ...(eligibility?.events ?? []).map((event) => ({
                id: `event:${event.publicId}`,
                name: `${event.title} · ${event.remainingPosts}/${event.maxPosts}`,
              })),
              ...(eligibility?.interests ?? []).map((interest) => ({
                id: `interest:${interest.publicId}`,
                name: interest.name,
              })),
            ]}
          />
          {selectedEvent ? (
            <Txt muted>
              Paylaşım süresi: {dateTime(selectedEvent.postingClosesAt)} · Akış kotası:{' '}
              {selectedEvent.remainingFeedPosts}/{selectedEvent.maxFeedPosts}
            </Txt>
          ) : null}
          {selectedInterest ? (
            <Txt muted>
              Bugün{' '}
              {Math.max(0, eligibility!.interestPostsDailyLimit - eligibility!.interestPostsToday)}{' '}
              hakkın kaldı · Türkiye saatiyle 03.00’te yenilenir
            </Txt>
          ) : null}
        </>
      ) : null}
      <Field
        label="Paylaşımın"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={2000}
        editable={!busy}
      />
      {!fixedTarget ? (
        <>
          <SelectField
            label="Kapsam"
            value={scope}
            disabled={busy}
            onChange={(v) => setScope(v as 'district' | 'province')}
            options={[
              { id: 'district', name: m.feed.scopeDistrict },
              { id: 'province', name: m.feed.scopeProvince },
            ]}
          />
        </>
      ) : null}
      {!scoped ? (
        <>
          <CheckboxField value={friendsOnly} onChange={setFriendsOnly} disabled={busy}>
            {m.feed.visibilityFriends}
          </CheckboxField>
          {selectedEvent && selectedEvent.remainingFeedPosts > 0 ? (
            <CheckboxField value={showInFeed} onChange={setShowInFeed} disabled={busy}>
              Şehir akışında da göster
            </CheckboxField>
          ) : null}
          {!repost && !fixedTarget ? (
            <CheckboxField value={poll} onChange={setPoll} disabled={busy}>
              Anket ekle
            </CheckboxField>
          ) : null}
          {poll ? (
            <>
              <Field
                label="Anket sorusu"
                value={question}
                onChangeText={setQuestion}
                maxLength={240}
              />
              {options.map((option, index) => (
                <View key={index} style={{ gap: 6 }}>
                  <Field
                    label={`Seçenek ${index + 1}`}
                    value={option}
                    maxLength={160}
                    onChangeText={(value) =>
                      setOptions((old) => old.map((v, i) => (i === index ? value : v)))
                    }
                  />
                  {options.length > 2 ? (
                    <Button
                      secondary
                      title="Seçeneği kaldır"
                      onPress={() => setOptions((old) => old.filter((_, i) => i !== index))}
                    />
                  ) : null}
                </View>
              ))}
              {options.length < 6 ? (
                <Button
                  secondary
                  title="Seçenek ekle"
                  onPress={() => setOptions([...options, ''])}
                />
              ) : null}
            </>
          ) : null}
          <Button secondary title="Kişi / işletme etiketle" onPress={() => setTags(!tags)} />
          {tags ? (
            <>
              <Field
                label="Etiket ara"
                value={tagQuery}
                onChangeText={setTagQuery}
                maxLength={80}
              />
              {tagSearch && tagSearch === tagQuery.trim() ? (
                <Query
                  key={tagSearch}
                  embedded
                  identity={`tag-options/${tagSearch}`}
                  load={async () => {
                    const q = encodeURIComponent(tagSearch);
                    const [businesses, friends] = await Promise.all([
                      api(
                        `/api/v1/posts/tag-options/businesses?q=${q}`,
                        {},
                        postBusinessTagOptionsResponseSchema.parse,
                      ),
                      tagSearch.length < 2
                        ? { friends: [] }
                        : api(
                            `/api/v1/posts/tag-options/friends?q=${q}`,
                            {},
                            postFriendTagOptionsResponseSchema.parse,
                          ),
                    ]);
                    return { ...businesses, ...friends };
                  }}
                >
                  {(data) => (
                    <>
                      {!data.businesses.length && !data.friends.length ? (
                        <Txt muted>{m.feed.tagOptionsEmpty}</Txt>
                      ) : null}
                      {data.businesses.map((business) => (
                        <CheckboxField
                          key={business.publicId}
                          value={businessTags.includes(business.publicId)}
                          disabled={
                            busy ||
                            (businessTags.length >= 5 && !businessTags.includes(business.publicId))
                          }
                          onChange={(on) =>
                            setBusinesses((old) =>
                              on
                                ? [...old, business.publicId]
                                : old.filter((id) => id !== business.publicId),
                            )
                          }
                        >
                          {business.name} · @{business.slug}
                        </CheckboxField>
                      ))}
                      {data.friends.map((friend) => (
                        <CheckboxField
                          key={friend.userId}
                          value={friendTags.includes(friend.userId)}
                          disabled={
                            busy || (friendTags.length >= 10 && !friendTags.includes(friend.userId))
                          }
                          onChange={(on) =>
                            setFriends((old) =>
                              on
                                ? [...old, friend.userId]
                                : old.filter((id) => id !== friend.userId),
                            )
                          }
                        >
                          {friend.displayName}
                        </CheckboxField>
                      ))}
                    </>
                  )}
                </Query>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {media.map((item, index) => (
        <View key={item.token} style={{ gap: 8 }}>
          {item.video ? (
            <NativeVideo local uri={item.uri} />
          ) : (
            <Image source={{ uri: item.uri }} style={styles.image} />
          )}
          <View style={styles.row}>
            <Button
              secondary
              title="Kaldır"
              disabled={busy}
              onPress={() => setMedia((old) => old.filter((v) => v.token !== item.token))}
            />
            <Button
              secondary
              title="Öne al"
              disabled={busy || index === 0}
              onPress={() =>
                setMedia((old) => {
                  const next = [...old];
                  [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                  return next;
                })
              }
            />
          </View>
        </View>
      ))}
      <Button
        secondary
        title={`Fotoğraf${selectedEvent && !scoped ? ' / video' : ''} ekle · ${media.length}/${limit}`}
        disabled={busy || media.length >= limit || !allowed}
        onPress={() => void run(upload)}
      />
      {!allowed ? (
        <Txt muted translateText>
          Paylaşmak için uygun bir etkinlik veya ilgi alanı seç. Günlük paylaşım hakkın dolmuş
          olabilir.
        </Txt>
      ) : null}
      <Txt muted>
        {scoped
          ? 'Seçtiğin topluluğun görünürlük kuralları geçerli.'
          : friendsOnly
            ? 'Bu gönderiyi profilinde ve paylaşıldığı sayfalarda yalnızca sen ve arkadaşların görebilir.'
            : selectedEvent && !showInFeed
              ? 'Etkinlik sayfasında paylaşılacak.'
              : scope === 'district'
                ? 'İlçe akışında görünebilir.'
                : 'İl akışında görünebilir.'}
      </Txt>
      <Button
        secondary
        title={previewBody ? 'Önizlemeyi kapat' : 'Önizle'}
        onPress={() => preview(!previewBody)}
      />
      {previewBody ? (
        <Card>
          <Txt>{body}</Txt>
        </Card>
      ) : null}
      <Button
        title="Paylaş"
        disabled={busy || !allowed || (!body.trim() && !media.length && !repost && !poll)}
        onPress={() =>
          void run(async () => {
            const common = {
              scope,
              body: body.trim() || null,
              mediaTokens: media.map((item) => item.token),
            };
            if (scoped)
              await api(
                groupSlug
                  ? `/api/v1/groups/${encodeURIComponent(groupSlug)}/posts`
                  : `/api/v1/organizations/${organizationId}/posts`,
                { method: 'POST', body: createGroupPostRequestSchema.parse(common) },
                createPostResponseSchema.parse,
              );
            else
              await api(
                '/api/v1/posts',
                {
                  method: 'POST',
                  body: createPostRequestSchema.parse({
                    ...common,
                    visibility: friendsOnly ? 'friends' : 'same_city',
                    ...(selectedEvent
                      ? { eventPublicId: selectedEvent.publicId }
                      : { interestPublicId: selectedInterest!.publicId }),
                    showInFeed:
                      !!selectedInterest || (showInFeed && !!selectedEvent?.remainingFeedPosts),
                    friendTagUserIds: friendTags,
                    businessTagPublicIds: businessTags,
                    ...(repost ? { repostOfPublicId: repost } : {}),
                    ...(poll ? { poll: { question: question.trim() || null, options } } : {}),
                  }),
                },
                createPostResponseSchema.parse,
              );
            setBody('');
            setFriendsOnly(false);
            setMedia([]);
            setOptions(['', '']);
            setPoll(false);
            setFriends([]);
            setBusinesses([]);
            if (onSaved) onSaved();
            else navigate({ name: 'feed' });
          })
        }
      />
    </Card>
  );
}

type NativeFeedItem =
  { type: 'post'; post: Post } | SponsoredFeedItem | { type: 'preview'; slot: 1 | 2 };
export function NativeFeed() {
  const { user, navigate } = useApp();
  return (
    <Pages<NativeFeedItem>
      autoLoadMore
      identity={`feed/${user.premium.adFree}`}
      load={async (cursor) => {
        const [data, ads] = await Promise.all([
          api(
            `/api/v1/feed?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
            {},
            feedResponseSchema.parse,
          ),
          !cursor && !user.premium.adFree
            ? api('/api/v1/ads/placement/rail', {}, adPlacementResponseSchema.parse)
                .then((data) => data.ads)
                .catch(() => [])
            : Promise.resolve([]),
        ]);
        const posts = data.posts.map((post) => ({ type: 'post' as const, post }));
        const organic = data.items?.some((item) => item.type === 'post')
          ? data.items.filter((item): item is { type: 'post'; post: Post } => item.type === 'post')
          : posts;
        const items: NativeFeedItem[] =
          !cursor && !user.premium.adFree
            ? interleaveFeedAds(
                organic,
                fillRailAdSlots(ads).filter((slot) => slot.kind === 'ad' || organic.length > 0),
              ).map((item) =>
                item.kind === 'feed'
                  ? item.item
                  : item.kind === 'ad'
                    ? item.ad
                    : { type: 'preview', slot: item.slot },
              )
            : organic;
        return { items, nextCursor: data.nextCursor };
      }}
      itemKey={(item) =>
        item.type === 'post'
          ? item.post.publicId
          : item.type === 'preview'
            ? `preview:${item.slot}`
            : `ad:${item.publicId}`
      }
      empty="Henüz bir paylaşım yok. Etkinlikleri keşfetmeye başlayabilirsin."
      header={
        <>
          <StoryStrip key={user.premium.dailyStoryLimit} viewerUserId={user.id} />
          <NativeWeeklyStrip />
          <Button secondary title="Mahallem" onPress={() => navigate({ name: 'neighborhood' })} />
        </>
      }
      render={(item, refresh) =>
        item.type === 'post' ? (
          <NativePostCard post={item.post} refresh={refresh} />
        ) : user.premium.adFree ? null : item.type === 'preview' ? (
          <Card>
            <Txt muted translateText>
              Reklam alanı
            </Txt>
            <Button
              secondary
              title="Reklam vermek istiyorum"
              onPress={() => navigate({ name: 'supportTickets' })}
            />
          </Card>
        ) : (
          <SponsoredCard item={item} />
        )
      }
    />
  );
}
function SponsoredCard({ item }: { item: SponsoredFeedItem }) {
  const { navigate } = useApp(),
    dimensions = useWindowDimensions();
  const view = useRef<React.ComponentRef<typeof View>>(null),
    recorded = useRef(false),
    clicked = useRef(false),
    measuring = useRef(false);
  const record = async (kind: 'impression' | 'click') => {
    try {
      await api(
        item.managed
          ? `/api/v1/manual-ads/${item.publicId}/delivery`
          : `/api/v1/ads/${item.publicId}/${kind}`,
        { method: 'POST', ...(item.managed ? { body: { kind } } : {}) },
      );
      return true;
    } catch {
      return false;
    }
  };
  useEffect(() => {
    let active = true;
    const measure = () => {
      if (recorded.current || measuring.current || AppState.currentState !== 'active') return;
      view.current?.measureInWindow((_x, y, _width, height) => {
        if (
          !active ||
          height <= 0 ||
          Math.max(0, Math.min(y + height, dimensions.height) - Math.max(0, y)) / height < 0.5
        )
          return;
        measuring.current = true;
        void record('impression')
          .then((ok) => {
            if (active) recorded.current = ok;
          })
          .finally(() => {
            measuring.current = false;
          });
      });
    };
    const timer = setInterval(measure, 1000);
    measure();
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [item.publicId, item.managed, dimensions.height]);
  const open = () => {
    if (!clicked.current) {
      clicked.current = true;
      void record('click').then((ok) => {
        if (!ok) clicked.current = false;
      });
    }
    const href = item.targetUrl || item.ctaPath,
      target = routeFromWebUrl(href);
    if (target) navigate(target);
    else {
      try {
        const url = new URL(href);
        if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
          void Linking.openURL(url.toString());
          return;
        }
      } catch {}
      navigate({ name: 'organization', slug: item.organizationSlug });
    }
  };
  return (
    <View ref={view} collapsable={false}>
      <Card>
        <Txt muted translateText>
          Sponsorlu
        </Txt>
        {item.imageMobileUrl || item.imageUrl ? (
          <RemoteImage uri={item.imageMobileUrl ?? item.imageUrl} style={styles.image} />
        ) : null}
        <Txt muted>{item.organizationName}</Txt>
        <Txt large>{item.title}</Txt>
        <Txt>{item.body}</Txt>
        <Button secondary title={item.ctaLabel || 'İncele'} onPress={open} />
      </Card>
    </View>
  );
}
