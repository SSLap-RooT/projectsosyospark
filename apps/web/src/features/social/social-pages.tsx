'use client';

import type {
  FriendRequest,
  PublicUserProfile,
  UserSummary,
  ShowcaseItemsResponse,
  Story,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { formatCount, formatDate, formatDateTime, formatRelative } from '../../components/format';
import {
  IconBan,
  IconCalendar,
  IconCheck,
  IconChevronRight,
  IconClose,
  IconClock,
  IconEyeOff,
  IconGroups,
  IconHash,
  IconMapPin,
  IconSearch,
  IconSettings,
  IconShoppingBag,
  IconUserCheck,
  IconUserMinus,
  IconUserPlus,
  IconUsers,
} from '../../components/icons';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Note,
  PageContainer,
  PageHeader,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  SearchEmptyBlock,
  StatusTag,
  TabNav,
  ActionMenu,
  UserAvatar,
} from '../../components/ui';
import {
  authPath,
  eventPath,
  groupPath,
  myShowcasePath,
  publicUserPath,
  storyPath,
} from '../auth/routes';
import { fetchPublicShowcase } from '../showcase/showcase-api';
import { fetchStoryArchive } from '../feed/feed-api';
import { ProfileShowcasePreview } from '../showcase/profile-showcase-preview';
import { ShowcaseGrid } from '../showcase/showcase-grid';
import { StartDmButton } from '../messages/start-dm-button';
import { ProfilePosts } from '../feed/profile-posts';
import { ProfileTabs } from './profile-tabs';
import type { Locale, Messages } from '../locale';
import {
  acceptFriendRequest,
  blockUser,
  cancelFriendRequest,
  fetchFriendRequests,
  fetchFriends,
  fetchPublicProfile,
  fetchUserFriends,
  muteUser,
  rejectFriendRequest,
  removeFriend,
  searchPeople,
  sendFriendRequest,
  unblockUser,
  unmuteUser,
  discoverPeople,
  fetchProfileEvents,
  fetchProfileGroups,
} from './social-api';
import { SocialCompatibilitySummary, toPerson, UserCard, UserRow } from './user-row';
import { ProfileBadgeRow } from './profile-badges';
import { UserFriendsList } from './user-friends-list';
import { SocialContextText, socialContextLines } from './social-context';

function friendTabs(locale: Locale, messages: Messages, active: 'friends' | 'requests') {
  return [
    {
      href: authPath(locale, 'friends'),
      label: messages.social.friendsTitle,
      active: active === 'friends',
    },
    {
      href: authPath(locale, 'friendRequests'),
      label: messages.social.requestsTitle,
      active: active === 'requests',
    },
  ];
}

/* ------------------------------------------------------------------ profile */

type ProfileEventItem = {
  slug: string;
  title: string;
  startsAt: string;
  attendanceLevel?: 'none' | 'self_present' | 'verified';
};

type ProfileGroupItem = {
  slug: string;
  name: string;
  memberCount: number;
};

export function ProfileEventsPanel({
  locale,
  messages,
  events,
}: {
  locale: Locale;
  messages: Messages;
  events: ProfileEventItem[];
}) {
  return (
    <Panel>
      <PanelBody>
        <ul className="profile-entity-grid" aria-label={messages.social.tabEvents}>
          {events.map((item) => {
            const attendanceLabel =
              item.attendanceLevel === 'verified'
                ? messages.social.verifiedAttendanceLabel
                : item.attendanceLevel === 'self_present'
                  ? messages.social.attendedLabel
                  : null;

            return (
              <li key={item.slug}>
                <Link
                  className="profile-entity-card profile-entity-card--event"
                  href={eventPath(locale, item.slug)}
                >
                  <span className="profile-entity-card__visual" aria-hidden="true">
                    <IconCalendar size={22} />
                  </span>
                  <span className="profile-entity-card__body">
                    <span className="profile-entity-card__title">{item.title}</span>
                    <span className="profile-entity-card__meta">
                      <IconClock size={15} />
                      <time dateTime={item.startsAt}>{formatDateTime(item.startsAt, locale)}</time>
                    </span>
                    {attendanceLabel ? (
                      <StatusTag
                        tone={item.attendanceLevel === 'verified' ? 'success' : 'brand'}
                        className="profile-entity-card__status"
                      >
                        {attendanceLabel}
                      </StatusTag>
                    ) : null}
                  </span>
                  <IconChevronRight className="profile-entity-card__chevron" size={18} />
                </Link>
              </li>
            );
          })}
        </ul>
      </PanelBody>
    </Panel>
  );
}

