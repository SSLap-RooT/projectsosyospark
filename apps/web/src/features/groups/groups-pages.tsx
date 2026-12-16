'use client';
import { useContinuation } from '../use-continuation';

import { FilterSelect } from '../../components/filter-select';
import { GroupInterestFields, readGroupInterests } from './group-interest-fields';

import type {
  Group,
  GroupCategory,
  GroupManagedEvent,
  GroupMember,
  Post,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { GroupCard } from '../../components/entity-cards';
import { formatDateTime } from '../../components/format';
import {
  IconCalendar,
  IconChevronRight,
  IconClock,
  IconComment,
  IconGroups,
  IconPlus,
  IconSettings,
  IconUsers,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  ActionMenu,
  CardSkeleton,
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  PostSkeleton,
  RetryButton,
  TabNav,
  UserAvatar,
} from '../../components/ui';
import {
  authPath,
  eventPath,
  groupChatPath,
  groupManagePath,
  groupPath,
  publicUserPath,
} from '../auth/routes';
import { fetchClientSession } from '../auth/client-session';
import { PostCard } from '../feed/post-card';
import { PostComposer } from '../feed/post-composer';
import type { Locale, Messages } from '../locale';
import { BookmarkButton } from '../saved/bookmark-button';
import {
  createGroup,
  createGroupPost,
  fetchGroup,
  fetchGroupCategories,
  fetchGroupManagedEvents,
  fetchGroupMembers,
  fetchGroupPosts,
  fetchGroups,
  fetchMyGroups,
  joinGroup,
  leaveGroup,
  submitGroup,
} from './groups-api';

type GroupMessages = Messages['groups'];

function categoryLabel(t: GroupMessages, category: GroupCategory): string {
  return t.categoryLabels[category.slug] ?? category.nameKey ?? category.slug;
}

function scopeLabel(t: GroupMessages, group: Group): string {
  return group.scope === 'province' ? t.scopeProvince : t.scopeDistrict;
}

function groupTabs(locale: Locale, t: GroupMessages, active: 'all' | 'mine') {
  return [
    { href: authPath(locale, 'groups'), label: t.title, active: active === 'all' },
    { href: authPath(locale, 'myGroups'), label: t.mine, active: active === 'mine' },
  ];
}

function GroupGrid({
  groups,
  locale,
  messages,
}: {
  groups: Group[];
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.groups;
  return (
    <div className="ss-cards">
      {groups.map((group) => (
        <GroupCard
          key={group.publicId}
          group={group}
          locale={locale}
          messages={messages}
          labels={{
            category: categoryLabel(t, group.category),
            members: t.members,
            scope: scopeLabel(t, group),
            detail: t.detail,
          }}
          extra={
            <BookmarkButton
              entityType="group"
              publicId={group.publicId}
              messages={messages}
              compact
            />
          }
        />
      ))}
    </div>
  );
}

export function GroupsListPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = messages.groups;
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [categories, setCategories] = useState<GroupCategory[]>([]);
  const [category, setCategory] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchGroupCategories()
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const paging = useContinuation(locale);
  async function load(nextPage?: string) {
    const request = paging.start(nextPage);
    setError(null);
    if (!nextPage) setGroups(null);
    try {
      const result = await fetchGroups({
        ...(category ? { category } : {}),
        limit: 20,
        ...(nextPage ? { cursor: nextPage } : {}),
      });
      if (!request.active()) return;
      request.done(result.nextCursor);
      setGroups((old) =>
        nextPage
          ? [...new Map([...(old ?? []), ...result.groups].map((v) => [v.publicId, v])).values()]
          : result.groups,
      );
    } catch {
      if (!request.active()) return;
      request.fail();
      if (nextPage) return;
      setGroups([]);
      setError(t.error);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
        <div className="ss-head__actions">
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'createGroup')}
          >
            <IconPlus size={16} />
            {t.create}
          </Link>
        </div>
      </header>

      <TabNav items={groupTabs(locale, t, 'all')} label={t.title} />

      <FilterSelect
        label={t.category}
        value={category}
        onChange={setCategory}
        options={[
          { value: '', label: t.allCategories },
          ...categories.map((item) => ({ value: item.slug, label: categoryLabel(t, item) })),
        ]}
      />

      {error ? (
        <ErrorBlock
          title={messages.shell.errorTitle}
          description={error}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : groups === null ? (
        <CardSkeleton />
      ) : groups.length === 0 ? (
        <EmptyBlock
          icon={<IconGroups size={24} />}
          title={t.empty}
          description={t.lead}
          actions={
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={authPath(locale, 'createGroup')}
            >
              <IconPlus size={16} />
              {t.create}
            </Link>
          }
        />
      ) : (
        <GroupGrid groups={groups} locale={locale} messages={messages} />
      )}
      {paging.more(load)}
    </div>
  );
}

export function MyGroupsPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = messages.groups;
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paging = useContinuation(locale);
  async function load(nextPage?: string) {
    const request = paging.start(nextPage);
    setError(null);
    try {
      const result = await fetchMyGroups({ limit: 30, ...(nextPage ? { cursor: nextPage } : {}) });
      if (!request.active()) return;
      request.done(result.nextCursor);
      setGroups((old) =>
        nextPage
          ? [...new Map([...(old ?? []), ...result.groups].map((v) => [v.publicId, v])).values()]
          : result.groups,
      );
    } catch {
      if (!request.active()) return;
      request.fail();
      if (nextPage) return;
      setGroups([]);
      setError(t.loadError);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.mine}</h1>
        </div>
        <div className="ss-head__actions">
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'createGroup')}
          >
            <IconPlus size={16} />
            {t.create}
          </Link>
        </div>
      </header>

      <TabNav items={groupTabs(locale, t, 'mine')} label={t.title} />

      {error ? (
        <ErrorBlock
          title={t.loadError}
          actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
        />
      ) : groups === null ? (
        <CardSkeleton />
      ) : groups.length === 0 ? (
        <EmptyBlock icon={<IconGroups size={24} />} title={t.emptyMine} />
      ) : (
        <GroupGrid groups={groups} locale={locale} messages={messages} />
      )}
      {paging.more(load)}
    </div>
  );
}

