'use client';
import { AndroidVersionPanel } from './android-version-panel';
import { NeighborhoodQueue } from '../neighborhoods/preferences';
import { WeeklyEditor } from '../neighborhoods/weekly';
import { AdminBroadcasts } from '../support/admin-support';

import { AdminBadgesPage } from './admin-badges-page';
import { readableValue } from './admin-audit-presentation';
import { AdminAuditPage } from './admin-audit-page';
import { AdminWorkload } from './admin-workload';
import { useIsSuperAdmin } from './admin-role';
import { ProfileChangeQueue } from './profile-change-queue';
import { ClosureQueuePanel } from './account-controls';
import { AdminUserManagement } from './admin-user-management';
import { AdminResourceManagement } from './admin-resource-management';
import { AdminChatRulesPage } from './admin-chat-rules-page';
import { AdminCommunityApplicationsPage } from '../governance/governance-pages';
import { AdminSurveyPage } from '../survey/survey-pages';
import { NewsAdminPage } from '../news/news-admin-page';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { formatDateTime, formatMoney } from '../../components/format';
import { IconCheck, IconClose, IconSearch, IconUsers } from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  InlineAlert,
  Metric,
  MetricRow,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
  TabStrip,
  UserAvatar,
} from '../../components/ui';
import { authPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { AdminPageHeader } from './admin-page-header';
import { adminPageGuidance } from './admin-page-guidance';
import { copy, metricLabel, metricRoutes } from './admin-copy';
import { adminErrorDescriber } from './admin-error';
import { DecisionBar, LoadMoreButton, QueueShell, useQueue } from './admin-queue';
import { EventQueue, GroupQueue, LocationChangeQueue, OrganizationQueue } from './admin-approvals';
import { ReportsView, SanctionsView } from './admin-moderation';
import { adminLabels } from './admin-nav';
import { eventCategoryDisplay } from '../events/events-pages';
import {
  AdminApiError,
  decideAppeal,
  fetchAdminDashboard,
  fetchAdminPremiumPlans,
  fetchAdminUsers,
  fetchAppeals,
  type fetchAudit,
  fetchSuspiciousUploads,
  fetchPremiumSettings,
  fetchAdminGroupCategories,
  createAdminGroupCategory,
  updateAdminGroupCategory,
  fetchAdminEventCategories,
  createAdminEventCategory,
  updateAdminEventCategory,
  updateAdminPremiumPlan,
  updatePremiumSettings,
} from './admin-api';

export type View =
  | 'dashboard'
  | 'users'
  | 'locationChanges'
  | 'reports'
  | 'sanctions'
  | 'appeals'
  | 'audit'
  | 'activity'
  | 'suspicious'
  | 'organizations'
  | 'businesses'
  | 'institutions'
  | 'communityGroup'
  | 'communityProvince'
  | 'communityDistrict'
  | 'groups'
  | 'groupCategories'
  | 'events'
  | 'eventCategories'
  | 'premium'
  | 'badges'
  | 'survey'
  | 'news'
  | 'systemMessages'
  | 'chatRules';

type Dashboard = Awaited<ReturnType<typeof fetchAdminDashboard>>;
type AdminUser = Awaited<ReturnType<typeof fetchAdminUsers>>['users'][number];
type Appeal = Awaited<ReturnType<typeof fetchAppeals>>['appeals'][number];
type AuditEvent =
  Awaited<ReturnType<typeof fetchAudit>>['events'][number] | Dashboard['recentAudit'][number];
type PremiumPlan = Awaited<ReturnType<typeof fetchAdminPremiumPlans>>[number];
type SuspiciousUpload = Awaited<ReturnType<typeof fetchSuspiciousUploads>>['events'][number];
type PremiumSettings = Awaited<ReturnType<typeof fetchPremiumSettings>>;

export function AdminPage({ locale, view }: { locale: Locale; view: View }) {
  const labels = adminLabels(locale);
  const lead = adminPageGuidance[locale][view];

  return (
    <div className="ss-page">
      <AdminPageHeader locale={locale} title={labels.nav[view]} lead={lead} />

      {view === 'dashboard' ? <DashboardView locale={locale} /> : null}
      {view === 'users' ? <UsersView locale={locale} /> : null}
      {view === 'locationChanges' ? (
        <>
          <LocationChangeQueue locale={locale} />
          <NeighborhoodQueue locale={locale} />
          <WeeklyEditor locale={locale} />
        </>
      ) : null}
      {view === 'reports' ? <ReportsView locale={locale} /> : null}
      {view === 'sanctions' ? <SanctionsView locale={locale} /> : null}
      {view === 'appeals' ? <AppealsView locale={locale} /> : null}
      {view === 'audit' ? <AuditView locale={locale} /> : null}
      {view === 'activity' ? <AdminAuditPage locale={locale} regionalOnly /> : null}
      {view === 'suspicious' ? <SuspiciousUploadsView locale={locale} /> : null}
      {view === 'organizations' ? <OrganizationQueue locale={locale} /> : null}
      {view === 'businesses' ? <OrganizationQueue locale={locale} type="business" /> : null}
      {view === 'institutions' ? <OrganizationQueue locale={locale} type="institution" /> : null}
      {view === 'communityGroup' ? (
        <AdminCommunityApplicationsPage locale={locale} role="group_representative" />
      ) : null}
      {view === 'communityProvince' ? (
        <AdminCommunityApplicationsPage locale={locale} role="province_representative" />
      ) : null}
      {view === 'communityDistrict' ? (
        <AdminCommunityApplicationsPage locale={locale} role="district_representative" />
      ) : null}
      {view === 'groups' ? <ResourceTabs kind="groups" locale={locale} /> : null}
      {view === 'groupCategories' ? <GroupCategoriesView locale={locale} /> : null}
      {view === 'events' ? <ResourceTabs kind="events" locale={locale} /> : null}
      {view === 'eventCategories' ? <EventCategoriesView locale={locale} /> : null}
      {view === 'premium' ? <PremiumAdminView locale={locale} /> : null}
      {view === 'badges' ? <AdminBadgesPage locale={locale} /> : null}
      {view === 'survey' ? <AdminSurveyPage locale={locale} /> : null}
      {view === 'news' ? <NewsAdminPage locale={locale} /> : null}
      {view === 'systemMessages' ? <AdminBroadcasts locale={locale} /> : null}
      {view === 'chatRules' ? <AdminChatRulesPage locale={locale} /> : null}
    </div>
  );
}

/**
 * Grup ve etkinlik sayfaları iki listeyi üst üste yığıyordu: onay bekleyenler
 * ve tüm kayıtlar. Aynı kayıtların iki farklı listesi kafa karıştırdığı için
 * bölümler sekmeye çevrildi; her sekme tek bir liste gösterir.
 */
function ResourceTabs({ kind, locale }: { kind: 'groups' | 'events'; locale: Locale }) {
  const t = copy[locale];
  const [tab, setTab] = useState<'pending' | 'all'>('pending');
  useEffect(() => {
    if (
      kind === 'groups' &&
      new URLSearchParams(window.location.search).get('reviewRequired') === 'true'
    )
      setTab('all');
  }, [kind]);
  return (
    <>
      <TabStrip
        label={adminLabels(locale).nav[kind]}
        items={[
          {
            id: 'pending',
            label: t.pendingSection,
            active: tab === 'pending',
            onSelect: () => setTab('pending'),
          },
          {
            id: 'all',
            label: t.recordsSection,
            active: tab === 'all',
            onSelect: () => setTab('all'),
          },
        ]}
      />
      {tab === 'pending' ? (
        kind === 'groups' ? (
          <GroupQueue locale={locale} />
        ) : (
          <EventQueue locale={locale} />
        )
      ) : (
        <AdminResourceManagement key={kind} kind={kind} locale={locale} />
      )}
    </>
  );
}

function DashboardView({ locale }: { locale: Locale }) {
  const superAdmin = useIsSuperAdmin();
  const t = copy[locale];
  const messages = getMessages(locale);
  const [data, setData] = useState<Dashboard | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await fetchAdminDashboard());
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
      else setError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (forbidden) {
    return (
      <ForbiddenBlock
        title={messages.shell.forbiddenTitle}
        description={messages.shell.forbiddenBody}
      />
    );
  }

  if (error) {
    return (
      <ErrorBlock
        title={messages.shell.errorTitle}
        description={error}
        actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
      />
    );
  }

  if (!data) {
    return (
      <Panel>
        <RowSkeleton count={4} />
      </Panel>
    );
  }

  return (
    <>
      <AdminWorkload data={data} locale={locale} />
      {superAdmin ? <AndroidVersionPanel locale={locale} /> : null}
      <MetricRow>
        {Object.entries(data.summary)
          .filter(([key]) => superAdmin || key !== 'pendingEft')
          .map(([key, value]) => {
            const route = metricRoutes[key];
            const metric = <Metric label={metricLabel(t, key)} value={String(value)} />;
            return route ? (
              <Link key={key} className="ss-metric-link" href={authPath(locale, route)}>
                {metric}
              </Link>
            ) : (
              <div key={key}>{metric}</div>
            );
          })}
      </MetricRow>

      <Panel>
        <PanelHead title={t.recent} />
        {data.recentAudit.length === 0 ? (
          <PanelBody>
            <EmptyBlock title={t.emptyAudit} />
          </PanelBody>
        ) : (
          <AuditList events={data.recentAudit} locale={locale} />
        )}
      </Panel>
    </>
  );
}