export function ProfileGroupsPanel({
  locale,
  messages,
  groups,
}: {
  locale: Locale;
  messages: Messages;
  groups: ProfileGroupItem[];
}) {
  return (
    <Panel>
      <PanelBody>
        <ul className="profile-entity-grid" aria-label={messages.social.tabGroups}>
          {groups.map((item) => (
            <li key={item.slug}>
              <Link
                className="profile-entity-card profile-entity-card--group"
                href={groupPath(locale, item.slug)}
              >
                <span className="profile-entity-card__visual" aria-hidden="true">
                  <IconGroups size={22} />
                </span>
                <span className="profile-entity-card__body">
                  <span className="profile-entity-card__title">{item.name}</span>
                  <span className="profile-entity-card__meta">
                    <IconUsers size={15} />
                    <span>
                      {formatCount(item.memberCount, locale)} {messages.shell.memberCount}
                    </span>
                  </span>
                </span>
                <IconChevronRight className="profile-entity-card__chevron" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      </PanelBody>
    </Panel>
  );
}

/**
 * Friends preview shared by the viewer's own profile and public profiles.
 * `friends === null` means the list is not visible to this viewer.
 */
export function ProfileFriendsPanel({
  locale,
  messages,
  friends,
  friendCount,
  username,
}: {
  locale: Locale;
  messages: Messages;
  friends: UserSummary[] | null;
  friendCount?: number | null;
  username?: string;
}) {
  const visibleFriends = friendCount === null ? null : friends;
  return (
    <Panel>
      <PanelHead
        title={messages.social.friendsPreviewTitle}
        {...(typeof friendCount === 'number' ? { description: `${friendCount}` } : {})}
        actions={
          visibleFriends !== null ? (
            <Link
              className="ss-link"
              href={
                username
                  ? `${publicUserPath(locale, username)}?tab=friends`
                  : authPath(locale, 'friends')
              }
            >
              {messages.social.viewAllFriends}
            </Link>
          ) : undefined
        }
      />
      <PanelBody>
        {visibleFriends === null ? (
          <p className="ss-head__lead" style={{ margin: 0 }}>
            {locale === 'tr' ? 'Arkadaş listesi gizli' : messages.social.friendsPrivate}
          </p>
        ) : visibleFriends.length === 0 ? (
          <p className="ss-head__lead" style={{ margin: 0 }}>
            {messages.social.emptyFriends}
          </p>
        ) : (
          <div className="profile-friends-grid">
            {visibleFriends.slice(0, 9).map((friend) => (
              <Link
                key={friend.username}
                className="profile-friend"
                href={publicUserPath(locale, friend.username)}
              >
                <UserAvatar name={friend.displayName} src={friend.avatar.avatarUrl} size="lg" />
                <span>{friend.displayName}</span>
              </Link>
            ))}
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}

export function PublicProfilePage({
  locale,
  messages,
  username,
}: {
  locale: Locale;
  messages: Messages;
  username: string;
}) {
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [friends, setFriends] = useState<UserSummary[] | null>(null);
  const [groups, setGroups] = useState<ProfileGroupItem[]>([]);
  const [events, setEvents] = useState<ProfileEventItem[]>([]);
  const [showcaseData, setShowcaseData] = useState<ShowcaseItemsResponse | null>(null);
  const [stories, setStories] = useState<Story[] | null>(null);
  const [storiesError, setStoriesError] = useState(false);
  const [archiveRetry, setArchiveRetry] = useState(0);
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const initialTab =
    requestedTab === 'showcase' ||
    requestedTab === 'about' ||
    requestedTab === 'friends' ||
    requestedTab === 'events' ||
    requestedTab === 'groups' ||
    requestedTab === 'stories' ||
    requestedTab === 'interests'
      ? requestedTab
      : 'posts';
  const [tab, setTab] = useState<
    'posts' | 'about' | 'friends' | 'events' | 'groups' | 'showcase' | 'stories' | 'interests'
  >(initialTab);
  useEffect(() => {
    if (
      [
        'posts',
        'about',
        'friends',
        'events',
        'groups',
        'showcase',
        'stories',
        'interests',
      ].includes(requestedTab ?? '')
    )
      setTab(requestedTab as typeof tab);
  }, [requestedTab]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try {
      const loaded = await fetchPublicProfile(username);
      setProfile(loaded);
      setNotFound(false);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    void fetchUserFriends(username)
      .then((result) => setFriends(result.friends))
      .catch(() => setFriends(null));
    void fetchProfileGroups(username)
      .then(setGroups)
      .catch(() => setGroups([]));
    void fetchProfileEvents(username)
      .then(setEvents)
      .catch(() => setEvents([]));
    void fetchPublicShowcase(username)
      .then((res) => setShowcaseData(res))
      .catch(() => setShowcaseData(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  useEffect(() => {
    let active = true;
    setStories(null);
    setStoriesError(false);
    void fetchStoryArchive(username)
      .then((result) => {
        if (active) setStories(result.stories);
      })
      .catch(() => {
        if (active) setStoriesError(true);
      });
    return () => {
      active = false;
    };
  }, [username, archiveRetry]);

  const rawItems = showcaseData?.items ?? [];
  const publicShowcaseItems = rawItems.filter(
    (item) => item.status === 'active' || item.status === 'reserved' || item.status === 'sold',
  );
  const isShowcaseOwner = Boolean(showcaseData?.isOwner);
  const hasShowcase =
    publicShowcaseItems.length > 0 || (isShowcaseOwner && showcaseData?.accessState !== 'expired');

  useEffect(() => {
    if (showcaseData !== null && !hasShowcase && tab === 'showcase') {
      setTab('posts');
    }
  }, [showcaseData, hasShowcase, tab]);

  async function act(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch {
      setError(messages.social.error);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <PageContainer>
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      </PageContainer>
    );
  }

  if (notFound || !profile) {
    return (
      <PageContainer>
        <EmptyBlock
          title={messages.shell.notFoundTitle}
          description={messages.social.profileNotFound}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={authPath(locale, 'friends')}
            >
              {messages.social.friendsTitle}
            </Link>
          }
        />
      </PageContainer>
    );
  }

  const blockedByThem = profile.viewer.blocksViewer;

  const tabItems = [
    {
      id: 'posts' as const,
      label: messages.social.tabPosts,
      active: tab === 'posts',
      onSelect: () => setTab('posts'),
    },
    {
      id: 'about' as const,
      label: messages.social.tabAbout,
      active: tab === 'about',
      onSelect: () => setTab('about'),
    },
    {
      id: 'friends' as const,
      label: messages.social.tabFriends,
      active: tab === 'friends',
      onSelect: () => setTab('friends'),
    },
    {
      id: 'events' as const,
      label: messages.social.tabEvents,
      active: tab === 'events',
      onSelect: () => setTab('events'),
    },
    {
      id: 'groups' as const,
      label: messages.social.tabGroups,
      active: tab === 'groups',
      onSelect: () => setTab('groups'),
    },
    {
      id: 'stories' as const,
      label: messages.social.tabStories,
      active: tab === 'stories',
      onSelect: () => setTab('stories'),
    },
    {
      id: 'interests' as const,
      label: messages.social.tabInterests,
      active: tab === 'interests',
      onSelect: () => setTab('interests'),
    },
    ...(hasShowcase
      ? [
          {
            id: 'showcase' as const,
            label:
              publicShowcaseItems.length > 0
                ? `${messages.showcase.tabShowcase} (${publicShowcaseItems.length})`
                : messages.showcase.tabShowcase,
            active: tab === 'showcase',
            onSelect: () => setTab('showcase'),
          },
        ]
      : []),
  ];

  return (
    <PageContainer>
      <ProfileHeader
        locale={locale}
        messages={messages}
        name={profile.displayName}
        username={profile.username}
        avatarUrl={profile.avatar.avatarUrl}
        coverUrl={profile.coverUrl ?? null}
        location={profile.location}
        memberSince={profile.memberSince}
        friendCount={profile.friendCount}
        socialContext={profile.socialContext}
        actions={
          <>
            <Link
              className="ss-button ss-button--sm"
              href={`/kullanici/${encodeURIComponent(profile.username)}/pasaport`}
            >
              Sosyal Pasaportu Gör
            </Link>
            <FriendshipActions
              locale={locale}
              profile={profile}
              busy={busy}
              messages={messages}
              act={act}
            />
          </>
        }
        badges={<ProfileBadgeRow locale={locale} messages={messages} badges={profile.badges} />}
        tabs={<ProfileTabs locale={locale} label={messages.profile.title} items={tabItems} />}
      />

      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {blockedByThem ? <Note>{messages.social.privateProfile}</Note> : null}
      {profile.viewer.blockedByViewer ? (
        <Note icon={<IconBan size={18} />}>{messages.social.blockedNote}</Note>
      ) : null}
      {profile.viewer.mutedByViewer ? (
        <Note icon={<IconEyeOff size={18} />}>{messages.social.mutedNote}</Note>
      ) : null}

      {tab === 'about' ? (
        <Panel>
          <PanelHead title={messages.social.aboutTitle} />
          <PanelBody>
            <p className="profile__bio">{profile.bio || messages.profile.bioEmpty}</p>
          </PanelBody>
        </Panel>
      ) : null}
      {tab === 'friends' ? (
        profile.friendCount === null ? (
          <Panel>
            <PanelBody>
              <p>{locale === 'tr' ? 'Arkadaş listesi gizli' : messages.social.friendsPrivate}</p>
            </PanelBody>
          </Panel>
        ) : (
          <UserFriendsList key={username} username={username} locale={locale} messages={messages} />
        )
      ) : null}
      {tab === 'events' ? (
        events.length === 0 ? (
          <EmptyBlock
            icon={<IconCalendar size={24} />}
            title={messages.social.tabEvents}
            description={messages.social.emptyProfileEvents}
          />
        ) : (
          <ProfileEventsPanel locale={locale} messages={messages} events={events} />
        )
      ) : null}
      {tab === 'groups' ? (
        groups.length === 0 ? (
          <EmptyBlock
            icon={<IconGroups size={24} />}
            title={messages.social.tabGroups}
            description={messages.social.emptyProfileGroups}
          />
        ) : (
          <ProfileGroupsPanel locale={locale} messages={messages} groups={groups} />
        )
      ) : null}
      {tab === 'showcase' && hasShowcase ? (
        <div className="profile-showcase-tab">
          {isShowcaseOwner ? (
            <div className="showcase-profile-header">
              <div className="showcase-profile-header__info">
                <span className="showcase-profile-header__title">
                  {messages.showcase.tabShowcase}
                </span>
                <span className="showcase-profile-header__desc">
                  {messages.showcase.publicProfileOwnerNote}
                </span>
              </div>
              <Link
                className="ss-button ss-button--primary ss-button--sm"
                href={myShowcasePath(locale)}
              >
                <IconSettings size={16} />
                {messages.showcase.manageShowcase}
              </Link>
            </div>
          ) : null}

          {publicShowcaseItems.length === 0 ? (
            <EmptyBlock
              icon={<IconShoppingBag size={28} />}
              title={messages.showcase.emptyTitle}
              description={messages.showcase.emptyProfileShowcase}
              actions={
                isShowcaseOwner ? (
                  <Link
                    className="ss-button ss-button--primary ss-button--sm"
                    href={myShowcasePath(locale)}
                  >
                    <IconShoppingBag size={16} />
                    {messages.showcase.manageShowcase}
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <ShowcaseGrid
              locale={locale}
              messages={messages}
              items={publicShowcaseItems}
              username={username}
            />
          )}
        </div>
      ) : null}
      {tab === 'stories' ? (
        <Panel>
          <PanelHead
            title={messages.social.tabStories}
            description={
              stories && stories.length > 0
                ? messages.feed.storyArchiveCount.replace('{count}', String(stories.length))
                : undefined
            }
          />
          <PanelBody>
            {storiesError ? (
              <div role="alert">
                <p>{messages.auth.errorGeneric}</p>
                <button
                  className="ss-button ss-button--secondary"
                  type="button"
                  onClick={() => setArchiveRetry((value) => value + 1)}
                >
                  {messages.shell.retry}
                </button>
              </div>
            ) : stories === null ? (
              <RowSkeleton count={2} />
            ) : stories.length === 0 ? (
              <EmptyBlock
                icon={<IconClock size={24} />}
                title={messages.social.tabStories}
                description={messages.social.emptyProfileStories}
              />
            ) : (
              <ul className="profile-story-grid">
                {stories.map((item) => (
                  <li key={item.publicId}>
                    <Link className="profile-story-card" href={storyPath(locale, item.publicId)}>
                      {item.media.mimeType.startsWith('video/') ? (
                        <video src={item.media.url} muted playsInline preload="metadata" />
                      ) : (
                        <img src={item.media.url} alt="" loading="lazy" />
                      )}
                      <span className="profile-story-card__time">
                        {formatRelative(item.createdAt, locale)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </PanelBody>
        </Panel>
      ) : null}
      {tab === 'interests' ? (
        <Panel>
          <PanelHead title={messages.social.interestsTitle} />
          <PanelBody>
            {profile.interests.length === 0 ? (
              <EmptyBlock
                icon={<IconHash size={24} />}
                title={messages.social.interestsTitle}
                description={messages.social.emptyProfileInterests}
              />
            ) : (
              <ul className="profile-interest-list">
                {profile.interests.map((interest) => (
                  <li key={interest.publicId} className="profile-interest-chip">
                    <IconHash size={14} />
                    {interest.name}
                  </li>
                ))}
              </ul>
            )}
          </PanelBody>
        </Panel>
      ) : null}
      {tab === 'posts' ? (
        <div className="profile-layout">
          <aside className="profile-aside">
            <Panel>
              <PanelHead title={messages.social.aboutTitle} />
              <PanelBody>
                <p className="profile__bio">{profile.bio || messages.profile.bioEmpty}</p>
              </PanelBody>
            </Panel>
            <ProfileFriendsPanel
              locale={locale}
              messages={messages}
              friends={friends}
              friendCount={profile.friendCount}
              username={username}
            />
            <ProfileShowcasePreview
              items={publicShowcaseItems}
              username={profile.username}
              locale={locale}
              messages={messages}
            />
          </aside>
          <div className="profile-timeline">
            {blockedByThem ? (
              <EmptyBlock
                title={messages.social.privateProfile}
                description={messages.social.postsEmpty}
              />
            ) : (
              <ProfilePosts
                username={profile.username}
                messages={messages}
                locale={locale}
                emptyTitle={messages.social.postsEmpty}
                emptyDescription={messages.feed.emptyDescriptionLocked}
              />
            )}
          </div>
        </div>
      ) : null}
    </PageContainer>
  );
}

/**
 * Shared profile hero for the viewer's own profile and public profiles.
 * No messaging affordance — the product has no private messaging.
 */
export function ProfileHeader({
  locale,
  messages,
  name,
  username,
  avatarUrl,
  coverUrl,
  coverSlot,
  location,
  memberSince,
  friendCount,
  socialContext,
  premium = false,
  actions,
  avatarSlot,
  tabs,
  badges,
}: {
  locale: Locale;
  messages: Messages;
  name: string;
  username: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  coverSlot?: ReactNode;
  location?: { provinceName: string; districtName: string } | null;
  memberSince?: string;
  friendCount?: number | null;
  socialContext?: PublicUserProfile['socialContext'];
  premium?: boolean;
  actions?: ReactNode;
  avatarSlot?: ReactNode;
  tabs?: ReactNode;
  badges?: ReactNode;
}) {
  return (
    <section className="profile" aria-label={name}>
      <div className="profile__cover">
        {coverUrl ? (
          // Profile media is served through the authenticated API.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={coverUrl} alt="" />
        ) : null}
        {coverSlot}
      </div>
      <div className="profile__main">
        <div className="profile__topline">
          <div className="profile__avatar">
            <UserAvatar name={name} src={avatarUrl} size="2xl" ring />
            {avatarSlot}
          </div>
          <div className="profile__ident">
            <h1 className="profile__name">
              <span className="profile__name-text">{name}</span>
              {premium ? <StatusTag tone="premium">{messages.premiumRail.badge}</StatusTag> : null}
            </h1>
            <p className="profile__handle">@{username}</p>
            {location ? (
              <p className="profile__fact profile__fact--location profile__location">
                <IconMapPin size={15} />
                {location.districtName} · {location.provinceName}
              </p>
            ) : null}
            {memberSince ? (
              <span className="profile__fact profile__fact--membership" suppressHydrationWarning>
                {messages.social.memberSince}: {formatDate(memberSince, locale)}
              </span>
            ) : null}
          </div>
          <div className="profile__facts">
            {badges}
            {socialContextLines(socialContext, messages.social).length > 0 ? (
              <span className="profile__fact profile__fact--context">
                <SocialContextText context={socialContext} messages={messages} />
              </span>
            ) : null}
          </div>
          <div className="profile__side">
            {typeof friendCount === 'number' ? (
              <div className="profile__stat">
                <strong>{formatCount(friendCount, locale)}</strong>
                <span>{messages.social.friendCount}</span>
              </div>
            ) : null}
            {actions ? <div className="profile__actions">{actions}</div> : null}
          </div>
        </div>
      </div>
      {tabs ? <div className="profile__tabs">{tabs}</div> : null}
    </section>
  );
}

function FriendshipActions({
  locale,
  profile,
  busy,
  messages,
  act,
}: {
  locale: Locale;
  profile: PublicUserProfile;
  busy: boolean;
  messages: Messages;
  act: (action: () => Promise<unknown>) => Promise<void>;
}) {
  if (profile.friendshipStatus === 'self') {
    return (
      <Link
        className="ss-button ss-button--secondary ss-button--sm"
        href={authPath(locale, 'profileEdit')}
      >
        {messages.profile.editLink}
      </Link>
    );
  }

  if (profile.viewer.blocksViewer) {
    return null;
  }

  const overflowItems = [
    {
      key: 'block',
      label: profile.viewer.blockedByViewer ? messages.social.unblock : messages.social.block,
      danger: !profile.viewer.blockedByViewer,
      onSelect: () =>
        void act(() =>
          profile.viewer.blockedByViewer
            ? unblockUser(profile.username)
            : blockUser(profile.username),
        ),
    },
    ...(!profile.viewer.blockedByViewer
      ? [
          {
            key: 'mute',
            label: profile.viewer.mutedByViewer ? messages.social.unmute : messages.social.mute,
            onSelect: () =>
              void act(() =>
                profile.viewer.mutedByViewer
                  ? unmuteUser(profile.username)
                  : muteUser(profile.username),
              ),
          },
        ]
      : []),
  ];

  return (
    <>
      {profile.friendshipStatus === 'none' && !profile.viewer.blockedByViewer ? (
        <button
          type="button"
          className="ss-button ss-button--primary ss-button--sm"
          disabled={busy}
          onClick={() => void act(() => sendFriendRequest(profile.username))}
        >
          <IconUserPlus size={16} />
          {messages.social.sendRequest}
        </button>
      ) : null}
      {profile.friendshipStatus === 'outgoing_request' ? (
        <button
          type="button"
          className="ss-button ss-button--secondary ss-button--sm"
          disabled={busy || !profile.outgoingRequestPublicId}
          onClick={() => {
            if (!profile.outgoingRequestPublicId) return;
            void act(() => cancelFriendRequest(profile.outgoingRequestPublicId!));
          }}
        >
          <IconClose size={16} />
          {busy ? messages.social.loading : messages.social.cancelRequest}
        </button>
      ) : null}
      {profile.friendshipStatus === 'incoming_request' ? (
        <Link
          className="ss-button ss-button--primary ss-button--sm"
          href={authPath(locale, 'friendRequests')}
        >
          <IconUserCheck size={16} />
          {messages.social.requestsTitle}
        </Link>
      ) : null}
      {profile.friendshipStatus === 'friends' ? (
        <>
          {!profile.viewer.blockedByViewer ? (
            <StartDmButton
              locale={locale}
              username={profile.username}
              label={messages.social.sendMessage}
            />
          ) : null}
          <button
            type="button"
            className="ss-button ss-button--secondary ss-button--sm"
            disabled={busy}
            onClick={() => void act(() => removeFriend(profile.username))}
          >
            <IconUserMinus size={16} />
            {messages.social.removeFriend}
          </button>
        </>
      ) : null}
      <ActionMenu label={messages.shell.more} items={overflowItems} />
    </>
  );
}

/* ------------------------------------------------------------------ friends */

export function FriendsPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const [friends, setFriends] = useState<UserSummary[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'list' | 'discover'>('list');

  async function load() {
    setError(null);
    try {
      const result = await fetchFriends();
      setFriends(result.friends);
      setCursor(result.nextCursor);
    } catch {
      setFriends([]);
      setError(messages.social.error);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadMore() {
    if (!cursor) return;
    try {
      const result = await fetchFriends(cursor);
      setFriends((current) => [...(current ?? []), ...result.friends]);
      setCursor(result.nextCursor);
    } catch {
      setError(messages.social.error);
    }
  }

  return (
    <PageContainer>
      <PageHeader title={messages.social.friendsTitle} lead={messages.social.friendsLead} />

      <TabNav
        items={friendTabs(locale, messages, 'friends')}
        label={messages.social.friendsTitle}
      />

      <nav className="ss-chips" aria-label={messages.social.friendsTitle}>
        <button
          type="button"
          className={`ss-chip${mode === 'list' ? ' is-active' : ''}`}
          aria-pressed={mode === 'list'}
          onClick={() => setMode('list')}
        >
          <IconUsers size={16} />
          {messages.social.friendsTitle}
        </button>
        <button
          type="button"
          className={`ss-chip${mode === 'discover' ? ' is-active' : ''}`}
          aria-pressed={mode === 'discover'}
          onClick={() => setMode('discover')}
        >
          <IconSearch size={16} />
          {messages.social.discoverTitle}
        </button>
      </nav>

      {mode === 'discover' ? (
        <DiscoverPeople locale={locale} messages={messages} />
      ) : (
        <>
          {error ? (
            <ErrorBlock
              title={messages.shell.errorTitle}
              description={error}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
            />
          ) : null}

          {friends === null ? (
            <Panel>
              <RowSkeleton />
            </Panel>
          ) : friends.length === 0 && !error ? (
            <EmptyBlock
              icon={<IconUsers size={24} />}
              title={messages.social.emptyFriends}
              description={messages.social.discoverLead}
              actions={
                <button
                  type="button"
                  className="ss-button ss-button--primary ss-button--sm"
                  onClick={() => setMode('discover')}
                >
                  <IconSearch size={16} />
                  {messages.social.discoverTitle}
                </button>
              }
            />
          ) : friends.length > 0 ? (
            <Panel>
              <ul className="ss-rows">
                {friends.map((friend) => (
                  <li key={friend.username}>
                    <UserRow
                      person={toPerson(friend)}
                      locale={locale}
                      meta={
                        <SocialContextText context={friend.socialContext} messages={messages} />
                      }
                      actions={
                        <StartDmButton
                          locale={locale}
                          username={friend.username}
                          label={messages.social.sendMessage}
                        />
                      }
                    />
                  </li>
                ))}
              </ul>
              {cursor ? (
                <div className="ss-panel__foot">
                  <button
                    type="button"
                    className="ss-button ss-button--ghost ss-button--sm"
                    onClick={() => void loadMore()}
                  >
                    {messages.feed.loadMore}
                  </button>
                </div>
              ) : null}
            </Panel>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}

function DiscoverPeople({ locale, messages }: { locale: Locale; messages: Messages }) {
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState<
    'search' | 'nearby' | 'same_district' | 'surrounding' | 'same_province' | 'event_coattendees'
  >('nearby');
  const [results, setResults] = useState<
    {
      username: string;
      displayName: string;
      avatarUrl: string | null;
      location?: { provinceName: string; districtName: string } | null;
      sharedEvent?: { slug: string; title: string } | null;
      compatibility?: Awaited<ReturnType<typeof discoverPeople>>[number]['compatibility'];
    }[]
  >([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  const filters = [
    { id: 'nearby' as const, label: messages.social.nearbyPeople },
    { id: 'same_district' as const, label: messages.social.sameDistrict },
    { id: 'surrounding' as const, label: messages.social.surroundingArea },
    { id: 'same_province' as const, label: messages.social.sameProvince },
    { id: 'event_coattendees' as const, label: messages.social.eventCoattendees },
  ];

  useEffect(() => {
    if (filter === 'search') return undefined;
    setSearching(true);
    setSearched(false);
    void discoverPeople(filter, 24)
      .then((people) =>
        setResults(
          people.map((person) => ({
            username: person.username,
            displayName: person.displayName,
            avatarUrl: person.avatar.avatarUrl,
            location: person.location,
            sharedEvent: person.sharedEvent ?? null,
            compatibility: person.compatibility,
          })),
        ),
      )
      .catch(() => setResults([]))
      .finally(() => {
        setSearching(false);
        setSearched(true);
      });
    return undefined;
  }, [filter]);

  useEffect(() => {
    const trimmed = term.trim();
    if (trimmed.length < 2) {
      return undefined;
    }
    setFilter('search');
    setSearching(true);
    const timer = setTimeout(() => {
      void searchPeople(trimmed, 12)
        .then((users) =>
          setResults(
            users.map((user) => ({
              username: user.username,
              displayName: user.displayName,
              avatarUrl: user.avatarUrl,
            })),
          ),
        )
        .catch(() => setResults([]))
        .finally(() => {
          setSearching(false);
          setSearched(true);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <>
      <div className="ss-filters">
        <div className="ss-filters__field ss-form">
          <label className="ss-label" htmlFor="people-search">
            {messages.social.discoverTitle}
            <span className="ss-label__hint">{messages.social.searchHint}</span>
          </label>
          <input
            id="people-search"
            type="search"
            value={term}
            placeholder={messages.social.searchPlaceholder}
            suppressHydrationWarning
            onChange={(event) => setTerm(event.target.value)}
          />
        </div>
      </div>

      <nav className="ss-chips" aria-label={messages.social.discoverTitle}>
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`ss-chip${filter === item.id ? ' is-active' : ''}`}
            aria-pressed={filter === item.id}
            onClick={() => {
              setTerm('');
              setFilter(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {searching ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : results.length > 0 ? (
        <div className="ss-cards friends-discover-grid">
          {results.map((person) => (
            <UserCard
              key={person.username}
              locale={locale}
              person={{
                username: person.username,
                displayName: person.displayName,
                avatarUrl: person.avatarUrl,
                location: person.location ?? null,
              }}
              meta={
                person.sharedEvent ? (
                  <>
                    <IconCalendar size={14} />
                    <span>
                      {messages.social.sharedEvent.replace('{title}', person.sharedEvent.title)}
                    </span>
                  </>
                ) : null
              }
              compatibility={
                person.compatibility ? (
                  <SocialCompatibilitySummary
                    compatibility={person.compatibility}
                    locale={locale}
                  />
                ) : null
              }
              actions={
                <Link
                  className="ss-button ss-button--primary ss-button--sm ss-btn-block"
                  href={publicUserPath(locale, person.username)}
                >
                  {messages.profile.title}
                </Link>
              }
            />
          ))}
        </div>
      ) : searched ? (
        <SearchEmptyBlock
          title={messages.social.searchEmpty}
          description={messages.social.emptyDiscover}
        />
      ) : (
        <EmptyBlock
          icon={<IconSearch size={24} />}
          title={messages.social.discoverTitle}
          description={messages.social.discoverLead}
        />
      )}
    </>
  );
}

/* ----------------------------------------------------------------- requests */

export function FriendRequestsPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const [incoming, setIncoming] = useState<FriendRequest[] | null>(null);
  const [outgoing, setOutgoing] = useState<FriendRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      const [inbox, outbox] = await Promise.all([
        fetchFriendRequests('incoming'),
        fetchFriendRequests('outgoing'),
      ]);
      setIncoming(inbox.requests);
      setOutgoing(outbox.requests);
    } catch {
      setIncoming([]);
      setOutgoing([]);
      setError(messages.social.error);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function action(publicId: string, callback: () => Promise<void>) {
    setBusy(publicId);
    try {
      await callback();
      await load();
    } catch {
      setError(messages.social.error);
    } finally {
      setBusy(null);
    }
  }

  return (
    <PageContainer>
      <PageHeader title={messages.social.requestsTitle} lead={messages.social.requestsLead} />

      <TabNav
        items={friendTabs(locale, messages, 'requests')}
        label={messages.social.requestsTitle}
      />

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <Panel>
        <PanelHead
          title={messages.social.incomingTitle}
          {...(incoming && incoming.length > 0 ? { description: `${incoming.length}` } : {})}
        />
        {incoming === null ? (
          <RowSkeleton count={2} />
        ) : incoming.length === 0 ? (
          <PanelBody>
            <p className="ss-head__lead" style={{ margin: 0 }}>
              {messages.social.emptyIncoming}
            </p>
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {incoming.map((request) => (
              <li key={request.publicId}>
                <UserRow
                  locale={locale}
                  person={toPerson(request.requester)}
                  meta={
                    <span suppressHydrationWarning>
                      {formatRelative(request.createdAt, locale)}
                    </span>
                  }
                  actions={
                    <>
                      <button
                        type="button"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={busy === request.publicId}
                        onClick={() =>
                          void action(request.publicId, () => acceptFriendRequest(request.publicId))
                        }
                      >
                        <IconCheck size={16} />
                        {messages.social.accept}
                      </button>
                      <button
                        type="button"
                        className="ss-ibtn"
                        aria-label={messages.social.reject}
                        title={messages.social.reject}
                        disabled={busy === request.publicId}
                        onClick={() =>
                          void action(request.publicId, () => rejectFriendRequest(request.publicId))
                        }
                      >
                        <IconClose size={18} />
                      </button>
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel>
        <PanelHead title={messages.social.outgoingTitle} />
        {outgoing === null ? (
          <RowSkeleton count={2} />
        ) : outgoing.length === 0 ? (
          <PanelBody>
            <p className="ss-head__lead" style={{ margin: 0 }}>
              {messages.social.emptyOutgoing}
            </p>
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {outgoing.map((request) => (
              <li key={request.publicId}>
                <UserRow
                  locale={locale}
                  person={toPerson(request.recipient)}
                  meta={
                    <span suppressHydrationWarning>
                      {formatRelative(request.createdAt, locale)}
                    </span>
                  }
                  actions={
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={busy === request.publicId}
                      onClick={() =>
                        void action(request.publicId, () => cancelFriendRequest(request.publicId))
                      }
                    >
                      {messages.social.cancelRequest}
                    </button>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PageContainer>
  );
}