export function CreateGroupPage({ locale, messages }: { locale: Locale; messages: Messages }) {
  const t = messages.groups;
  const [created, setCreated] = useState<Group | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      setCreated(
        await createGroup({
          name: String(form.get('name') ?? ''),
          description: String(form.get('description') ?? ''),
          ...readGroupInterests(form),
          scope: String(form.get('scope')) === 'province' ? 'province' : 'district',
        }),
      );
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={authPath(locale, 'groups')}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{t.createTitle}</h1>
          <p className="ss-head__lead">{t.pendingNote}</p>
        </div>
      </header>

      {created ? (
        <Panel padded>
          <InlineAlert tone="success">{t.createdDraft}</InlineAlert>
          <div className="ss-btn-row">
            {created.viewerCanSubmit ? (
              <button
                type="button"
                className="ss-button ss-button--primary ss-button--sm"
                disabled={busy}
                onClick={() => {
                  if (busy) return;
                  setBusy(true);
                  void submitGroup(created.slug)
                    .then((group) => setCreated(group))
                    .catch(() => setError(t.error))
                    .finally(() => setBusy(false));
                }}
              >
                {t.submit}
              </button>
            ) : null}
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={groupPath(locale, created.slug)}
            >
              {created.name}
            </Link>
            {created.viewerCanManage ? (
              <Link
                className="ss-button ss-button--secondary ss-button--sm"
                href={groupManagePath(locale, created.slug)}
              >
                <IconSettings size={16} />
                {t.manage}
              </Link>
            ) : null}
          </div>
        </Panel>
      ) : null}

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <Panel>
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void onSubmit(event)}>
            <label className="ss-label">
              {t.name}
              <input name="name" minLength={3} maxLength={120} required suppressHydrationWarning />
            </label>
            <label className="ss-label">
              {t.description}
              <textarea
                name="description"
                rows={4}
                minLength={10}
                maxLength={1000}
                required
                suppressHydrationWarning
              />
            </label>
            <GroupInterestFields locale={locale} />
            <div className="ss-form__grid">
              <label className="ss-label">
                {t.scope}
                <select name="scope" defaultValue="district" suppressHydrationWarning>
                  <option value="district">{t.scopeDistrict}</option>
                  <option value="province">{t.scopeProvince}</option>
                </select>
              </label>
            </div>
            <div className="ss-form__actions">
              <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                {busy ? t.saving : t.save}
              </button>
            </div>
          </form>
        </PanelBody>
      </Panel>
    </div>
  );
}

