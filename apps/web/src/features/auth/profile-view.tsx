'use client';
import { useBenefits } from '../premium/benefits-context';

import type {
  SessionUser,
  Story,
  UserBadge,
  UserSummary,
  ShowcaseItemsResponse,
  PublicUserProfile,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ChangeEvent } from 'react';
import { formatRelative } from '../../components/format';
import {
  IconCalendar,
  IconClock,
  IconEdit,
  IconGroups,
  IconHash,
  IconImage,
  IconShoppingBag,
  IconSettings,
} from '../../components/icons';
import {
  EmptyBlock,
  InlineAlert,
  PageContainer,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
} from '../../components/ui';
import { ProfilePosts } from '../feed/profile-posts';
import { fetchStoryArchive } from '../feed/feed-api';
import type { Locale, Messages } from '../locale';
import {
  ProfileEventsPanel,
  ProfileFriendsPanel,
  ProfileGroupsPanel,
  ProfileHeader,
} from '../social/social-pages';
import { ProfileBadgeRow } from '../social/profile-badges';
import { ProfileTabs } from '../social/profile-tabs';
import {
  fetchPublicProfile,
  fetchUserFriends,
  fetchProfileEvents,
  fetchProfileGroups,
} from '../social/social-api';
import { fetchPublicShowcase } from '../showcase/showcase-api';
import { ProfileShowcasePreview } from '../showcase/profile-showcase-preview';
import { ShowcaseGrid } from '../showcase/showcase-grid';
import { uploadAvatar, uploadCover } from './api';
import { authPath, myShowcasePath, storyPath } from './routes';

export interface ProfileViewProps {
  locale: Locale;
  messages: Messages;
  user: SessionUser;
}

