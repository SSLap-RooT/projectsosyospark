'use client';
import { AdminBroadcasts } from '../support/admin-support';

import type { Event, Group, OrganizationManage } from '@sosyospark/contracts';
import { AdminBadgesPage } from './admin-badges-page';
import { AdminUserManagement } from './admin-user-management';
import { AdminResourceManagement } from './admin-resource-management';
import { AdminChatRulesPage } from './admin-chat-rules-page';
import { AdminCommunityApplicationsPage } from '../governance/governance-pages';
import { AdminSurveyPage } from '../survey/survey-pages';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { formatDateTime, formatMoney } from '../../components/format';
import {
  IconAlert,
  IconBan,
  IconCalendar,
  IconCheck,
  IconClose,
  IconEdit,
  IconFlag,
  IconInbox,
  IconMapPin,
  IconSearch,
  IconUsers,
} from '../../components/icons';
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
  UserAvatar,
} from '../../components/ui';
import { eventPath, groupPath, organizationPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { adminLabels } from './admin-nav';
import { eventCategoryDisplay } from '../events/events-pages';
import {
  AdminApiError,
  assignReport,
  decideAppeal,
  decideEvent,
  decideGroup,
  decideLocationChangeRequest,
  decideOrganization,
  dismissReport,
  fetchAdminDashboard,
  fetchAdminPremiumPlans,
  fetchAdminUsers,
  fetchAppeals,
  fetchAudit,
  fetchPendingEvents,
  fetchPendingGroups,
  fetchPendingOrganizations,
  fetchLocationChangeRequests,
  fetchPremiumSettings,
  fetchAdminGroupCategories,
  createAdminGroupCategory,
  updateAdminGroupCategory,
  fetchAdminEventCategories,
  createAdminEventCategory,
  updateAdminEventCategory,
  fetchReports,
  fetchSanctions,
  resolveReport,
  revokeSanction,
  updateAdminPremiumPlan,
  updatePremiumSettings,
  type ApprovalDecision,
} from './admin-api';

export type View =
  | 'dashboard'
  | 'users'
  | 'locationChanges'
  | 'reports'
  | 'sanctions'
  | 'appeals'
  | 'audit'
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
  | 'systemMessages'
  | 'chatRules';

type Dashboard = Awaited<ReturnType<typeof fetchAdminDashboard>>;
type AdminUser = Awaited<ReturnType<typeof fetchAdminUsers>>['users'][number];
type LocationChange = Awaited<ReturnType<typeof fetchLocationChangeRequests>>[number];
type Report = Awaited<ReturnType<typeof fetchReports>>['reports'][number];
type Sanction = Awaited<ReturnType<typeof fetchSanctions>>['sanctions'][number];
type Appeal = Awaited<ReturnType<typeof fetchAppeals>>['appeals'][number];
type AuditEvent =
  Awaited<ReturnType<typeof fetchAudit>>['events'][number] | Dashboard['recentAudit'][number];
type PremiumPlan = Awaited<ReturnType<typeof fetchAdminPremiumPlans>>[number];
type PremiumSettings = Awaited<ReturnType<typeof fetchPremiumSettings>>;

const copy = {
  tr: {
    lead: 'Platform yönetimi, onay kuyrukları ve moderasyon.',
    search: 'Ara',
    searchPlaceholder: 'İsim, kullanıcı adı veya e-posta ile ara',
    emptyQueue: 'Bu kuyrukta bekleyen kayıt yok.',
    emptyUsers: 'Aramaya uygun kullanıcı bulunamadı.',
    clearSearch: 'Temizle',
    statusFilter: 'Durum',
    allStatuses: 'Tüm durumlar',
    statusActive: 'Aktif',
    statusSuspended: 'Askıya alınmış',
    statusDisabled: 'Devre dışı',
    usersListed: 'kullanıcı listelendi',
    loadMore: 'Daha fazla göster',
    loading: 'Yükleniyor…',
    currentLocation: 'Mevcut konum',
    requestedLocation: 'Talep edilen konum',
    requestedAt: 'Talep tarihi',
    approve: 'Onayla',
    reject: 'Reddet',
    requestChanges: 'Düzeltme istendi',
    suspend: 'Askıya al',
    cancel: 'İptal et',
    reason: 'Gerekçe',
    reasonRequired: 'Bu işlem için gerekçe gir.',
    assign: 'Üstlen',
    resolve: 'İşlem yapıldı',
    dismiss: 'Kapat',
    revoke: 'Yaptırımı kaldır',
    approveAppeal: 'İtirazı kabul et',
    rejectAppeal: 'İtirazı reddet',
    recent: 'Son işlemler',
    premiumSettings: 'Premium limitleri',
    premiumPlans: 'Premium planları',
    standardGroups: 'Standart grup limiti',
    premiumGroups: 'Premium grup limiti',
    standardMedia: 'Standart medya limiti',
    premiumMedia: 'Premium medya limiti',
    save: 'Kaydet',
    saved: 'Kaydedildi.',
    activate: 'Yayına al',
    deactivate: 'Yayından çıkar',
    categoryActive: 'Aktif',
    categoryInactive: 'Pasif',
    newCategory: 'Yeni kategori',
    categoryName: 'Kategori adı',
    categorySlug: 'Kategori kısa adı',
    categoryPosition: 'Sıra',
    price: 'Fiyat',
    duration: 'Süre (gün)',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    premium: 'Premium',
    reportSummary: 'şikâyet',
    open: 'açık',
    error: 'İşlem tamamlanamadı.',
    loadError: 'Yönetim verileri yüklenemedi.',
    metrics: {
      totalUsers: 'Kullanıcı',
      activeUsers: 'Aktif kullanıcı',
      premiumUsers: 'Premium üye',
      pendingOrganizations: 'Bekleyen kuruluş',
      pendingBusinesses: 'Bekleyen işletme',
      pendingInstitutions: 'Bekleyen kurum',
      pendingCommunityApplications: 'Bekleyen yönetici başvurusu',
      pendingCampaigns: 'Bekleyen kampanya',
      pendingGroups: 'Bekleyen grup',
      pendingEvents: 'Bekleyen etkinlik',
      openReports: 'Açık şikâyet',
      activeSanctions: 'Aktif yaptırım',
      pendingAppeals: 'Bekleyen itiraz',
      pendingAds: 'Bekleyen reklam',
      openAuctions: 'Açık ihale',
      pendingEftRequests: 'Bekleyen EFT',
      pendingEft: 'Bekleyen EFT',
    } as Record<string, string>,
  },
  en: {
    lead: 'Platform administration, approval queues and moderation.',
    search: 'Search',
    searchPlaceholder: 'Search by name, username or email',
    emptyQueue: 'Nothing is waiting in this queue.',
    emptyUsers: 'No users matched the search.',
    clearSearch: 'Clear',
    statusFilter: 'Status',
    allStatuses: 'All statuses',
    statusActive: 'Active',
    statusSuspended: 'Suspended',
    statusDisabled: 'Disabled',
    usersListed: 'users listed',
    loadMore: 'Show more',
    loading: 'Loading…',
    currentLocation: 'Current location',
    requestedLocation: 'Requested location',
    requestedAt: 'Requested at',
    approve: 'Approve',
    reject: 'Reject',
    requestChanges: 'Request changes',
    suspend: 'Suspend',
    cancel: 'Cancel',
    reason: 'Reason',
    reasonRequired: 'Enter a reason for this action.',
    assign: 'Take',
    resolve: 'Action taken',
    dismiss: 'Dismiss',
    revoke: 'Revoke sanction',
    approveAppeal: 'Accept appeal',
    rejectAppeal: 'Reject appeal',
    recent: 'Recent actions',
    premiumSettings: 'Premium limits',
    premiumPlans: 'Premium plans',
    standardGroups: 'Standard group limit',
    premiumGroups: 'Premium group limit',
    standardMedia: 'Standard media limit',
    premiumMedia: 'Premium media limit',
    save: 'Save',
    saved: 'Saved.',
    activate: 'Publish',
    deactivate: 'Unpublish',
    categoryActive: 'Active',
    categoryInactive: 'Inactive',
    newCategory: 'New category',
    categoryName: 'Category name',
    categorySlug: 'Category slug',
    categoryPosition: 'Order',
    price: 'Price',
    duration: 'Duration (days)',
    monthly: 'Monthly',
    yearly: 'Yearly',
    premium: 'Premium',
    reportSummary: 'reports',
    open: 'open',
    error: 'Action could not be completed.',
    loadError: 'Administration data could not be loaded.',
    metrics: {
      totalUsers: 'Users',
      activeUsers: 'Active users',
      premiumUsers: 'Premium members',
      pendingOrganizations: 'Pending organizations',
      pendingBusinesses: 'Pending businesses',
      pendingInstitutions: 'Pending institutions',
      pendingCommunityApplications: 'Pending manager applications',
      pendingCampaigns: 'Pending campaigns',
      pendingGroups: 'Pending groups',
      pendingEvents: 'Pending events',
      openReports: 'Open reports',
      activeSanctions: 'Active sanctions',
      pendingAppeals: 'Pending appeals',
      pendingAds: 'Pending ads',
      openAuctions: 'Open auctions',
      pendingEftRequests: 'Pending transfers',
      pendingEft: 'Pending transfers',
    } as Record<string, string>,
  },
  de: {
    lead: 'Plattformverwaltung, Freigaben und Moderation.',
    search: 'Suchen',
    searchPlaceholder: 'Nach Name, Benutzername oder E-Mail suchen',
    emptyQueue: 'In dieser Warteschlange ist nichts offen.',
    emptyUsers: 'Keine Nutzer gefunden.',
    clearSearch: 'Zurücksetzen',
    statusFilter: 'Status',
    allStatuses: 'Alle Status',
    statusActive: 'Aktiv',
    statusSuspended: 'Gesperrt',
    statusDisabled: 'Deaktiviert',
    usersListed: 'Nutzer aufgelistet',
    loadMore: 'Mehr anzeigen',
    loading: 'Wird geladen…',
    currentLocation: 'Aktueller Standort',
    requestedLocation: 'Beantragter Standort',
    requestedAt: 'Beantragt am',
    approve: 'Freigeben',
    reject: 'Ablehnen',
    requestChanges: 'Änderungen anfordern',
    suspend: 'Sperren',
    cancel: 'Abbrechen',
    reason: 'Begründung',
    reasonRequired: 'Bitte eine Begründung eingeben.',
    assign: 'Übernehmen',
    resolve: 'Maßnahme ergriffen',
    dismiss: 'Schließen',
    revoke: 'Sanktion aufheben',
    approveAppeal: 'Einspruch annehmen',
    rejectAppeal: 'Einspruch ablehnen',
    recent: 'Letzte Aktionen',
    premiumSettings: 'Premium-Limits',
    premiumPlans: 'Premium-Tarife',
    standardGroups: 'Standard-Gruppenlimit',
    premiumGroups: 'Premium-Gruppenlimit',
    standardMedia: 'Standard-Medienlimit',
    premiumMedia: 'Premium-Medienlimit',
    save: 'Speichern',
    saved: 'Gespeichert.',
    activate: 'Veröffentlichen',
    deactivate: 'Zurückziehen',
    categoryActive: 'Aktiv',
    categoryInactive: 'Inaktiv',
    newCategory: 'Neue Kategorie',
    categoryName: 'Kategoriename',
    categorySlug: 'Kategorie-Slug',
    categoryPosition: 'Reihenfolge',
    price: 'Preis',
    duration: 'Dauer (Tage)',
    monthly: 'Monatlich',
    yearly: 'Jährlich',
    premium: 'Premium',
    reportSummary: 'Meldungen',
    open: 'offen',
    error: 'Aktion konnte nicht abgeschlossen werden.',
    loadError: 'Verwaltungsdaten konnten nicht geladen werden.',
    metrics: {
      totalUsers: 'Nutzer',
      activeUsers: 'Aktive Nutzer',
      premiumUsers: 'Premium-Mitglieder',
      pendingOrganizations: 'Offene Organisationen',
      pendingBusinesses: 'Offene Unternehmen',
      pendingInstitutions: 'Offene Institutionen',
      pendingCommunityApplications: 'Offene Verwalterbewerbungen',
      pendingCampaigns: 'Offene Kampagnen',
      pendingGroups: 'Offene Gruppen',
      pendingEvents: 'Offene Veranstaltungen',
      openReports: 'Offene Meldungen',
      activeSanctions: 'Aktive Sanktionen',
      pendingAppeals: 'Offene Einsprüche',
      pendingAds: 'Offene Anzeigen',
      openAuctions: 'Offene Ausschreibungen',
      pendingEftRequests: 'Offene Überweisungen',
      pendingEft: 'Offene Überweisungen',
    } as Record<string, string>,
  },
} as const;

type AdminCopy = (typeof copy)[Locale];

function metricLabel(t: AdminCopy, key: string): string {
  return t.metrics[key] ?? key.replace(/([A-Z])/g, ' $1').toLowerCase();
}

export function AdminPage({ locale, view }: { locale: Locale; view: View }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const title =
    view === 'survey'
      ? { tr: 'İlgi Alanları', en: 'Interests', de: 'Interessen' }[locale]
      : labels.nav[view];

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <span className="ss-head__eyebrow">{labels.tag}</span>
          <h1 className="ss-head__title">{title}</h1>
          <p className="ss-head__lead">
            {view === 'badges'
              ? locale === 'tr'
                ? 'Kullanıcıların etkinlik ve topluluk katkılarıyla kazanacağı rozetleri yönetin.'
                : t.lead
              : view === 'survey'
                ? locale === 'tr'
                  ? 'Sosyal profilde kullanılan ilgi alanlarını, soruları ve eşleştirme etkilerini yönetin.'
                  : t.lead
                : t.lead}
          </p>
        </div>
      </header>

      {view === 'dashboard' ? <DashboardView locale={locale} /> : null}
      {view === 'users' ? <UsersView locale={locale} /> : null}
      {view === 'locationChanges' ? <LocationChangeQueue locale={locale} /> : null}
      {view === 'reports' ? <ReportsView locale={locale} /> : null}
      {view === 'sanctions' ? <SanctionsView locale={locale} /> : null}
      {view === 'appeals' ? <AppealsView locale={locale} /> : null}
      {view === 'audit' ? <AuditView locale={locale} /> : null}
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
      {view === 'groups' ? (
        <>
          <AdminResourceManagement key="groups" kind="groups" locale={locale} />
          <GroupQueue locale={locale} />
        </>
      ) : null}
      {view === 'groupCategories' ? <GroupCategoriesView locale={locale} /> : null}
      {view === 'events' ? (
        <>
          <AdminResourceManagement key="events" kind="events" locale={locale} />
          <EventQueue locale={locale} />
        </>
      ) : null}
      {view === 'eventCategories' ? <EventCategoriesView locale={locale} /> : null}
      {view === 'premium' ? <PremiumAdminView locale={locale} /> : null}
      {view === 'badges' ? <AdminBadgesPage locale={locale} /> : null}
      {view === 'survey' ? <AdminSurveyPage locale={locale} /> : null}
      {view === 'systemMessages' ? <AdminBroadcasts locale={locale} /> : null}
      {view === 'chatRules' ? <AdminChatRulesPage locale={locale} /> : null}
    </div>
  );
}