type UserStatusFilter = '' | 'active' | 'suspended' | 'disabled';

function UsersView({ locale }: { locale: Locale }) {
  const isSuper = useIsSuperAdmin();
  const t = copy[locale];
  const messages = getMessages(locale);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [status, setStatus] = useState<UserStatusFilter>('');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const load = useCallback(async (q: string, nextStatus: UserStatusFilter, cursor?: string) => {
    if (cursor) setLoadingMore(true);
    else setLoading(true);
    try {
      const response = await fetchAdminUsers({
        ...(q ? { q } : {}),
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(cursor ? { cursor } : {}),
        limit: 20,
      });
      setUsers((current) => (cursor ? [...current, ...response.users] : response.users));
      setNextCursor(response.nextCursor);
    } catch (err) {
      if (!cursor) setUsers([]);
      if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void load('', '');
  }, [load]);

  function applyFilters(nextStatus: UserStatusFilter = status) {
    const q = query.trim();
    setAppliedQuery(q);
    setNextCursor(null);
    void load(q, nextStatus);
  }

  function clearFilters() {
    setQuery('');
    setAppliedQuery('');
    setStatus('');
    setNextCursor(null);
    void load('', '');
  }

  if (forbidden) {
    return (
      <ForbiddenBlock
        title={messages.shell.forbiddenTitle}
        description={messages.shell.forbiddenBody}
      />
    );
  }

  return (
    <>
      <ProfileChangeQueue
        locale={locale}
        onChanged={() => {
          setSelectedUserId(null);
          void load(appliedQuery, status);
        }}
      />
      {isSuper ? (
        <ClosureQueuePanel
          onChanged={() => {
            setSelectedUserId(null);
            void load(appliedQuery, status);
          }}
        />
      ) : null}
      <Panel padded>
        <form
          className="adm-filterbar"
          onSubmit={(event) => {
            event.preventDefault();
            applyFilters();
          }}
        >
          <label className="ss-label ss-label--inline">
            <span className="ss-sr-only">{t.search}</span>
            <input
              className="ss-control"
              value={query}
              placeholder={t.searchPlaceholder}
              suppressHydrationWarning
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="ss-label ss-label--inline">
            <span className="ss-sr-only">{t.statusFilter}</span>
            <select
              className="ss-control"
              value={status}
              suppressHydrationWarning
              onChange={(event) => {
                const next = event.target.value as UserStatusFilter;
                setStatus(next);
                const q = query.trim();
                setAppliedQuery(q);
                setNextCursor(null);
                void load(q, next);
              }}
            >
              <option value="">{t.allStatuses}</option>
              <option value="active">{t.statusActive}</option>
              <option value="suspended">{t.statusSuspended}</option>
              <option value="disabled">{t.statusDisabled}</option>
            </select>
          </label>
          <button type="submit" className="ss-button ss-button--secondary ss-button--sm">
            <IconSearch size={16} />
            {t.search}
          </button>
          {appliedQuery || status ? (
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              onClick={clearFilters}
            >
              {t.clearSearch}
            </button>
          ) : null}
        </form>
      </Panel>

      <Panel>
        <PanelHead
          title={t.usersSection}
          description={
            loading ? undefined : `${users.length} ${t.usersListed}${nextCursor ? '…' : ''}`
          }
        />
        {loading ? (
          <RowSkeleton count={5} />
        ) : users.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline icon={<IconUsers size={24} />} title={t.emptyUsers} />
          </PanelBody>
        ) : (
          <>
            <ul className="ss-rows">
              {users.map((user) => (
                <li key={user.publicId}>
                  <button
                    type="button"
                    className="user-row adm-user-row-button"
                    onClick={() => setSelectedUserId(user.publicId)}
                    aria-expanded={selectedUserId === user.publicId}
                  >
                    <UserAvatar name={`${user.firstName} ${user.lastName ?? ''}`} size="md" />
                    <div className="user-row__text">
                      <span className="user-row__name">
                        {user.firstName} {user.lastName}
                      </span>
                      <span className="user-row__handle">@{user.username}</span>
                      <span className="user-row__meta">
                        {user.reportSummary.open} {t.open} / {user.reportSummary.total}{' '}
                        {t.reportSummary}
                      </span>
                    </div>
                    <div className="user-row__actions">
                      {user.premium.isPremium ? (
                        <StatusTag tone="premium">{t.premium}</StatusTag>
                      ) : null}
                      {user.activeSanctions.map((sanction) => (
                        <StatusTag key={sanction.publicId} tone="danger" outline>
                          {messages.states[sanction.sanctionType] ?? t.unknownType}
                        </StatusTag>
                      ))}
                      <StatusBadge status={user.accountStatus} messages={messages} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {nextCursor ? (
              <PanelBody>
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={loadingMore}
                  onClick={() => void load(appliedQuery, status, nextCursor)}
                >
                  {loadingMore ? t.loading : t.loadMore}
                </button>
              </PanelBody>
            ) : null}
          </>
        )}
      </Panel>
      {selectedUserId ? (
        <AdminUserManagement
          key={selectedUserId}
          locale={locale}
          userId={selectedUserId}
          onClose={() => setSelectedUserId(null)}
        />
      ) : null}
    </>
  );
}

function GroupCategoriesView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const categoryLabels = getMessages(locale).groups.categoryLabels;
  const [items, setItems] = useState<
    { slug: string; nameKey: string; active: boolean; position: number }[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function refresh() {
    setError(null);
    try {
      setItems(await fetchAdminGroupCategories());
      setForbidden(false);
    } catch (caught) {
      if (caught instanceof AdminApiError && caught.status === 403) setForbidden(true);
      else setError(t.error);
      setItems([]);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Tek bir kategoriyi günceller; hata sessizce yutulmaz ve satır kilitlenir. */
  async function apply(
    slug: string,
    patch: { nameKey?: string; active?: boolean; position?: number },
  ) {
    if (busySlug) return;
    setBusySlug(slug);
    setError(null);
    try {
      setItems(await updateAdminGroupCategory(slug, patch));
    } catch {
      setError(t.error);
    } finally {
      setBusySlug(null);
    }
  }

  async function create(form: HTMLFormElement) {
    if (creating) return;
    const data = new FormData(form);
    setCreating(true);
    setError(null);
    try {
      setItems(
        await createAdminGroupCategory({
          slug: String(data.get('slug') ?? ''),
          nameKey: String(data.get('nameKey') ?? ''),
        }),
      );
      form.reset();
    } catch {
      setError(t.error);
    } finally {
      setCreating(false);
    }
  }

  if (forbidden) {
    return <ForbiddenBlock title={labels.nav.groupCategories} description={t.error} />;
  }

  return (
    <Panel>
      <PanelHead title={labels.nav.groupCategories} />
      <PanelBody>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <details className="adm-disclosure">
          <summary>{t.newCategory}</summary>
          <p className="ss-help">{t.categoryCreateHelp}</p>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              void create(event.currentTarget);
            }}
          >
            <div className="ss-form__grid">
              <label className="ss-label">
                {t.categorySlug}
                <input
                  className="ss-control"
                  name="slug"
                  required
                  minLength={2}
                  disabled={creating}
                  suppressHydrationWarning
                />
              </label>
              <label className="ss-label">
                {t.categoryName}
                <input
                  className="ss-control"
                  name="nameKey"
                  required
                  minLength={2}
                  disabled={creating}
                  suppressHydrationWarning
                />
              </label>
            </div>
            <button
              type="submit"
              className="ss-button ss-button--primary ss-button--sm"
              disabled={creating}
            >
              {creating ? t.loading : t.newCategory}
            </button>
          </form>
        </details>
      </PanelBody>
      {items === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : items.length === 0 ? (
        <PanelBody>
          <EmptyBlock title={t.emptyQueue} />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {items.map((item) => (
            <li key={item.slug}>
              <form
                className="ss-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  const nameKey = String(new FormData(event.currentTarget).get('nameKey') ?? '');
                  if (nameKey) void apply(item.slug, { nameKey });
                }}
              >
                <div className="ss-row__main">
                  {isTranslationKey(item.nameKey) ? (
                    <span className="ss-row__title">{categoryLabels[item.slug] ?? item.slug}</span>
                  ) : (
                    <input
                      className="ss-control"
                      name="nameKey"
                      defaultValue={item.nameKey}
                      required
                      minLength={2}
                      aria-label={t.categoryName}
                      disabled={busySlug !== null}
                      suppressHydrationWarning
                    />
                  )}
                  <span className="ss-row__meta">
                    {t.categoryPosition}: {item.position + 1} ·{' '}
                    <StatusTag tone={item.active ? 'brand' : 'neutral'} plain>
                      {item.active ? t.categoryActive : t.categoryInactive}
                    </StatusTag>
                  </span>
                </div>
                {!isTranslationKey(item.nameKey) ? (
                  <button
                    type="submit"
                    className="ss-button ss-button--ghost ss-button--sm"
                    disabled={busySlug !== null}
                  >
                    {t.save}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  disabled={busySlug !== null}
                  onClick={() => void apply(item.slug, { active: !item.active })}
                >
                  {item.active ? t.deactivate : t.activate}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  aria-label={t.moveUp}
                  disabled={busySlug !== null || item.position <= 0}
                  onClick={() => void apply(item.slug, { position: item.position - 1 })}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  aria-label={t.moveDown}
                  disabled={busySlug !== null}
                  onClick={() => void apply(item.slug, { position: item.position + 1 })}
                >
                  ↓
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/**
 * Tohumlanmış kategoriler adlarını `events.categories.spor` gibi çeviri
 * anahtarı olarak saklar; yöneticinin elle girdiği adlar ise düz metindir.
 */
function isTranslationKey(value: string): boolean {
  return /^[a-z0-9_]+(\.[a-z0-9_]+)+$/.test(value);
}

function EventCategoriesView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const [items, setItems] = useState<
    { slug: string; nameKey: string; active: boolean; position: number }[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function refresh() {
    setError(null);
    try {
      setItems(await fetchAdminEventCategories());
      setForbidden(false);
    } catch (caught) {
      if (caught instanceof AdminApiError && caught.status === 403) setForbidden(true);
      else setError(t.error);
      setItems([]);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function apply(
    slug: string,
    patch: { nameKey?: string; active?: boolean; position?: number },
  ) {
    if (busySlug) return;
    setBusySlug(slug);
    setError(null);
    try {
      setItems(await updateAdminEventCategory(slug, patch));
    } catch {
      setError(t.error);
    } finally {
      setBusySlug(null);
    }
  }

  async function create(form: HTMLFormElement) {
    if (creating) return;
    const data = new FormData(form);
    const position = String(data.get('position') ?? '').trim();
    setCreating(true);
    setError(null);
    try {
      setItems(
        await createAdminEventCategory({
          slug: String(data.get('slug') ?? ''),
          nameKey: String(data.get('nameKey') ?? ''),
          ...(position ? { position: Number(position) } : {}),
        }),
      );
      form.reset();
    } catch {
      setError(t.error);
    } finally {
      setCreating(false);
    }
  }

  if (forbidden) {
    return <ForbiddenBlock title={labels.nav.eventCategories} description={t.error} />;
  }

  return (
    <Panel>
      <PanelHead title={labels.nav.eventCategories} />
      <PanelBody>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <details className="adm-disclosure">
          <summary>{t.newCategory}</summary>
          <p className="ss-help">{t.categoryCreateHelp}</p>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              void create(event.currentTarget);
            }}
          >
            <div className="ss-form__grid">
              <label className="ss-label">
                {t.categorySlug}
                <input
                  className="ss-control"
                  name="slug"
                  required
                  minLength={2}
                  maxLength={80}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  disabled={creating}
                  suppressHydrationWarning
                />
              </label>
              <label className="ss-label">
                {t.categoryName}
                <input
                  className="ss-control"
                  name="nameKey"
                  required
                  minLength={2}
                  maxLength={120}
                  disabled={creating}
                  suppressHydrationWarning
                />
              </label>
              <label className="ss-label">
                {t.categoryPosition}
                <input
                  className="ss-control"
                  name="position"
                  type="number"
                  min={0}
                  max={1000}
                  disabled={creating}
                />
              </label>
            </div>
            <button
              type="submit"
              className="ss-button ss-button--primary ss-button--sm"
              disabled={creating}
            >
              {creating ? t.loading : t.newCategory}
            </button>
          </form>
        </details>
      </PanelBody>
      {items === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : items.length === 0 ? (
        <PanelBody>
          <EmptyBlock title={t.emptyQueue} />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {items.map((item) => (
            <li key={item.slug}>
              <form
                className="ss-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const nameKey = data.get('nameKey');
                  void apply(item.slug, {
                    ...(typeof nameKey === 'string' && nameKey ? { nameKey } : {}),
                    position: Number(data.get('position') ?? item.position),
                  });
                }}
              >
                <div className="ss-row__main">
                  {/* Tohumlanmış kategorilerin adı çeviri anahtarıdır; düzenlenirse
                      bütün diller için geçerli tek bir metne dönüşür. Bu yüzden
                      yalnızca sonradan eklenen kategorilerin adı düzenlenebilir. */}
                  {isTranslationKey(item.nameKey) ? (
                    <span className="ss-row__title">
                      {eventCategoryDisplay(locale, item.slug, item.nameKey)}
                    </span>
                  ) : (
                    <input
                      className="ss-control"
                      name="nameKey"
                      defaultValue={item.nameKey}
                      required
                      minLength={2}
                      maxLength={120}
                      aria-label={t.categoryName}
                      disabled={busySlug === item.slug}
                      suppressHydrationWarning
                    />
                  )}
                  <span className="ss-row__meta">
                    <StatusTag tone={item.active ? 'brand' : 'neutral'} plain>
                      {item.active ? t.categoryActive : t.categoryInactive}
                    </StatusTag>
                  </span>
                </div>
                <label className="ss-label admin-category-position">
                  {t.categoryPosition}
                  <input
                    className="ss-control"
                    name="position"
                    type="number"
                    min={0}
                    max={1000}
                    defaultValue={item.position}
                    aria-label={t.categoryPosition}
                    disabled={busySlug === item.slug}
                  />
                </label>
                <button
                  type="submit"
                  className="ss-button ss-button--secondary ss-button--sm"
                  disabled={busySlug === item.slug}
                >
                  {t.save}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  disabled={busySlug === item.slug}
                  onClick={() => void apply(item.slug, { active: !item.active })}
                >
                  {item.active ? t.deactivate : t.activate}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AppealsView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const queue = useQueue<Appeal>(
    async (cursor) => {
      const page = await fetchAppeals({ limit: 20, ...(cursor ? { cursor } : {}) });
      return { items: page.appeals, nextCursor: page.nextCursor };
    },
    t.error,
    { describeError: adminErrorDescriber(locale) },
  );

  function decide(publicId: string, action: 'approve' | 'reject') {
    const reason = (reasons[publicId] ?? '').trim();
    if (action === 'reject' && !reason) {
      queue.setError(t.reasonRequired);
      return;
    }
    void queue.run(async () => {
      await decideAppeal(publicId, action, reason || undefined);
      // Gerekçe yalnızca işlem başarılı olduğunda temizlenir.
      setReasons((current) => {
        const next = { ...current };
        delete next[publicId];
        return next;
      });
    });
  }

  return (
    <QueueShell
      locale={locale}
      heading={t.recordsSection}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((appeal) => (
          <li key={appeal.publicId}>
            <div className="adm-case">
              <div className="adm-case__head">
                <div className="ss-row__main">
                  <span className="ss-row__title">
                    {t.userAppeal} · {formatDateTime(appeal.createdAt, locale)}
                  </span>
                  <span className="ss-row__meta ss-clamp-2">{appeal.message}</span>
                  {appeal.reviewNote ? (
                    <span className="ss-row__meta">
                      {t.reviewNote}: {appeal.reviewNote}
                    </span>
                  ) : null}
                </div>
                <StatusBadge status={appeal.status} messages={messages} />
              </div>
              {appeal.status === 'pending' ? (
                <DecisionBar
                  t={t}
                  busy={queue.busy}
                  reason={reasons[appeal.publicId] ?? ''}
                  onReason={(value) =>
                    setReasons((current) => ({ ...current, [appeal.publicId]: value }))
                  }
                  actions={
                    <>
                      <button
                        type="button"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={queue.busy}
                        onClick={() => decide(appeal.publicId, 'approve')}
                      >
                        <IconCheck size={16} />
                        {t.approveAppeal}
                      </button>
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        disabled={queue.busy}
                        onClick={() => decide(appeal.publicId, 'reject')}
                      >
                        <IconClose size={16} />
                        {t.rejectAppeal}
                      </button>
                    </>
                  }
                />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {queue.nextCursor ? (
        <LoadMoreButton t={t} loading={queue.loadingMore} onClick={() => void queue.loadMore()} />
      ) : null}
    </QueueShell>
  );
}

function AuditView({ locale }: { locale: Locale }) {
  return <AdminAuditPage locale={locale} />;
}

const AUDIT_ACTION_LABELS: Record<Locale, Record<string, string>> = {
  tr: {
    'sanction.issue': 'Yaptırım uygulandı',
    'sanction.revoke': 'Yaptırım kaldırıldı',
    'report.resolve': 'Şikâyet sonuçlandırıldı',
    'report.dismiss': 'Şikâyet kapatıldı',
    'report.assign': 'Şikâyet üstlenildi',
    'report.remove_message': 'Şikâyet mesajı kaldırıldı',
    'appeal.approve': 'İtiraz kabul edildi',
    'appeal.reject': 'İtiraz reddedildi',
    'post.remove': 'Paylaşım kaldırıldı',
    'comment.remove': 'Yorum kaldırıldı',
    'premium.grant': 'Premium tanımlandı',
    'premium.revoke': 'Premium sonlandırıldı',
    'badge.assign': 'Rozet verildi',
    'badge.remove': 'Rozet geri alındı',
    approve: 'Onaylandı',
    reject: 'Reddedildi',
    'request-changes': 'Düzeltme istendi',
    suspend: 'Askıya alındı',
    close: 'Kapatıldı',
    cancel: 'İptal edildi',
    ban_member: 'Üye yasaklandı',
    unban_member: 'Üye yasağı kaldırıldı',
    remove_member: 'Üye çıkarıldı',
    change_role: 'Rol değiştirildi',
    update_group: 'Grup güncellendi',
    update_appearance: 'Görünüm güncellendi',
    clear_appearance: 'Görünüm temizlendi',
    hide_post: 'Paylaşım gizlendi',
    hide_comment: 'Yorum gizlendi',
    confirm: 'Onaylandı',
    accept: 'Kabul edildi',
    open: 'Açıldı',
  },
  en: {
    'sanction.issue': 'Sanction issued',
    'sanction.revoke': 'Sanction revoked',
    'report.resolve': 'Report resolved',
    'report.dismiss': 'Report dismissed',
    'report.assign': 'Report taken on',
    'report.remove_message': 'Report message removed',
    'appeal.approve': 'Appeal accepted',
    'appeal.reject': 'Appeal rejected',
    'post.remove': 'Post removed',
    'comment.remove': 'Comment removed',
    'premium.grant': 'Premium granted',
    'premium.revoke': 'Premium ended',
    'badge.assign': 'Badge assigned',
    'badge.remove': 'Badge removed',
    approve: 'Approved',
    reject: 'Rejected',
    'request-changes': 'Changes requested',
    suspend: 'Suspended',
    close: 'Closed',
    cancel: 'Cancelled',
    ban_member: 'Member banned',
    unban_member: 'Member unbanned',
    remove_member: 'Member removed',
    change_role: 'Role changed',
    update_group: 'Group updated',
    update_appearance: 'Appearance updated',
    clear_appearance: 'Appearance cleared',
    hide_post: 'Post hidden',
    hide_comment: 'Comment hidden',
    confirm: 'Confirmed',
    accept: 'Accepted',
    open: 'Opened',
  },
  de: {
    'sanction.issue': 'Sanktion verhängt',
    'sanction.revoke': 'Sanktion aufgehoben',
    'report.resolve': 'Meldung abgeschlossen',
    'report.dismiss': 'Meldung geschlossen',
    'report.assign': 'Meldung übernommen',
    'report.remove_message': 'Meldungsnachricht entfernt',
    'appeal.approve': 'Einspruch angenommen',
    'appeal.reject': 'Einspruch abgelehnt',
    'post.remove': 'Beitrag entfernt',
    'comment.remove': 'Kommentar entfernt',
    'premium.grant': 'Premium gewährt',
    'premium.revoke': 'Premium beendet',
    'badge.assign': 'Abzeichen vergeben',
    'badge.remove': 'Abzeichen entfernt',
    approve: 'Freigegeben',
    reject: 'Abgelehnt',
    'request-changes': 'Änderungen angefordert',
    suspend: 'Gesperrt',
    close: 'Geschlossen',
    cancel: 'Abgebrochen',
    ban_member: 'Mitglied gesperrt',
    unban_member: 'Mitglied entsperrt',
    remove_member: 'Mitglied entfernt',
    change_role: 'Rolle geändert',
    update_group: 'Gruppe aktualisiert',
    update_appearance: 'Darstellung aktualisiert',
    clear_appearance: 'Darstellung zurückgesetzt',
    hide_post: 'Beitrag ausgeblendet',
    hide_comment: 'Kommentar ausgeblendet',
    confirm: 'Bestätigt',
    accept: 'Angenommen',
    open: 'Geöffnet',
  },
};

function auditActionLabel(action: string, locale: Locale): string {
  // Ham teknik kod (ör. "hosting.official_host.finalized") kullanıcıya
  // gösterilmez; karşılığı yoksa nötr bir etiket kullanılır.
  return AUDIT_ACTION_LABELS[locale][action] ?? copy[locale].auditUnknownAction;
}

function AuditList({ events, locale }: { events: AuditEvent[]; locale: Locale }) {
  const messages = getMessages(locale);
  const t = copy[locale];
  return (
    <ul className="adm-audit">
      {events.map((event) => (
        <li className="adm-audit__item" key={event.publicId}>
          <span className="adm-audit__dot" aria-hidden="true" />
          <div className="adm-audit__body">
            <span className="adm-audit__action">{auditActionLabel(event.action, locale)}</span>
            <span className="adm-audit__meta" suppressHydrationWarning>
              {messages.states[event.targetType] ?? t.auditUnknownTarget} ·{' '}
              {formatDateTime(event.createdAt, locale)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

const SUSPICIOUS_COPY: Record<
  Locale,
  {
    heading: string;
    empty: string;
    unknownUser: string;
    unknownFile: string;
    mime: string;
    surface: string;
    reason: string;
    request: string;
  }
> = {
  tr: {
    heading: 'Engellenen yükleme girişimleri',
    empty: 'Şüpheli bir yükleme girişimi kaydedilmedi.',
    unknownUser: 'Kimliği belirlenemeyen kullanıcı',
    unknownFile: 'Dosya adı gönderilmedi',
    mime: 'Dosya türü',
    surface: 'İstek yolu',
    reason: 'Engelleme nedeni',
    request: 'İstek kimliği',
  },
  en: {
    heading: 'Blocked upload attempts',
    empty: 'No suspicious upload attempt has been recorded.',
    unknownUser: 'Unidentified user',
    unknownFile: 'No filename supplied',
    mime: 'File type',
    surface: 'Request path',
    reason: 'Block reason',
    request: 'Request ID',
  },
  de: {
    heading: 'Blockierte Upload-Versuche',
    empty: 'Es wurde kein verdächtiger Upload-Versuch protokolliert.',
    unknownUser: 'Nicht identifizierter Benutzer',
    unknownFile: 'Kein Dateiname übermittelt',
    mime: 'Dateityp',
    surface: 'Anfragepfad',
    reason: 'Sperrgrund',
    request: 'Anfrage-ID',
  },
};

function readableFilename(value: string | null, fallback: string): string {
  if (!value) return fallback;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function readableBytes(value: number | null, locale: Locale): string | null {
  if (value === null) return null;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024)
    return `${(value / 1024).toLocaleString(locale, { maximumFractionDigits: 1 })} KB`;
  return `${(value / (1024 * 1024)).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;
}

function SuspiciousUploadsView({ locale }: { locale: Locale }) {
  const common = copy[locale];
  const t = SUSPICIOUS_COPY[locale];
  const [events, setEvents] = useState<SuspiciousUpload[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      setError(null);
      try {
        const response = await fetchSuspiciousUploads({
          limit: 30,
          ...(cursor ? { cursor } : {}),
        });
        setEvents((current) =>
          cursor && current ? [...current, ...response.events] : response.events,
        );
        setNextCursor(response.nextCursor);
      } catch (err) {
        if (!cursor && err instanceof AdminApiError && err.status === 403) setForbidden(true);
        else {
          if (!cursor) setEvents([]);
          setError(common.error);
        }
      } finally {
        setLoadingMore(false);
      }
    },
    [common.error],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <QueueShell
      locale={locale}
      heading={t.heading}
      forbidden={forbidden}
      error={error}
      items={events}
      emptyTitle={t.empty}
      onRetry={() => void load()}
    >
      <ul className="adm-audit">
        {(events ?? []).map((event) => {
          const user = event.username ? `@${event.username}` : t.unknownUser;
          const size = readableBytes(event.sizeBytes, locale);
          return (
            <li className="adm-audit__item" key={event.publicId}>
              <span className="adm-audit__dot adm-audit__dot--danger" aria-hidden="true" />
              <div className="adm-audit__body">
                <span className="adm-audit__action">
                  {user} · {readableFilename(event.filename, t.unknownFile)}
                </span>
                {event.displayName ? (
                  <span className="adm-audit__meta">{event.displayName}</span>
                ) : null}
                <span className="adm-audit__meta">
                  {t.mime}:{' '}
                  {locale === 'tr'
                    ? uploadType(event.declaredMimeType)
                    : (event.declaredMimeType ?? '—')}
                  {size ? ` · ${size}` : ''}
                </span>
                <span className="adm-audit__meta">
                  {t.surface}:{' '}
                  {locale === 'tr' ? uploadArea(event.surface) : (event.surface ?? '—')} ·{' '}
                  {t.reason}:{' '}
                  {locale === 'tr'
                    ? readableValue(event.reason ?? '', true)
                    : (event.reason ?? '—')}
                </span>
                <span className="adm-audit__meta" suppressHydrationWarning>
                  {formatDateTime(event.createdAt, locale)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {nextCursor ? (
        <LoadMoreButton t={common} loading={loadingMore} onClick={() => void load(nextCursor)} />
      ) : null}
    </QueueShell>
  );
}

function PremiumAdminView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [settings, setSettings] = useState<PremiumSettings | null>(null);
  const [plans, setPlans] = useState<PremiumPlan[] | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [nextSettings, nextPlans] = await Promise.all([
        fetchPremiumSettings(),
        fetchAdminPremiumPlans(),
      ]);
      setSettings(nextSettings);
      setPlans(nextPlans);
    } catch (err) {
      // Ağ/sunucu hatası "yetkiniz yok" olarak gösterilmemeli.
      if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
      else setError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (forbidden) {
    return (
      <ForbiddenBlock
        title={messages.shell.forbiddenTitle}
        description={messages.shell.forbiddenBody}
      />
    );
  }

  async function saveSettings(form: FormData) {
    for (const quota of [
      'GroupCreationLimit',
      'PostMediaLimit',
      'InterestPostDailyLimit',
      'DailyStoryLimit',
    ]) {
      if (Number(form.get('standard' + quota)) > Number(form.get('premium' + quota))) {
        setNotice(null);
        setError(t.limitOrder);
        return;
      }
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setSettings(
        await updatePremiumSettings({
          premiumAdFree: form.has('premiumAdFree'),
          showcaseEnabled: form.has('showcaseEnabled'),
          premiumBadgeEnabled: form.has('premiumBadgeEnabled'),
          standardDailyStoryLimit: Number(form.get('standardDailyStoryLimit')),
          premiumDailyStoryLimit: Number(form.get('premiumDailyStoryLimit')),
          standardGroupCreationLimit: Number(form.get('standardGroupCreationLimit')),
          premiumGroupCreationLimit: Number(form.get('premiumGroupCreationLimit')),
          standardPostMediaLimit: Number(form.get('standardPostMediaLimit')),
          premiumPostMediaLimit: Number(form.get('premiumPostMediaLimit')),
          standardInterestPostDailyLimit: Number(form.get('standardInterestPostDailyLimit')),
          premiumInterestPostDailyLimit: Number(form.get('premiumInterestPostDailyLimit')),
        }),
      );
      setNotice(t.saved);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Yükleme hatası kendi bloğunda gösterilir; burada yalnız işlem hataları kalır. */}
      {error && settings !== null ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}

      <Panel>
        <PanelHead title={t.premiumSettings} description={t.premiumHelp} />
        <PanelBody>
          {settings === null && error ? (
            <ErrorBlock
              title={error}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void load()} />}
            />
          ) : settings === null ? (
            <RowSkeleton count={2} />
          ) : (
            <form
              key={JSON.stringify(settings)}
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                void saveSettings(new FormData(event.currentTarget));
              }}
            >
              <div className="ss-form__grid">
                {(['premiumAdFree', 'showcaseEnabled', 'premiumBadgeEnabled'] as const).map(
                  (key) => (
                    <label
                      key={key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        minHeight: 44,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        name={key}
                        disabled={busy}
                        defaultChecked={settings[key]}
                        style={{ width: 20, height: 20 }}
                      />
                      {t[key]}
                    </label>
                  ),
                )}
              </div>
              <div className="ss-form__grid">
                <label className="ss-label">
                  {t.standardStories}
                  <input
                    type="number"
                    required
                    name="standardDailyStoryLimit"
                    min={1}
                    max={40}
                    defaultValue={settings.standardDailyStoryLimit}
                  />
                </label>
                <label className="ss-label">
                  {t.premiumStories}
                  <input
                    type="number"
                    required
                    name="premiumDailyStoryLimit"
                    min={1}
                    max={40}
                    defaultValue={settings.premiumDailyStoryLimit}
                  />
                </label>
                <label className="ss-label">
                  {t.standardGroups}
                  <input
                    name="standardGroupCreationLimit"
                    type="number"
                    min={0}
                    max={2147483647}
                    required
                    defaultValue={settings.standardGroupCreationLimit}
                    suppressHydrationWarning
                  />
                </label>
                <label className="ss-label">
                  {t.premiumGroups}
                  <input
                    name="premiumGroupCreationLimit"
                    type="number"
                    min={0}
                    max={2147483647}
                    required
                    defaultValue={settings.premiumGroupCreationLimit}
                    suppressHydrationWarning
                  />
                </label>
                <label className="ss-label">
                  {t.standardMedia}
                  <input
                    name="standardPostMediaLimit"
                    type="number"
                    min={0}
                    max={4}
                    required
                    defaultValue={settings.standardPostMediaLimit}
                    suppressHydrationWarning
                  />
                </label>
                <label className="ss-label">
                  {t.premiumMedia}
                  <input
                    name="premiumPostMediaLimit"
                    type="number"
                    min={0}
                    max={4}
                    required
                    defaultValue={settings.premiumPostMediaLimit}
                    suppressHydrationWarning
                  />
                </label>
                <label className="ss-label">
                  {t.standardInterestPosts}
                  <input
                    name="standardInterestPostDailyLimit"
                    type="number"
                    min={0}
                    max={1000}
                    required
                    defaultValue={settings.standardInterestPostDailyLimit}
                  />
                </label>
                <label className="ss-label">
                  {t.premiumInterestPosts}
                  <input
                    name="premiumInterestPostDailyLimit"
                    type="number"
                    min={0}
                    max={1000}
                    required
                    defaultValue={settings.premiumInterestPostDailyLimit}
                  />
                </label>
              </div>
              <div className="ss-form__actions">
                <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                  {t.save}
                </button>
              </div>
            </form>
          )}
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHead title={t.premiumPlans} description={t.premiumPlansLead} />
        {plans === null ? (
          <RowSkeleton count={2} />
        ) : plans.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline title={t.emptyPremiumPlans} />
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {plans.map((plan) => (
              <li key={plan.publicId}>
                <div className="ss-row">
                  <div className="ss-row__main">
                    <span className="ss-row__title">
                      {plan.code === 'monthly' ? t.monthly : t.yearly}
                    </span>
                    <span className="ss-row__meta">
                      {t.duration}: {plan.durationDays}
                    </span>
                  </div>
                  <div className="ss-row__aside">
                    <span className="ss-money">{formatMoney(plan.priceKurus, locale)}</span>
                    <StatusTag tone={plan.active ? 'success' : 'neutral'}>
                      {plan.active ? messages.states.active : messages.states.draft}
                    </StatusTag>
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={busy}
                      onClick={() =>
                        setEditingPlanId((current) =>
                          current === plan.publicId ? null : plan.publicId,
                        )
                      }
                    >
                      {t.editPrice}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={busy}
                      onClick={() => {
                        setBusy(true);
                        void updateAdminPremiumPlan(plan.publicId, { active: !plan.active })
                          .then(setPlans)
                          .catch(() => setError(t.error))
                          .finally(() => setBusy(false));
                      }}
                    >
                      {plan.active ? t.deactivate : t.activate}
                    </button>
                  </div>
                </div>
                {editingPlanId === plan.publicId ? (
                  <>
                    <p className="ss-form__note">
                      {
                        {
                          tr: 'Manuel modda fiyat değişince bu planın web satışı durur. Shopier’de fiyatı da değiştirin ve Ödeme sağlayıcıları bölümünde tekrar onaylayın.',
                          en: 'In manual mode, changing this price pauses web sales of this plan until you match it in Shopier and confirm it under payment providers.',
                          de: 'Im manuellen Modus pausiert der Webverkauf nach einer Preisänderung, bis Sie den Preis in Shopier anpassen und unter Zahlungsanbieter bestätigen.',
                        }[locale]
                      }
                    </p>
                    <form
                      className="ss-form ss-form--inline"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        const lira = String(data.get('priceLira') ?? '').trim();
                        const match = lira.match(/^(\d+)(?:[.,](\d{1,2}))?$/);
                        if (!match) {
                          setError(t.invalidPrice);
                          return;
                        }
                        const priceKurus = String(
                          BigInt(match[1]!) * 100n + BigInt((match[2] ?? '0').padEnd(2, '0')),
                        );
                        if (!/^[1-9][0-9]*$/.test(priceKurus)) {
                          setError(t.invalidPrice);
                          return;
                        }
                        setBusy(true);
                        setError(null);
                        setNotice(null);
                        void updateAdminPremiumPlan(plan.publicId, { priceKurus })
                          .then((next) => {
                            setPlans(next);
                            setEditingPlanId(null);
                            setNotice(t.saved);
                          })
                          .catch(() => setError(t.error))
                          .finally(() => setBusy(false));
                      }}
                    >
                      <label className="ss-label">
                        {t.price} (₺)
                        <input
                          name="priceLira"
                          type="text"
                          inputMode="decimal"
                          required
                          disabled={busy}
                          defaultValue={formatMoney(plan.priceKurus, locale)
                            .replace(/[^\d.,]/g, '')
                            .trim()}
                        />
                      </label>
                      <div className="ss-btn-row">
                        <button
                          type="submit"
                          className="ss-button ss-button--primary ss-button--sm"
                          disabled={busy}
                        >
                          {t.save}
                        </button>
                        <button
                          type="button"
                          className="ss-button ss-button--ghost ss-button--sm"
                          disabled={busy}
                          onClick={() => setEditingPlanId(null)}
                        >
                          {t.dismiss}
                        </button>
                      </div>
                    </form>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

function uploadArea(path?: string | null) {
  if (!path) return 'Dosya yükleme';
  const areas: Record<string, string> = {
    avatar: 'Profil fotoğrafı',
    cover: 'Kapak fotoğrafı',
    posts: 'Paylaşım',
    stories: 'Hikâye',
    news: 'Haber',
    messages: 'Mesaj',
    organizations: 'Kuruluş belgesi',
    groups: 'Grup',
    events: 'Etkinlik',
    support: 'Destek talebi',
    campaigns: 'Kampanya',
    badges: 'Rozet',
  };
  for (const segment of path.split('/').reverse())
    if (Object.hasOwn(areas, segment)) return areas[segment];
  return 'Dosya yükleme';
}
function uploadType(mime?: string | null) {
  if (mime?.startsWith('image/')) return 'Görsel';
  if (mime?.startsWith('video/')) return 'Video';
  if (mime?.startsWith('audio/')) return 'Ses';
  if (mime === 'application/pdf') return 'PDF belgesi';
  return 'Diğer veya tanınmayan dosya';
}