export function GroupDetailPage({
  locale,
  messages,
  slug,
}: {
  locale: Locale;
  messages: Messages;
  slug: string;
}) {
  const t = messages.groups;
  const [group, setGroup] = useState<Group | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [viewer, setViewer] = useState<{ displayName: string; avatarUrl: string | null } | null>(
    null,
  );
  const [mediaLimit, setMediaLimit] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'posts' | 'about' | 'members' | 'events'>('posts');
  const [members, setMembers] = useState<GroupMember[] | null>(null);
  const [events, setEvents] = useState<GroupManagedEvent[] | null>(null);

  async function load() {
    setError(null);
    try {
      const nextGroup = await fetchGroup(slug);
      setGroup(nextGroup);
      setNotFound(false);
      try {
        const feed = await fetchGroupPosts(slug);
        setPosts(feed.posts);
      } catch {
        setPosts([]);
      }
    } catch {
      if (!group) setNotFound(true);
      setError(t.error);
    }
  }

  useEffect(() => {
    void load();
    void fetchClientSession().then((session) => {
      if (!session.authenticated) return;
      setViewer({
        displayName: session.user.profile.displayName,
        avatarUrl: session.user.profile.avatarUrl,
      });
      setMediaLimit(session.user.premium.postMediaLimit);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function action(callback: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await callback();
      await load();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <div className="ss-page">
        <EmptyBlock
          title={messages.shell.notFoundTitle}
          description={messages.shell.notFoundBody}
          actions={
            <Link
              className="ss-button ss-button--secondary ss-button--sm"
              href={authPath(locale, 'groups')}
            >
              {t.title}
            </Link>
          }
        />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="ss-page">
        <Panel>
          <PanelBody>
            <PostSkeleton />
          </PanelBody>
        </Panel>
      </div>
    );
  }

  const isMember = group.viewerMembership?.status === 'active';
  const isBanned = group.viewerMembership?.status === 'banned';

  return (
    <div className="ss-page">
      <section className="detail">
        <div className="detail__hero">
          <div className="detail__cover">
            {group.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={group.coverUrl} alt="" />
            ) : null}
          </div>
          <div className="detail__main">
            <div className="detail__topline">
              <div className="detail__avatar detail__avatar--group">
                <UserAvatar name={group.name} src={group.avatarUrl} size="2xl" />
              </div>
              <div className="detail__ident">
                <h1 className="detail__title">{group.name}</h1>
                <div className="detail__facts">
                  <span>
                    {categoryLabel(t, group.category)}
                    <span className="ss-dot-sep" />
                    {scopeLabel(t, group)}
                  </span>
                  <span>
                    <strong>{group.memberCount}</strong> {t.members}
                  </span>
                  <span>
                    <strong>{group.postCount}</strong> {t.posts}
                  </span>
                  {group.friendsInGroupCount > 0 ? (
                    <span>
                      {messages.social.friendsInGroup.replace(
                        '{n}',
                        String(group.friendsInGroupCount),
                      )}
                    </span>
                  ) : null}
                </div>
                <div className="detail__tags">
                  <StatusBadge status={group.status} messages={messages} />
                </div>
              </div>
              <div className="detail__actions">
                {group.status === 'active' && !isMember && !isBanned ? (
                  <button
                    type="button"
                    className="ss-button ss-button--primary ss-button--sm"
                    disabled={busy}
                    onClick={() => void action(() => joinGroup(slug))}
                  >
                    <IconUsers size={16} />
                    {t.join}
                  </button>
                ) : null}
                {isMember &&
                (group.status === 'active' ||
                  group.status === 'draft' ||
                  group.status === 'pending_approval' ||
                  group.status === 'changes_requested') ? (
                  <Link
                    className="ss-button ss-button--primary ss-button--sm group-chat-cta"
                    href={groupChatPath(locale, slug)}
                  >
                    <IconComment size={17} />
                    {t.openChat}
                  </Link>
                ) : null}
                {group.viewerCanSubmit ? (
                  <button
                    type="button"
                    className="ss-button ss-button--secondary ss-button--sm"
                    disabled={busy}
                    onClick={() => void action(() => submitGroup(slug))}
                  >
                    {t.submit}
                  </button>
                ) : null}
                {group.viewerCanManage ? (
                  <Link
                    className="ss-button ss-button--secondary ss-button--sm"
                    href={groupManagePath(locale, slug)}
                  >
                    <IconSettings size={16} />
                    {t.manage}
                  </Link>
                ) : null}
                {isMember ? (
                  <ActionMenu
                    label={messages.shell.more}
                    items={[
                      {
                        key: 'leave',
                        label: t.leave,
                        danger: true,
                        onSelect: () => void action(() => leaveGroup(slug)),
                      },
                    ]}
                  />
                ) : null}
              </div>
            </div>
          </div>

          <nav className="ss-tabnav detail__tabs" aria-label={group.name}>
            {(
              [
                ['posts', t.tabPosts],
                ['about', t.tabAbout],
                ['members', t.tabMembers],
                ['events', t.tabEvents],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`ss-tabnav__item${tab === id ? ' is-active' : ''}`}
                onClick={() => {
                  setTab(id);
                  if (id === 'members' && members === null) {
                    void fetchGroupMembers(slug)
                      .then(setMembers)
                      .catch(() => setMembers([]));
                  }
                  if (id === 'events' && events === null) {
                    void fetchGroupManagedEvents(slug)
                      .then(setEvents)
                      .catch(() => setEvents([]));
                  }
                }}
              >
                {label}
              </button>
            ))}
            {isMember ? (
              <Link className="ss-tabnav__item" href={groupChatPath(locale, slug)}>
                {t.tabChat}
              </Link>
            ) : null}
          </nav>
        </div>

        {group.spokespersons.length > 0 ? (
          <Panel>
            <PanelHead title={t.spokespersons} />
            <ul className="ss-rows">
              {group.spokespersons.map((person) => (
                <li key={person.username} className="ss-row">
                  <UserAvatar
                    name={person.displayName}
                    href={publicUserPath(locale, person.username)}
                    size="sm"
                  />
                  <div>
                    <Link href={publicUserPath(locale, person.username)}>
                      <strong>{person.displayName}</strong>
                    </Link>
                    <p className="ss-head__lead" style={{ margin: 0 }}>
                      @{person.username} · {t.spokespersonRole}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}

        {isBanned ? <Note>{t.bannedNote}</Note> : null}
        {group.status === 'draft' ? <Note>{t.draftNote}</Note> : null}
        {group.status === 'pending_approval' ? <Note>{t.pendingNote}</Note> : null}
        {group.status === 'rejected' ? <Note>{t.rejectedNote}</Note> : null}
        {group.status === 'changes_requested' ? <Note>{t.changesNote}</Note> : null}
        {error ? <InlineAlert>{error}</InlineAlert> : null}
      </section>

      {group.status === 'active' &&
      group.viewerCanManage &&
      Date.now() - Date.parse(group.createdAt) < 7 * 86400000 ? (
        <Panel padded>
          <h2>İlk hafta</h2>
          <p>
            Üyelerini karşıla ve kuralları paylaş. İlk anketle uygun günü seç. Ardından grubun adına
            bir buluşma planla.
          </p>
          <a href={authPath(locale, 'createEvent')}>Buluşma planla</a>
        </Panel>
      ) : null}
      {tab === 'about' ? (
        <Panel padded>
          <p className="detail__text">{group.description}</p>
          <button type="button" className="ss-button" onClick={() => setTab('events')}>
            Grubun etkinliklerine bak
          </button>
        </Panel>
      ) : null}

      {tab === 'members' ? (
        members === null ? (
          <PostSkeleton />
        ) : (
          <ul className="ss-rows">
            {members.map((member) => (
              <li key={member.username} className="ss-row">
                <UserAvatar
                  name={member.displayName}
                  src={member.avatarUrl}
                  href={publicUserPath(locale, member.username)}
                  size="md"
                />
                <div>
                  <Link
                    className="group-member__name-link"
                    href={publicUserPath(locale, member.username)}
                  >
                    <strong>{member.displayName}</strong>
                  </Link>
                  <p className="ss-head__lead" style={{ margin: 0 }}>
                    @{member.username} · {t.roleLabels[member.role] ?? member.role}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {tab === 'events' ? (
        events === null ? (
          <PostSkeleton />
        ) : events.length === 0 ? (
          <EmptyBlock title={t.emptyEvents} />
        ) : (
          <ul className="profile-entity-grid" aria-label={t.tabEvents}>
            {events.map((event) => (
              <li key={event.publicId}>
                <Link
                  className="profile-entity-card profile-entity-card--event"
                  href={eventPath(locale, event.slug)}
                >
                  <span className="profile-entity-card__visual" aria-hidden="true">
                    <IconCalendar size={22} />
                  </span>
                  <span className="profile-entity-card__body">
                    <span className="profile-entity-card__title">{event.title}</span>
                    <span className="profile-entity-card__meta">
                      <IconClock size={15} />
                      <time dateTime={event.startsAt}>
                        {formatDateTime(event.startsAt, locale)}
                      </time>
                    </span>
                    <span className="profile-entity-card__status">
                      <StatusBadge status={event.status} messages={messages} />
                    </span>
                  </span>
                  <IconChevronRight className="profile-entity-card__chevron" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {tab === 'posts' ? (
        <div className="profile-layout">
          <aside className="profile-aside">
            <Panel>
              <PanelHead title={t.about} />
              <PanelBody>
                <p className="ss-head__lead" style={{ margin: 0 }}>
                  {group.description}
                </p>
              </PanelBody>
            </Panel>
          </aside>

          <div className="profile-timeline">
            {isMember && group.status === 'active' && viewer ? (
              <PostComposer
                locale={locale}
                messages={messages}
                viewer={viewer}
                mediaLimit={mediaLimit}
                showAudience={false}
                allowPoll={false}
                placeholder={t.postPlaceholder}
                submitLabel={t.post}
                onSubmit={async (input) => {
                  const post = await createGroupPost(slug, {
                    scope: group.scope === 'province' ? 'province' : 'district',
                    body: input.body,
                    mediaTokens: input.mediaTokens,
                  });
                  setPosts((current) => [post, ...(current ?? [])]);
                }}
              />
            ) : !isMember && group.status === 'active' ? (
              <Note icon={<IconUsers size={18} />}>{t.joinNote}</Note>
            ) : null}

            {posts === null ? (
              <PostSkeleton />
            ) : posts.length === 0 ? (
              <EmptyBlock title={t.emptyPosts} description={t.postPlaceholder} />
            ) : (
              <div className="feed__list">
                {posts.map((post) => (
                  <PostCard
                    key={post.publicId}
                    post={post}
                    messages={messages}
                    locale={locale}
                    allowRepost={false}
                    onDeleted={(publicId) =>
                      setPosts((current) =>
                        (current ?? []).filter((item) => item.publicId !== publicId),
                      )
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export { GroupManagePage } from './group-manage-page';