function useQueue<T>(loader: () => Promise<T[]>, errorText: string) {
  const [items, setItems] = useState<T[] | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await loader());
    } catch (err) {
      setItems([]);
      if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
      else setError(errorText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorText]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await refresh();
      } catch {
        setError(errorText);
      } finally {
        setBusy(false);
      }
    },
    [errorText, refresh],
  );

  return { items, forbidden, error, busy, refresh, run, setError };
}

function QueueShell({
  locale,
  title,
  forbidden,
  error,
  items,
  emptyTitle,
  onRetry,
  children,
}: {
  locale: Locale;
  title: string;
  forbidden: boolean;
  error: string | null;
  items: unknown[] | null;
  emptyTitle: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  const messages = getMessages(locale);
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
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <Panel>
        <PanelHead
          title={title}
          description={
            items
              ? `${items.length} ${
                  locale === 'tr'
                    ? 'öğe listelendi'
                    : locale === 'en'
                      ? 'items listed'
                      : 'Einträge gelistet'
                }`
              : undefined
          }
        />
        {items === null ? (
          <RowSkeleton count={4} />
        ) : items.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline icon={<IconInbox size={24} />} title={emptyTitle} />
          </PanelBody>
        ) : (
          children
        )}
      </Panel>
      {error ? <RetryButton label={messages.shell.retry} onClick={onRetry} /> : null}
    </>
  );
}

