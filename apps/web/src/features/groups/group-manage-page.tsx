'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import type {
  Group,
  GroupBan,
  GroupCategory,
  GroupChannel,
  GroupManagedComment,
  GroupManagedEvent,
  GroupMember,
  GroupMemberFilter,
  Post,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { formatDate, formatDateTime } from '../../components/format';
import { StatusBadge } from '../../components/status-badge';
import {
  ActionMenu,
  EmptyBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  StatusTag,
  UserAvatar,
} from '../../components/ui';
import { authPath, eventPath, groupChatPath, groupPath, publicUserPath } from '../auth/routes';
import { GroupHostingManagementPanel } from '../event-hosting/event-hosting-pages';
import type { Locale, Messages } from '../locale';
import { createGroupChannel, fetchGroupChannels, setGroupChannelStatus } from './group-chat-api';
import {
  banGroupMember,
  changeGroupMemberRole,
  clearGroupImage,
  fetchGroup,
  fetchGroupCategories,
  fetchGroupManagedComments,
  fetchGroupManagedEvents,
  fetchGroupMembers,
  fetchGroupModeration,
  fetchGroupPosts,
  hideGroupComment,
  hideGroupPost,
  removeGroupMember,
  submitGroup,
  unbanGroupMember,
  updateGroup,
  uploadGroupImage,
} from './groups-api';

type Section =
  | 'general'
  | 'appearance'
  | 'members'
  | 'roles'
  | 'contents'
  | 'comments'
  | 'moderation'
  | 'channels'
  | 'events'
  | 'settings';