export function ProfileView({ locale, messages, user }: ProfileViewProps) {
  const router = useRouter();
  const m = messages.profile;
  const [profile, setProfile] = useState(user.profile);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  // Own profile is never privacy-restricted, so an empty list is the right default.
  const [friends, setFriends] = useState<UserSummary[]>([]);
  const [selectedTab, setTab] = useState<
    'posts' | 'about' | 'friends' | 'events' | 'groups' | 'showcase' | 'stories' | 'interests'
  >('posts');
  const [stories, setStories] = useState<Story[] | null>(null);
  const [storiesError, setStoriesError] = useState(false);
  const [archiveRetry, setArchiveRetry] = useState(0);
  const [ownInterests, setOwnInterests] = useState<PublicUserProfile['interests'] | null>(null);
  const [groups, setGroups] = useState<{ slug: string; name: string; memberCount: number }[]>([]);
  const [events, setEvents] = useState<
    {
      slug: string;
      title: string;
      startsAt: string;
      attendanceLevel?: 'none' | 'self_present' | 'verified';
    }[]
  >([]);
  const [badges, setBadges] = useState<UserBadge[]>([]);
  const [showcaseData, setShowcaseData] = useState<ShowcaseItemsResponse | null>(null);
  const coverLabel =
    locale === 'en'
      ? 'Change cover photo'
      : locale === 'de'
        ? 'Titelbild ändern'
        : 'Kapak fotoğrafını değiştir';
  async function onCoverFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading) return;
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const updated = await uploadCover(file);
      setProfile(updated.profile);
      setUploadSuccess(messages.profile.uploadSuccess);
      router.refresh();
    } catch {
      setUploadError(messages.feed.mediaError);
    } finally {
      setUploading(false);
    }
  }
  const avatarSrc = previewUrl ?? profile.avatarUrl;

  useEffect(() => {
    setProfile(user.profile);
  }, [user.profile]);

  useEffect(() => {
    let active = true;
    void fetchUserFriends(user.profile.username)
      .then((result) => {
        if (active) setFriends(result.friends);
      })
      .catch(() => undefined);
    void fetchProfileGroups(user.profile.username)
      .then((items) => {
        if (active) setGroups(items);
      })
      .catch(() => undefined);
    void fetchProfileEvents(user.profile.username)
      .then((items) => {
        if (active) setEvents(items);
      })
      .catch(() => undefined);
    void fetchPublicProfile(user.profile.username)
      .then((loaded) => {
        if (active) {
          setBadges(loaded.badges);
          setOwnInterests(loaded.interests ?? []);
        }
      })
      .catch(() => undefined);
    void fetchPublicShowcase(user.profile.username)
      .then((data) => {
        if (active) setShowcaseData(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user.profile.username]);

  useEffect(() => {
    let active = true;
    setStories(null);
    setStoriesError(false);
    void fetchStoryArchive(user.profile.username)
      .then((result) => {
        if (active) setStories(result.stories);
      })
      .catch(() => {
        if (active) setStoriesError(true);
      });
    return () => {
      active = false;
    };
  }, [user.profile.username, archiveRetry]);

  const premium = useBenefits(user.premium);
  const rawItems = premium.premiumShowcaseEnabled === false ? [] : (showcaseData?.items ?? []);
  const publicShowcaseItems = rawItems.filter(
    (item) => item.status === 'active' || item.status === 'reserved' || item.status === 'sold',
  );
  const hasShowcase =
    premium.premiumShowcaseEnabled !== false &&
    (publicShowcaseItems.length > 0 ||
      (showcaseData?.isOwner && showcaseData?.accessState !== 'expired') ||
      (premium.isPremium && premium.showcaseEnabled));
  const tab = selectedTab === 'showcase' && !hasShowcase ? 'posts' : selectedTab;

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  async function onAvatarFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading) return;
    setUploadError(null);
    setUploadSuccess(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
    setUploading(true);
    try {
      const updated = await uploadAvatar(file);
      setProfile(updated.profile);
      setPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      setUploadSuccess(messages.profile.uploadSuccess);
      router.refresh();
    } catch {
      setUploadError(messages.feed.mediaError);
      setPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
    } finally {
      setUploading(false);
    }
  }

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
        avatarUrl={avatarSrc}
        coverUrl={profile.coverUrl ?? null}
        coverSlot={
          <label className="profile__cover-edit ss-button ss-button--sm" title={coverLabel}>
            <IconImage size={18} />
            <span className="profile__cover-edit-text">
              {uploading ? messages.feed.uploading : coverLabel}
            </span>
            <input
              className="ss-sr-only"
              type="file"
              aria-label={coverLabel}
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              disabled={uploading}
              onChange={(event) => void onCoverFile(event)}
            />
          </label>
        }
        {...(user.location ? { location: user.location } : {})}
        memberSince={profile.memberSince}
        friendCount={friends.length}
        premium={premium.isPremium && premium.premiumBadgeEnabled !== false}
        avatarSlot={
          <label className="profile__avatar-edit" title={m.editLink}>
            <span className="profile__avatar-edit-badge">
              <IconImage size={16} />
            </span>
            <span className="ss-sr-only">{uploading ? messages.feed.uploading : m.editLink}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              disabled={uploading}
              onChange={(event) => void onAvatarFile(event)}
            />
          </label>
        }
        badges={<ProfileBadgeRow locale={locale} messages={messages} badges={badges} />}
        tabs={<ProfileTabs locale={locale} label={m.title} items={tabItems} />}
        actions={
          <div className="profile__self-actions">
            <Link className="ss-button ss-button--sm" href="/pasaport">
              {locale === 'tr'
                ? 'Sosyal Pasaport'
                : locale === 'en'
                  ? 'Social Passport'
                  : 'Sozialpass'}
            </Link>
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={authPath(locale, 'profileEdit')}
            >
              <IconEdit size={16} />
              {m.editLink}
            </Link>
          </div>
        }
      />

      {uploadError ? <InlineAlert tone="danger">{uploadError}</InlineAlert> : null}
      {uploadSuccess ? <InlineAlert tone="success">{uploadSuccess}</InlineAlert> : null}

      {tab === 'about' ? (
        <Panel>
          <PanelHead title={messages.social.aboutTitle} />
          <PanelBody>
            <p className="profile__bio">{profile.bio || m.bioEmpty}</p>
          </PanelBody>
        </Panel>
      ) : null}
      {tab === 'friends' ? (
        <ProfileFriendsPanel locale={locale} messages={messages} friends={friends} />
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

          {publicShowcaseItems.length === 0 ? (
            <EmptyBlock
              icon={<IconShoppingBag size={28} />}
              title={messages.showcase.emptyTitle}
              description={messages.showcase.emptyProfileShowcase}
              actions={
                <Link
                  className="ss-button ss-button--primary ss-button--sm"
                  href={myShowcasePath(locale)}
                >
                  <IconShoppingBag size={16} />
                  {messages.showcase.manageShowcase}
                </Link>
              }
            />
          ) : (
            <ShowcaseGrid
              locale={locale}
              messages={messages}
              items={publicShowcaseItems}
              username={user.profile.username}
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
            {ownInterests === null ? (
              <RowSkeleton count={1} />
            ) : ownInterests.length === 0 ? (
              <EmptyBlock
                icon={<IconHash size={24} />}
                title={messages.social.interestsTitle}
                description={messages.social.emptyProfileInterests}
              />
            ) : (
              <ul className="profile-interest-list">
                {ownInterests.map((interest) => (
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
                <p className="profile__bio">{profile.bio || m.bioEmpty}</p>
              </PanelBody>
            </Panel>
            {friends.length > 0 ? (
              <ProfileFriendsPanel
                locale={locale}
                messages={messages}
                friends={friends.slice(0, 6)}
              />
            ) : null}
            <ProfileShowcasePreview
              items={publicShowcaseItems}
              username={profile.username}
              locale={locale}
              messages={messages}
            />
          </aside>
          <div className="profile-timeline">
            <ProfilePosts
              username={profile.username}
              messages={messages}
              locale={locale}
              emptyTitle={messages.social.postsEmpty}
              emptyDescription={messages.feed.emptyDescriptionLocked}
            />
          </div>
        </div>
      ) : null}
    </PageContainer>
  );
}