function DecisionBar({
  t,
  busy,
  reason,
  onReason,
  actions,
}: {
  t: AdminCopy;
  busy: boolean;
  reason: string;
  onReason: (value: string) => void;
  actions: ReactNode;
}) {
  return (
    <div className="adm-decision">
      <label className="ss-label ss-label--inline">
        <span className="ss-sr-only">{t.reason}</span>
        <input
          className="ss-control"
          value={reason}
          placeholder={t.reason}
          disabled={busy}
          suppressHydrationWarning
          onChange={(event) => onReason(event.target.value)}
        />
      </label>
      <div className="ss-btn-row">{actions}</div>
    </div>
  );
}

function DashboardView({ locale }: { locale: Locale }) {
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
      <MetricRow>
        {Object.entries(data.summary).map(([key, value]) => (
          <Metric key={key} label={metricLabel(t, key)} value={String(value)} />
        ))}
      </MetricRow>

      <Panel>
        <PanelHead title={t.recent} />
        <AuditList events={data.recentAudit} locale={locale} />
      </Panel>
    </>
  );
}

type UserStatusFilter = '' | 'active' | 'suspended' | 'disabled';

function UsersView({ locale }: { locale: Locale }) {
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
          title={adminLabels(locale).nav.users}
          description={
            loading
              ? undefined
              : `${users.length} ${t.usersListed}${nextCursor ? '…' : ''}`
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
                          {messages.states[sanction.sanctionType] ??
                            sanction.sanctionType.replace(/_/g, ' ')}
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

function LocationChangeQueue({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [reason, setReason] = useState('');
  const queue = useQueue<LocationChange>(() => fetchLocationChangeRequests(), t.error);

  function decide(requestId: string, decision: 'approve' | 'reject') {
    void queue.run(() =>
      decideLocationChangeRequest(
        requestId,
        decision,
        decision === 'reject' ? reason.trim() || undefined : undefined,
      ),
    );
    setReason('');
  }

  return (
    <QueueShell
      locale={locale}
      title={labels.nav.locationChanges}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((request) => (
          <li key={request.id}>
            <div className="adm-case">
              <div className="adm-case__head">
                <div className="user-row">
                  <UserAvatar name={request.displayName} size="md" />
                  <div className="user-row__text">
                    <span className="user-row__name">{request.displayName}</span>
                    <span className="user-row__handle">@{request.username}</span>
                    <span className="user-row__meta">
                      <IconMapPin size={14} /> {t.currentLocation}: {request.current.provinceName} /{' '}
                      {request.current.districtName}
                    </span>
                    <span className="user-row__meta">
                      {t.requestedLocation}: {request.requested.provinceName} /{' '}
                      {request.requested.districtName}
                    </span>
                    <span className="user-row__meta">
                      {t.requestedAt}: {formatDateTime(request.createdAt, locale)}
                    </span>
                  </div>
                </div>
                <StatusBadge status={request.status} messages={messages} />
              </div>
              {request.status === 'pending' ? (
                <DecisionBar
                  t={t}
                  busy={queue.busy}
                  reason={reason}
                  onReason={setReason}
                  actions={
                    <>
                      <button
                        type="button"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={queue.busy}
                        onClick={() => decide(request.id, 'approve')}
                      >
                        <IconCheck size={16} />
                        {t.approve}
                      </button>
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        disabled={queue.busy}
                        onClick={() => decide(request.id, 'reject')}
                      >
                        <IconClose size={16} />
                        {t.reject}
                      </button>
                    </>
                  }
                />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </QueueShell>
  );
}

function OrganizationQueue({
  locale,
  type,
}: {
  locale: Locale;
  type?: 'business' | 'institution';
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [reason, setReason] = useState('');
  const [items, setItems] = useState<OrganizationManage[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      setError(null);
      try {
        const response = await fetchPendingOrganizations({
          limit: 20,
          ...(cursor ? { cursor } : {}),
          ...(type ? { type } : {}),
        });
        setItems((current) =>
          cursor && current ? [...current, ...response.organizations] : response.organizations,
        );
        setNextCursor(response.nextCursor);
      } catch (err) {
        if (!cursor) {
          setItems([]);
          if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
          else setError(t.error);
        }
      } finally {
        setLoadingMore(false);
      }
    },
    [t.error, type],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(publicId: string, decision: ApprovalDecision | 'suspend') {
    if (decision !== 'approve' && !reason.trim()) {
      setError(t.reasonRequired);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await decideOrganization(publicId, decision, reason.trim() || undefined);
      setReason('');
      await load();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <QueueShell
      locale={locale}
      title={
        type === 'institution'
          ? labels.nav.institutions
          : type === 'business'
            ? labels.nav.businesses
            : labels.nav.businesses
      }
      forbidden={forbidden}
      error={error}
      items={items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void load()}
    >
      <ul className="ss-rows">
        {(items ?? []).map((organization) => (
          <li key={organization.publicId}>
            <div className="adm-case">
              <div className="adm-case__head">
                <div className="ss-row__main">
                  <span className="ss-row__title">{organization.legalName}</span>
                  <span className="ss-row__meta">
                    {organization.profiles[0] ? (
                      <Link href={organizationPath(locale, organization.profiles[0].slug)}>
                        {organization.profiles[0].displayName}
                      </Link>
                    ) : null}
                    {' · '}
                    {formatDateTime(organization.submittedAt, locale)}
                  </span>
                </div>
                <StatusBadge status={organization.status} messages={messages} />
              </div>
              <DecisionBar
                t={t}
                busy={busy}
                reason={reason}
                onReason={setReason}
                actions={
                  <>
                    <button
                      type="button"
                      className="ss-button ss-button--primary ss-button--sm"
                      disabled={busy}
                      onClick={() => decide(organization.publicId, 'approve')}
                    >
                      <IconCheck size={16} />
                      {t.approve}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={busy}
                      onClick={() => decide(organization.publicId, 'request-changes')}
                    >
                      <IconEdit size={16} />
                      {t.requestChanges}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={busy}
                      onClick={() => decide(organization.publicId, 'reject')}
                    >
                      <IconClose size={16} />
                      {t.reject}
                    </button>
                  </>
                }
              />
            </div>
          </li>
        ))}
      </ul>
      {nextCursor ? (
        <div style={{ padding: 'var(--space-md) var(--space-lg)' }}>
          <button
            type="button"
            className="ss-button ss-button--secondary ss-button--sm"
            disabled={loadingMore}
            onClick={() => void load(nextCursor)}
          >
            {loadingMore
              ? messages.shell.loading
              : locale === 'tr'
                ? 'Daha fazla göster'
                : locale === 'en'
                  ? 'Load more'
                  : 'Mehr laden'}
          </button>
        </div>
      ) : null}
    </QueueShell>
  );
}

function GroupCategoriesView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const [items, setItems] = useState<
    { slug: string; nameKey: string; active: boolean; position: number }[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  async function refresh() {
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

  if (forbidden) {
    return <ForbiddenBlock title={labels.nav.groupCategories} description={t.error} />;
  }

  return (
    <Panel>
      <PanelHead title={labels.nav.groupCategories} />
      <PanelBody>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <form
          className="ss-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void createAdminGroupCategory({
              slug: String(form.get('slug') ?? ''),
              nameKey: String(form.get('nameKey') ?? ''),
            })
              .then(setItems)
              .catch(() => setError(t.error));
            event.currentTarget.reset();
          }}
        >
          <div className="ss-form__grid">
            <label className="ss-label">
              {t.categorySlug}
              <input name="slug" required minLength={2} suppressHydrationWarning />
            </label>
            <label className="ss-label">
              {t.categoryName}
              <input name="nameKey" required minLength={2} suppressHydrationWarning />
            </label>
          </div>
          <button type="submit" className="ss-button ss-button--primary ss-button--sm">
            {t.newCategory}
          </button>
        </form>
      </PanelBody>
      {items === null ? (
        <PanelBody>
          <RowSkeleton />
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
                  void updateAdminGroupCategory(item.slug, { nameKey })
                    .then(setItems)
                    .catch(() => setError(t.error));
                }}
              >
                <div className="ss-row__main">
                  <input
                    name="nameKey"
                    defaultValue={item.nameKey}
                    required
                    minLength={2}
                    aria-label={item.slug}
                    suppressHydrationWarning
                  />
                  <span className="ss-row__meta">
                    {item.slug} · {item.position} ·{' '}
                    <StatusTag tone={item.active ? 'brand' : 'neutral'} plain>
                      {item.active ? t.categoryActive : t.categoryInactive}
                    </StatusTag>
                  </span>
                </div>
                <button type="submit" className="ss-button ss-button--ghost ss-button--sm">
                  {t.save}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  onClick={() =>
                    void updateAdminGroupCategory(item.slug, { active: !item.active }).then(
                      setItems,
                    )
                  }
                >
                  {item.active ? t.deactivate : t.activate}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  onClick={() =>
                    void updateAdminGroupCategory(item.slug, {
                      position: Math.max(0, item.position - 1),
                    }).then(setItems)
                  }
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  onClick={() =>
                    void updateAdminGroupCategory(item.slug, { position: item.position + 1 }).then(
                      setItems,
                    )
                  }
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

function EventCategoriesView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const [items, setItems] = useState<
    { slug: string; nameKey: string; active: boolean; position: number }[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  async function refresh() {
    try {
      setItems(await fetchAdminEventCategories());
      setForbidden(false);
      setError(null);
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

  if (forbidden) {
    return <ForbiddenBlock title={labels.nav.eventCategories} description={t.error} />;
  }

  return (
    <Panel>
      <PanelHead title={labels.nav.eventCategories} />
      <PanelBody>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <form
          className="ss-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const position = String(form.get('position') ?? '').trim();
            void createAdminEventCategory({
              slug: String(form.get('slug') ?? ''),
              nameKey: String(form.get('nameKey') ?? ''),
              ...(position ? { position: Number(position) } : {}),
            })
              .then((categories) => {
                setItems(categories);
                setError(null);
                event.currentTarget.reset();
              })
              .catch(() => setError(t.error));
          }}
        >
          <div className="ss-form__grid">
            <label className="ss-label">
              {t.categorySlug}
              <input
                name="slug"
                required
                minLength={2}
                maxLength={80}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                suppressHydrationWarning
              />
            </label>
            <label className="ss-label">
              {t.categoryName}
              <input
                name="nameKey"
                required
                minLength={2}
                maxLength={120}
                suppressHydrationWarning
              />
            </label>
            <label className="ss-label">
              {t.categoryPosition}
              <input name="position" type="number" min={0} max={1000} />
            </label>
          </div>
          <button type="submit" className="ss-button ss-button--primary ss-button--sm">
            {t.newCategory}
          </button>
        </form>
      </PanelBody>
      {items === null ? (
        <PanelBody>
          <RowSkeleton />
        </PanelBody>
      ) : (
        <ul className="ss-rows">
          {items.map((item) => (
            <li key={item.slug}>
              <form
                className="ss-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void updateAdminEventCategory(item.slug, {
                    nameKey: String(form.get('nameKey') ?? ''),
                    position: Number(form.get('position') ?? item.position),
                  })
                    .then((categories) => {
                      setItems(categories);
                      setError(null);
                    })
                    .catch(() => setError(t.error));
                }}
              >
                <div className="ss-row__main">
                  <input
                    name="nameKey"
                    defaultValue={eventCategoryDisplay(locale, item.slug, item.nameKey)}
                    required
                    minLength={2}
                    maxLength={120}
                    aria-label={`${item.slug} ${t.categoryName}`}
                    suppressHydrationWarning
                  />
                  <span className="ss-row__meta">
                    {item.slug} ·{' '}
                    <StatusTag tone={item.active ? 'brand' : 'neutral'} plain>
                      {item.active ? t.categoryActive : t.categoryInactive}
                    </StatusTag>
                  </span>
                </div>
                <label className="ss-label admin-category-position">
                  {t.categoryPosition}
                  <input
                    name="position"
                    type="number"
                    min={0}
                    max={1000}
                    defaultValue={item.position}
                    aria-label={`${item.slug} ${t.categoryPosition}`}
                  />
                </label>
                <button type="submit" className="ss-button ss-button--secondary ss-button--sm">
                  {t.save}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  onClick={() =>
                    void updateAdminEventCategory(item.slug, { active: !item.active })
                      .then((categories) => {
                        setItems(categories);
                        setError(null);
                      })
                      .catch(() => setError(t.error))
                  }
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

function GroupQueue({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [reason, setReason] = useState('');
  const queue = useQueue<Group>(() => fetchPendingGroups(20), t.error);

  function decide(publicId: string, decision: ApprovalDecision) {
    if (decision !== 'approve' && !reason.trim()) {
      queue.setError(t.reasonRequired);
      return;
    }
    void queue.run(() => decideGroup(publicId, decision, reason.trim() || undefined));
    setReason('');
  }

  return (
    <QueueShell
      locale={locale}
      title={labels.nav.groups}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((group) => (
          <li key={group.publicId}>
            <div className="adm-case">
              <div className="adm-case__head">
                <div className="ss-row__main">
                  <span className="ss-row__title">
                    <Link href={groupPath(locale, group.slug)}>{group.name}</Link>
                  </span>
                  <span className="ss-row__meta ss-clamp-2">{group.description}</span>
                </div>
                <StatusBadge status={group.status} messages={messages} />
              </div>
              <DecisionBar
                t={t}
                busy={queue.busy}
                reason={reason}
                onReason={setReason}
                actions={
                  <>
                    <button
                      type="button"
                      className="ss-button ss-button--primary ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => decide(group.publicId, 'approve')}
                    >
                      <IconCheck size={16} />
                      {t.approve}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => decide(group.publicId, 'request-changes')}
                    >
                      <IconEdit size={16} />
                      {t.requestChanges}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => decide(group.publicId, 'reject')}
                    >
                      <IconClose size={16} />
                      {t.reject}
                    </button>
                  </>
                }
              />
            </div>
          </li>
        ))}
      </ul>
    </QueueShell>
  );
}

function EventQueue({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [reason, setReason] = useState('');
  const queue = useQueue<Event>(() => fetchPendingEvents(20), t.error);

  function decide(publicId: string, decision: ApprovalDecision | 'cancel') {
    if (decision !== 'approve' && !reason.trim()) {
      queue.setError(t.reasonRequired);
      return;
    }
    void queue.run(() => decideEvent(publicId, decision, reason.trim() || undefined));
    setReason('');
  }

  return (
    <QueueShell
      locale={locale}
      title={labels.nav.events}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((event) => (
          <li key={event.publicId}>
            <div className="adm-case">
              <div className="adm-case__head">
                <div className="ss-row__main">
                  <span className="ss-row__title">
                    <Link href={eventPath(locale, event.slug)}>{event.title}</Link>
                  </span>
                  <span className="ss-row__meta" suppressHydrationWarning>
                    <IconCalendar size={14} /> {formatDateTime(event.startsAt, locale)} ·{' '}
                    {event.venueName} · {event.organizer.displayName}
                  </span>
                </div>
                <StatusBadge status={event.status} messages={messages} />
              </div>
              <DecisionBar
                t={t}
                busy={queue.busy}
                reason={reason}
                onReason={setReason}
                actions={
                  <>
                    <button
                      type="button"
                      className="ss-button ss-button--primary ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => decide(event.publicId, 'approve')}
                    >
                      <IconCheck size={16} />
                      {t.approve}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => decide(event.publicId, 'request-changes')}
                    >
                      <IconEdit size={16} />
                      {t.requestChanges}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => decide(event.publicId, 'reject')}
                    >
                      <IconClose size={16} />
                      {t.reject}
                    </button>
                  </>
                }
              />
            </div>
          </li>
        ))}
      </ul>
    </QueueShell>
  );
}

function ReportsView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [reason, setReason] = useState('');
  const queue = useQueue<Report>(async () => (await fetchReports({ limit: 20 })).reports, t.error);

  return (
    <QueueShell
      locale={locale}
      title={labels.nav.reports}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((report) => (
          <li key={report.publicId}>
            <div className="adm-case">
              <div className="adm-case__head">
                <div className="ss-row__main">
                  <span className="ss-row__title">
                    <IconFlag size={16} />{' '}
                    {messages.states[report.targetType] ?? report.targetType.replace(/_/g, ' ')}
                  </span>
                  <span className="ss-row__meta ss-clamp-2">
                    {report.targetSummary ?? '—'} ·{' '}
                    {messages.states[report.reasonCode] ?? report.reasonCode.replace(/_/g, ' ')}
                  </span>
                </div>
                <StatusBadge status={report.status} messages={messages} />
              </div>
              <DecisionBar
                t={t}
                busy={queue.busy}
                reason={reason}
                onReason={setReason}
                actions={
                  <>
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => void queue.run(() => assignReport(report.publicId))}
                    >
                      {t.assign}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--primary ss-button--sm"
                      disabled={queue.busy}
                      onClick={() =>
                        void queue.run(() =>
                          resolveReport(report.publicId, reason.trim() || undefined),
                        )
                      }
                    >
                      <IconCheck size={16} />
                      {t.resolve}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => void queue.run(() => dismissReport(report.publicId))}
                    >
                      {t.dismiss}
                    </button>
                  </>
                }
              />
            </div>
          </li>
        ))}
      </ul>
    </QueueShell>
  );
}

function SanctionsView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [reason, setReason] = useState('');
  const queue = useQueue<Sanction>(
    async () => (await fetchSanctions({ limit: 20 })).sanctions,
    t.error,
  );

  return (
    <QueueShell
      locale={locale}
      title={labels.nav.sanctions}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((sanction) => (
          <li key={sanction.publicId}>
            <div className="adm-case">
              <div className="adm-case__head">
                <div className="ss-row__main">
                  <span className="ss-row__title">
                    <IconBan size={16} />{' '}
                    {messages.states[sanction.sanctionType] ??
                      sanction.sanctionType.replace(/_/g, ' ')}
                    {sanction.restrictionScope
                      ? ` (${messages.states[sanction.restrictionScope] ?? sanction.restrictionScope})`
                      : ''}
                  </span>
                  <span className="ss-row__meta ss-clamp-2">
                    {messages.states[sanction.reasonCode] ?? sanction.reasonCode.replace(/_/g, ' ')}
                    {sanction.adminNote ? ` · ${sanction.adminNote}` : ''}
                  </span>
                </div>
                <StatusBadge status={sanction.status} messages={messages} />
              </div>
              {sanction.status === 'active' ? (
                <DecisionBar
                  t={t}
                  busy={queue.busy}
                  reason={reason}
                  onReason={setReason}
                  actions={
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={queue.busy}
                      onClick={() => {
                        if (!reason.trim()) {
                          queue.setError(t.reasonRequired);
                          return;
                        }
                        void queue.run(() => revokeSanction(sanction.publicId, reason.trim()));
                        setReason('');
                      }}
                    >
                      <IconAlert size={16} />
                      {t.revoke}
                    </button>
                  }
                />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </QueueShell>
  );
}

function AppealsView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [reason, setReason] = useState('');
  const queue = useQueue<Appeal>(async () => (await fetchAppeals({ limit: 20 })).appeals, t.error);

  return (
    <QueueShell
      locale={locale}
      title={labels.nav.appeals}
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
                    {locale === 'tr' ? 'Kullanıcı İtirazı' : labels.nav.appeals} ·{' '}
                    <small>{formatDateTime(appeal.createdAt, locale)}</small>
                  </span>
                  <span className="ss-row__meta ss-clamp-2">{appeal.message}</span>
                  {appeal.reviewNote ? (
                    <span className="ss-row__meta">
                      {locale === 'tr' ? 'İnceleme notu: ' : 'Review note: '}
                      {appeal.reviewNote}
                    </span>
                  ) : null}
                </div>
                <StatusBadge status={appeal.status} messages={messages} />
              </div>
              {appeal.status === 'pending' ? (
                <DecisionBar
                  t={t}
                  busy={queue.busy}
                  reason={reason}
                  onReason={setReason}
                  actions={
                    <>
                      <button
                        type="button"
                        className="ss-button ss-button--primary ss-button--sm"
                        disabled={queue.busy}
                        onClick={() => {
                          void queue.run(() =>
                            decideAppeal(appeal.publicId, 'approve', reason.trim() || undefined),
                          );
                          setReason('');
                        }}
                      >
                        <IconCheck size={16} />
                        {t.approveAppeal}
                      </button>
                      <button
                        type="button"
                        className="ss-button ss-button--ghost ss-button--sm"
                        disabled={queue.busy}
                        onClick={() => {
                          if (!reason.trim()) {
                            queue.setError(t.reasonRequired);
                            return;
                          }
                          void queue.run(() =>
                            decideAppeal(appeal.publicId, 'reject', reason.trim()),
                          );
                          setReason('');
                        }}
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
    </QueueShell>
  );
}

function AuditView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      setError(null);
      try {
        const response = await fetchAudit({ limit: 30, ...(cursor ? { cursor } : {}) });
        setEvents((current) =>
          cursor && current ? [...current, ...response.events] : response.events,
        );
        setNextCursor(response.nextCursor);
      } catch (err) {
        if (!cursor) {
          setEvents([]);
          if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
          else setError(t.error);
        }
      } finally {
        setLoadingMore(false);
      }
    },
    [t.error],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <QueueShell
      locale={locale}
      title={labels.nav.audit}
      forbidden={forbidden}
      error={error}
      items={events}
      emptyTitle={t.emptyQueue}
      onRetry={() => void load()}
    >
      <AuditList events={events ?? []} locale={locale} />
      {nextCursor ? (
        <div style={{ padding: 'var(--space-md) var(--space-lg)' }}>
          <button
            type="button"
            className="ss-button ss-button--secondary ss-button--sm"
            disabled={loadingMore}
            onClick={() => void load(nextCursor)}
          >
            {loadingMore
              ? messages.shell.loading
              : locale === 'tr'
                ? 'Daha fazla göster'
                : locale === 'en'
                  ? 'Load more'
                  : 'Mehr laden'}
          </button>
        </div>
      ) : null}
    </QueueShell>
  );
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
  return AUDIT_ACTION_LABELS[locale][action] ?? action.replace(/[._]/g, ' ');
}

function AuditList({ events, locale }: { events: AuditEvent[]; locale: Locale }) {
  const messages = getMessages(locale);
  return (
    <ul className="adm-audit">
      {events.map((event) => (
        <li className="adm-audit__item" key={event.publicId}>
          <span className="adm-audit__dot" aria-hidden="true" />
          <div className="adm-audit__body">
            <span className="adm-audit__action">{auditActionLabel(event.action, locale)}</span>
            <span className="adm-audit__meta" suppressHydrationWarning>
              {messages.states[event.targetType] ?? event.targetType.replace(/_/g, ' ')} ·{' '}
              {formatDateTime(event.createdAt, locale)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PremiumAdminView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const labels = adminLabels(locale);
  const [settings, setSettings] = useState<PremiumSettings | null>(null);
  const [plans, setPlans] = useState<PremiumPlan[] | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [nextSettings, nextPlans] = await Promise.all([
        fetchPremiumSettings(),
        fetchAdminPremiumPlans(),
      ]);
      setSettings(nextSettings);
      setPlans(nextPlans);
    } catch (err) {
      setPlans([]);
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
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setSettings(
        await updatePremiumSettings({
          standardGroupCreationLimit: Number(form.get('standardGroupCreationLimit')),
          premiumGroupCreationLimit: Number(form.get('premiumGroupCreationLimit')),
          standardPostMediaLimit: Number(form.get('standardPostMediaLimit')),
          premiumPostMediaLimit: Number(form.get('premiumPostMediaLimit')),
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
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}

      <Panel>
        <PanelHead title={t.premiumSettings} />
        <PanelBody>
          {settings === null ? (
            <RowSkeleton count={2} />
          ) : (
            <form
              className="ss-form"
              onSubmit={(event) => {
                event.preventDefault();
                void saveSettings(new FormData(event.currentTarget));
              }}
            >
              <div className="ss-form__grid">
                <label className="ss-label">
                  {t.standardGroups}
                  <input
                    name="standardGroupCreationLimit"
                    type="number"
                    min={0}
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
                    defaultValue={settings.premiumPostMediaLimit}
                    suppressHydrationWarning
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
        <PanelHead title={t.premiumPlans} description={labels.nav.premium} />
        {plans === null ? (
          <RowSkeleton count={2} />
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
                      {t.duration}: {plan.durationDays}{' '}
                      {locale === 'tr' ? 'gün' : locale === 'en' ? 'days' : 'Tage'}
                    </span>
                  </div>
                  <div className="ss-row__aside">
                    <span className="ss-money">{formatMoney(plan.priceKurus, locale)}</span>
                    <StatusTag tone={plan.active ? 'success' : 'neutral'}>
                      {plan.active ? messages.states.active : messages.states.draft}
                    </StatusTag>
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
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