export function GroupManagePage({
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
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [section, setSection] = useState<Section>('general');

  async function load() {
    try {
      setGroup(await fetchGroup(slug));
      setError(null);
    } catch {
      setError(t.error);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const nav = useMemo(() => {
    if (!group) return [];
    const items: {
      id: Section;
      label: string;
      show: boolean;
      group: 'profile' | 'people' | 'safety' | 'community';
    }[] = [
      { id: 'general', label: t.manageGeneral, show: group.viewerCanEdit, group: 'profile' },
      { id: 'appearance', label: t.manageAppearance, show: group.viewerCanEdit, group: 'profile' },
      { id: 'settings', label: t.manageSettings, show: group.viewerCanEdit, group: 'profile' },
      {
        id: 'members',
        label: t.manageMembers,
        show: group.viewerCanManageMembers,
        group: 'people',
      },
      { id: 'roles', label: t.manageRoles, show: group.viewerCanManageMembers, group: 'people' },
      {
        id: 'contents',
        label: t.manageContents,
        show: group.viewerCanModeratePosts,
        group: 'safety',
      },
      {
        id: 'comments',
        label: t.manageComments,
        show: group.viewerCanModeratePosts,
        group: 'safety',
      },
      {
        id: 'moderation',
        label: t.manageModeration,
        show: group.viewerCanModeratePosts,
        group: 'safety',
      },
      {
        id: 'channels',
        label: t.manageChannels,
        show: Boolean(group.viewerCanManage),
        group: 'community',
      },
      {
        id: 'events',
        label: t.manageEvents,
        show: Boolean(group.viewerCanManage),
        group: 'community',
      },
    ];
    return items.filter((item) => item.show);
  }, [group, t]);

  useEffect(() => {
    if (nav.length > 0 && !nav.some((item) => item.id === section)) {
      setSection(nav[0]!.id);
    }
  }, [nav, section]);

  if (group && !group.viewerCanManage) {
    return (
      <div className="ss-page">
        <EmptyBlock
          title={messages.shell.forbiddenTitle}
          description={messages.shell.forbiddenBody}
        />
      </div>
    );
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={groupPath(locale, slug)}>
            {group?.name ?? t.title}
          </Link>
          <span className="ss-head__eyebrow">{t.manage}</span>
          <h1 className="ss-head__title">{group?.name ?? t.manage}</h1>
        </div>
        {group ? <StatusBadge status={group.status} messages={messages} /> : null}
      </header>

      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {group?.rejectionReason && ['changes_requested', 'rejected'].includes(group.status) ? (
        <InlineAlert>
          <strong>
            {locale === 'tr'
              ? 'Yönetim değerlendirmesi'
              : locale === 'de'
                ? 'Prüfung durch die Verwaltung'
                : 'Management review'}
          </strong>
          <p>{group.rejectionReason}</p>
        </InlineAlert>
      ) : null}
      {saved ? <InlineAlert tone="success">{messages.profile.saveSuccess}</InlineAlert> : null}

      {group ? (
        <div className="gm">
          <nav className="gm__nav" aria-label={t.manage}>
            <label className="ss-sr-only" htmlFor="gm-section">
              {t.manage}
            </label>
            <select
              id="gm-section"
              className="gm__select"
              value={section}
              onChange={(event) => setSection(event.target.value as Section)}
            >
              {nav.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <div className="gm__groups">
              {(['profile', 'people', 'safety', 'community'] as const).map((groupId) => {
                const items = nav.filter((item) => item.group === groupId);
                if (items.length === 0) return null;
                return (
                  <div key={groupId} className="gm__group">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`gm__link${section === item.id ? ' is-active' : ''}`}
                        onClick={() => setSection(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </nav>
          <div className="gm__main">
            {section === 'general' || section === 'settings' ? (
              <GeneralPanel
                group={group}
                t={t}
                onError={setError}
                onSaved={async () => {
                  setSaved(true);
                  await load();
                }}
              />
            ) : null}
            {section === 'appearance' ? (
              <AppearancePanel
                locale={locale}
                group={group}
                t={t}
                onError={setError}
                onUpdated={setGroup}
              />
            ) : null}
            {section === 'members' ? (
              <MembersPanel
                group={group}
                locale={locale}
                t={t}
                messages={messages}
                onError={setError}
                onChanged={load}
              />
            ) : null}
            {section === 'roles' ? (
              <MembersPanel
                group={group}
                locale={locale}
                t={t}
                messages={messages}
                filter="admins"
                rolesOnly
                onError={setError}
                onChanged={load}
              />
            ) : null}
            {section === 'contents' ? (
              <ContentsPanel slug={slug} t={t} messages={messages} onError={setError} />
            ) : null}
            {section === 'comments' ? (
              <CommentsPanel slug={slug} locale={locale} t={t} onError={setError} />
            ) : null}
            {section === 'moderation' ? (
              <ModerationPanel
                slug={slug}
                locale={locale}
                t={t}
                onError={setError}
                onChanged={load}
              />
            ) : null}
            {section === 'channels' ? (
              <ChannelsPanel group={group} locale={locale} t={t} onError={setError} />
            ) : null}
            {section === 'events' ? (
              <EventsPanel group={group} locale={locale} t={t} messages={messages} />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function GeneralPanel({
  group,
  t,
  onError,
  onSaved,
}: {
  group: Group;
  t: Messages['groups'];
  onError: (value: string | null) => void;
  onSaved: () => Promise<void>;
}) {
  const [categories, setCategories] = useState<GroupCategory[] | null>(null);

  useEffect(() => {
    void fetchGroupCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await updateGroup(group.slug, {
        name: String(form.get('name') ?? ''),
        description: String(form.get('description') ?? ''),
        categorySlug: String(form.get('categorySlug') ?? group.category.slug),
      });
      await onSaved();
    } catch {
      onError(t.error);
    }
  }

  const categoryOptions = [...(categories ?? [])];
  if (group.category && !categoryOptions.some((item) => item.slug === group.category.slug)) {
    categoryOptions.unshift(group.category);
  }

  return (
    <Panel>
      <PanelHead title={t.manageGeneral} />
      <PanelBody>
        <form className="ss-form" onSubmit={(event) => void save(event)}>
          <label className="ss-label">
            {t.name}
            <input name="name" defaultValue={group.name} minLength={3} maxLength={120} required />
          </label>
          <label className="ss-label">
            {t.description}
            <textarea
              name="description"
              rows={4}
              defaultValue={group.description}
              minLength={10}
              maxLength={1000}
              required
            />
          </label>
          <label className="ss-label">
            {t.category}
            {categories === null ? (
              <p className="ss-head__lead">{t.categoriesLoading}</p>
            ) : (
              <select name="categorySlug" defaultValue={group.category.slug} required>
                {categoryOptions.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {t.categoryLabels[item.slug] ?? item.nameKey}
                  </option>
                ))}
              </select>
            )}
          </label>
          <div className="ss-form__actions">
            <button type="submit" className="ss-button ss-button--primary">
              {t.save}
            </button>
            {group.viewerCanSubmit ? (
              <button
                type="button"
                className="ss-button ss-button--secondary"
                onClick={() => {
                  void submitGroup(group.slug)
                    .then(onSaved)
                    .catch(() => onError(t.error));
                }}
              >
                {t.submit}
              </button>
            ) : null}
          </div>
        </form>
      </PanelBody>
    </Panel>
  );
}

function AppearancePanel({
  locale,
  group,
  t,
  onError,
  onUpdated,
}: {
  locale: Locale;
  group: Group;
  t: Messages['groups'];
  onError: (value: string | null) => void;
  onUpdated: (group: Group) => void;
}) {
  async function onFile(kind: 'avatar' | 'cover', file: File | undefined) {
    if (!file) return;
    try {
      onUpdated(await uploadGroupImage(group.slug, kind, file));
    } catch {
      onError(t.error);
    }
  }

  return (
    <div className="gm-stack">
      <ImageSlot
        locale={locale}
        kind="avatar"
        title={t.avatarLabel}
        preview={<UserAvatar name={group.name} src={group.avatarUrl} size="xl" />}
        t={t}
        onPick={(file) => void onFile('avatar', file)}
        {...(group.avatarUrl
          ? {
              onClear: () =>
                void clearGroupImage(group.slug, 'avatar')
                  .then(onUpdated)
                  .catch(() => onError(t.error)),
            }
          : {})}
      />
      <ImageSlot
        locale={locale}
        kind="cover"
        title={t.coverLabel}
        preview={
          group.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="gm-cover" src={group.coverUrl} alt="" />
          ) : (
            <div className="gm-cover gm-cover--empty" />
          )
        }
        t={t}
        onPick={(file) => void onFile('cover', file)}
        {...(group.coverUrl
          ? {
              onClear: () =>
                void clearGroupImage(group.slug, 'cover')
                  .then(onUpdated)
                  .catch(() => onError(t.error)),
            }
          : {})}
      />
    </div>
  );
}

function ImageSlot({
  locale,
  kind,
  title,
  preview,
  t,
  onPick,
  onClear,
}: {
  locale: Locale;
  kind: 'avatar' | 'cover';
  title: string;
  preview: React.ReactNode;
  t: Messages['groups'];
  onPick: (file: File | undefined) => void;
  onClear?: () => void;
}) {
  return (
    <Panel>
      <PanelHead title={title} />
      <PanelBody>
        <UploadGuidance kind={kind} locale={locale} />
        <div className="gm-media">
          {preview}
          <div className="ss-btn-row">
            <label className="ss-button ss-button--secondary ss-button--sm">
              {onClear ? t.changeImage : t.uploadImage}
              <input
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                hidden
                onChange={(event) => {
                  onPick(event.target.files?.[0]);
                  event.currentTarget.value = '';
                }}
              />
            </label>
            {onClear ? (
              <button
                type="button"
                className="ss-button ss-button--ghost ss-button--sm"
                onClick={onClear}
              >
                {t.removeImage}
              </button>
            ) : null}
          </div>
        </div>
      </PanelBody>
    </Panel>
  );
}

function MembersPanel({
  group,
  locale,
  t,
  messages,
  filter = 'all',
  rolesOnly = false,
  onError,
  onChanged,
}: {
  group: Group;
  locale: Locale;
  t: Messages['groups'];
  messages: Messages;
  filter?: GroupMemberFilter;
  rolesOnly?: boolean;
  onError: (value: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const [members, setMembers] = useState<GroupMember[] | null>(null);
  const [activeFilter, setActiveFilter] = useState<GroupMemberFilter>(filter);
  const [query, setQuery] = useState('');

  async function loadMembers(next = activeFilter, q = query) {
    try {
      const params: { filter: GroupMemberFilter; q?: string } = { filter: next };
      if (q) params.q = q;
      setMembers(await fetchGroupMembers(group.slug, params));
    } catch {
      onError(t.error);
    }
  }

  useEffect(() => {
    void loadMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.slug, activeFilter]);

  const filters: GroupMemberFilter[] = rolesOnly
    ? ['admins', 'moderators']
    : ['all', 'admins', 'moderators', 'members', 'banned'];

  return (
    <Panel>
      <PanelHead
        title={rolesOnly ? t.manageRoles : t.membersTitle}
        description={`${group.memberCount}`}
      />
      <PanelBody>
        <div className="ss-chips" role="tablist">
          {filters.map((item) => (
            <button
              key={item}
              type="button"
              className={`ss-chip${activeFilter === item ? ' is-active' : ''}`}
              onClick={() => setActiveFilter(item)}
            >
              {item === 'all'
                ? t.filterAll
                : item === 'admins'
                  ? t.filterAdmins
                  : item === 'moderators'
                    ? t.filterModerators
                    : item === 'banned'
                      ? t.filterBanned
                      : t.filterMembers}
            </button>
          ))}
        </div>
        <label className="ss-label">
          {t.searchMembers}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void loadMembers(activeFilter, query);
            }}
          />
        </label>
      </PanelBody>
      {members === null ? (
        <PanelBody>
          <p className="ss-head__lead">{messages.shell.loading}</p>
        </PanelBody>
      ) : members.length === 0 ? (
        <EmptyBlock title={activeFilter === 'banned' ? t.emptyBans : t.emptyMine} />
      ) : (
        <ul className="ss-rows">
          {members.map((member) => (
            <li key={member.username}>
              <div className="user-row">
                <UserAvatar
                  name={member.displayName}
                  src={member.avatarUrl}
                  href={publicUserPath(locale, member.username)}
                  size="md"
                />
                <div className="user-row__body">
                  <span className="user-row__name">{member.displayName}</span>
                  <span className="user-row__handle">@{member.username}</span>
                  <span className="user-row__meta">
                    {t.roleLabels[member.role] ?? member.role} · {t.memberSince}:{' '}
                    {formatDate(member.joinedAt, locale)}
                    {member.status === 'banned' ? ` · ${t.banned}` : ''}
                  </span>
                </div>
                {group.viewerCanManageMembers && member.role !== 'owner' ? (
                  <ActionMenu
                    label={messages.shell.more}
                    items={[
                      ...(member.role === 'member'
                        ? [
                            {
                              key: 'mod',
                              label: t.makeModerator,
                              onSelect: () =>
                                void changeGroupMemberRole(group.slug, member.username, {
                                  role: 'moderator',
                                }).then(onChanged),
                            },
                            {
                              key: 'admin',
                              label: t.makeAdmin,
                              onSelect: () =>
                                void changeGroupMemberRole(group.slug, member.username, {
                                  role: 'admin',
                                }).then(onChanged),
                            },
                          ]
                        : []),
                      ...(member.role === 'moderator' || member.role === 'admin'
                        ? [
                            {
                              key: 'member',
                              label: t.makeMember,
                              onSelect: () =>
                                void changeGroupMemberRole(group.slug, member.username, {
                                  role: 'member',
                                }).then(onChanged),
                            },
                          ]
                        : []),
                      ...(member.status === 'active'
                        ? [
                            {
                              key: 'ban',
                              label: t.ban,
                              onSelect: () =>
                                void banGroupMember(group.slug, member.username, {}).then(
                                  onChanged,
                                ),
                            },
                            {
                              key: 'remove',
                              label: t.remove,
                              onSelect: () =>
                                void removeGroupMember(group.slug, member.username).then(onChanged),
                            },
                          ]
                        : []),
                      ...(member.status === 'banned'
                        ? [
                            {
                              key: 'unban',
                              label: t.unban,
                              onSelect: () =>
                                void unbanGroupMember(group.slug, member.username).then(onChanged),
                            },
                          ]
                        : []),
                    ]}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ContentsPanel({
  slug,
  t,
  messages,
  onError,
}: {
  slug: string;
  t: Messages['groups'];
  messages: Messages;
  onError: (value: string | null) => void;
}) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  useEffect(() => {
    void fetchGroupPosts(slug)
      .then((result) => setPosts(result.posts))
      .catch(() => onError(t.error));
  }, [onError, slug, t.error]);

  return (
    <Panel>
      <PanelHead title={t.manageContents} />
      {posts === null ? (
        <PanelBody>
          <p className="ss-head__lead">{messages.shell.loading}</p>
        </PanelBody>
      ) : posts.length === 0 ? (
        <EmptyBlock title={t.emptyPosts} />
      ) : (
        <ul className="ss-rows">
          {posts.map((post) => (
            <li key={post.publicId} className="ss-row">
              <div className="ss-row__main">
                <strong>{post.author.displayName}</strong>
                <p className="ss-head__lead">{post.body}</p>
              </div>
              <button
                type="button"
                className="ss-button ss-button--ghost ss-button--sm"
                onClick={() =>
                  void hideGroupPost(slug, post.publicId)
                    .then(() =>
                      setPosts((current) =>
                        (current ?? []).filter((item) => item.publicId !== post.publicId),
                      ),
                    )
                    .catch(() => onError(t.error))
                }
              >
                {t.hideContent}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function CommentsPanel({
  slug,
  locale,
  t,
  onError,
}: {
  slug: string;
  locale: Locale;
  t: Messages['groups'];
  onError: (value: string | null) => void;
}) {
  const [comments, setComments] = useState<GroupManagedComment[] | null>(null);
  useEffect(() => {
    void fetchGroupManagedComments(slug)
      .then(setComments)
      .catch(() => onError(t.error));
  }, [onError, slug, t.error]);

  return (
    <Panel>
      <PanelHead title={t.manageComments} />
      {comments === null ? null : comments.length === 0 ? (
        <EmptyBlock title={t.emptyComments} />
      ) : (
        <ul className="ss-rows">
          {comments.map((comment) => (
            <li key={comment.publicId} className="ss-row">
              <div className="ss-row__main">
                <strong>{comment.authorDisplayName}</strong>
                <p className="ss-head__lead">{comment.body}</p>
                <span className="user-row__meta">{formatDateTime(comment.createdAt, locale)}</span>
              </div>
              <div className="ss-btn-row">
                <Link
                  className="ss-button ss-button--ghost ss-button--sm"
                  href={`${groupPath(locale, slug)}#${comment.postPublicId}`}
                >
                  {t.tabPosts}
                </Link>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  onClick={() =>
                    void hideGroupComment(slug, comment.publicId)
                      .then(() =>
                        setComments((current) =>
                          (current ?? []).filter((item) => item.publicId !== comment.publicId),
                        ),
                      )
                      .catch(() => onError(t.error))
                  }
                >
                  {t.hideContent}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ModerationPanel({
  slug,
  locale,
  t,
  onError,
  onChanged,
}: {
  slug: string;
  locale: Locale;
  t: Messages['groups'];
  onError: (value: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchGroupModeration>> | null>(null);
  useEffect(() => {
    void fetchGroupModeration(slug)
      .then(setData)
      .catch(() => onError(t.error));
  }, [onError, slug, t.error]);

  if (!data) return null;
  return (
    <div className="gm-stack">
      <Panel>
        <PanelHead title={t.reported} />
        {data.reports.length === 0 ? (
          <EmptyBlock title={t.emptyModeration} />
        ) : (
          <ul className="ss-rows">
            {data.reports.map((report) => (
              <li key={report.publicId} className="ss-row">
                <div className="ss-row__main">
                  <strong>
                    {report.targetType} · {report.reasonCode}
                  </strong>
                  <span className="user-row__meta">{formatDateTime(report.createdAt, locale)}</span>
                </div>
                <StatusTag plain>{report.status}</StatusTag>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel>
        <PanelHead title={t.filterBanned} />
        <BanList bans={data.bans} locale={locale} t={t} slug={slug} onChanged={onChanged} />
      </Panel>
      <Panel>
        <PanelHead title={t.recentActions} />
        {data.actions.length === 0 ? (
          <EmptyBlock title={t.emptyModeration} />
        ) : (
          <ul className="ss-rows">
            {data.actions.map((action, index) => (
              <li key={`${action.createdAt}-${index}`} className="ss-row">
                <div className="ss-row__main">
                  <strong>
                    {action.actorUsername} · {groupActionLabel(action.action, locale)}
                  </strong>
                  <span className="user-row__meta">
                    {action.targetRef} {action.reason ? `· ${action.reason}` : ''} ·{' '}
                    {formatDateTime(action.createdAt, locale)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function BanList({
  bans,
  locale,
  t,
  slug,
  onChanged,
}: {
  bans: GroupBan[];
  locale: Locale;
  t: Messages['groups'];
  slug: string;
  onChanged: () => Promise<void>;
}) {
  if (bans.length === 0) return <EmptyBlock title={t.emptyBans} />;
  return (
    <ul className="ss-rows">
      {bans.map((ban) => (
        <li key={ban.username} className="ss-row">
          <UserAvatar name={ban.displayName} src={ban.avatarUrl} size="sm" />
          <div className="ss-row__main">
            <strong>{ban.displayName}</strong>
            <span className="user-row__meta">
              {t.bannedBy}: {ban.bannedByUsername} · {formatDate(ban.bannedAt, locale)}
              {ban.reason ? ` · ${ban.reason}` : ''}
            </span>
          </div>
          <button
            type="button"
            className="ss-button ss-button--ghost ss-button--sm"
            onClick={() => void unbanGroupMember(slug, ban.username).then(onChanged)}
          >
            {t.unban}
          </button>
        </li>
      ))}
    </ul>
  );
}

function ChannelsPanel({
  group,
  locale,
  t,
  onError,
}: {
  group: Group;
  locale: Locale;
  t: Messages['groups'];
  onError: (value: string | null) => void;
}) {
  const [channels, setChannels] = useState<GroupChannel[] | null>(null);
  const [canCreate, setCanCreate] = useState(false);

  async function load() {
    try {
      const room = await fetchGroupChannels(group.slug);
      setChannels(room.channels);
      setCanCreate(room.viewerCanCreateChannel);
    } catch {
      onError(t.error);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.slug]);

  return (
    <Panel>
      <PanelHead
        title={t.manageChannels}
        actions={
          <Link
            className="ss-button ss-button--secondary ss-button--sm"
            href={groupChatPath(locale, group.slug)}
          >
            {t.openChat}
          </Link>
        }
      />
      {canCreate ? (
        <PanelBody>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void createGroupChannel(group.slug, String(form.get('slug') ?? ''))
                .then(() => load())
                .catch(() => onError(t.error));
              event.currentTarget.reset();
            }}
          >
            <label className="ss-label">
              slug
              <input name="slug" minLength={2} maxLength={32} required />
            </label>
            <button type="submit" className="ss-button ss-button--primary ss-button--sm">
              {t.save}
            </button>
          </form>
        </PanelBody>
      ) : null}
      {channels ? (
        <ul className="ss-rows">
          {channels.map((channel) => (
            <li key={channel.slug} className="ss-row">
              <div className="ss-row__main">
                <strong>#{channel.slug}</strong>
                <span className="user-row__meta">{channel.topic ?? channel.status}</span>
              </div>
              {group.viewerCanEdit && !channel.isDefault ? (
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  onClick={() =>
                    void setGroupChannelStatus(
                      group.slug,
                      channel.slug,
                      channel.status === 'archived' ? 'active' : 'archived',
                    ).then(() => load())
                  }
                >
                  {channel.status === 'archived' ? t.restoreChannel : t.archiveChannel}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

function EventsPanel({
  group,
  locale,
  t,
  messages,
}: {
  group: Group;
  locale: Locale;
  t: Messages['groups'];
  messages: Messages;
}) {
  const [events, setEvents] = useState<GroupManagedEvent[] | null>(null);
  useEffect(() => {
    void fetchGroupManagedEvents(group.slug)
      .then(setEvents)
      .catch(() => setEvents([]));
  }, [group.slug]);

  return (
    <>
      <Panel>
        <PanelHead
          title={t.manageEvents}
          actions={
            group.viewerCanEdit ? (
              <Link
                className="ss-button ss-button--primary ss-button--sm"
                href={`${authPath(locale, 'createEvent')}?group=${encodeURIComponent(group.slug)}`}
              >
                {t.createEvent}
              </Link>
            ) : null
          }
        />
        {events === null ? (
          <PanelBody>
            <p className="ss-head__lead">{messages.shell.loading}</p>
          </PanelBody>
        ) : events.length === 0 ? (
          <EmptyBlock title={t.emptyEvents} />
        ) : (
          <ul className="ss-rows">
            {events.map((event) => (
              <li key={event.publicId} className="ss-row">
                <div className="ss-row__main">
                  <Link href={eventPath(locale, event.slug)}>
                    <strong>{event.title}</strong>
                  </Link>
                  <span className="user-row__meta">{formatDateTime(event.startsAt, locale)}</span>
                </div>
                <StatusBadge status={event.status} messages={messages} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel>
        <GroupHostingManagementPanel locale={locale} groupSlug={group.slug} />
      </Panel>
    </>
  );
}

function groupActionLabel(action: string, locale: Locale): string {
  const labels: Record<string, [string, string, string]> = {
    update_group: [
      'Grup bilgileri güncellendi',
      'Group details updated',
      'Gruppendaten aktualisiert',
    ],
    change_role: ['Üye rolü değiştirildi', 'Member role changed', 'Mitgliedsrolle geändert'],
    remove_member: ['Üye çıkarıldı', 'Member removed', 'Mitglied entfernt'],
    hide_post: ['Paylaşım kaldırıldı', 'Post removed', 'Beitrag entfernt'],
    hide_comment: ['Yorum kaldırıldı', 'Comment removed', 'Kommentar entfernt'],
    ban_member: ['Üye yasaklandı', 'Member banned', 'Mitglied gesperrt'],
    unban_member: ['Üye yasağı kaldırıldı', 'Member unbanned', 'Mitglied entsperrt'],
    update_appearance: [
      'Grup görünümü güncellendi',
      'Group appearance updated',
      'Gruppendarstellung aktualisiert',
    ],
    clear_appearance: [
      'Grup görünümü sıfırlandı',
      'Group appearance reset',
      'Gruppendarstellung zurückgesetzt',
    ],
  };
  return (labels[action] ?? [
    'Grup yönetim işlemi',
    'Group management action',
    'Gruppenverwaltungsaktion',
  ])[locale === 'tr' ? 0 : locale === 'en' ? 1 : 2]!;
}
