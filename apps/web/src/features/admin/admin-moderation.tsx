'use client';

import {
  moderationActionsByTarget,
  type ModerationAction,
  moderationReasonCodeSchema,
  moderationReportStatusSchema,
  moderationRestrictionScopeSchema,
  moderationSanctionTypeSchema,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DetailDrawer, DetailTrigger } from '../../components/detail-drawer';
import { FilterSelect } from '../../components/filter-select';
import { formatDateTime } from '../../components/format';
import { IconBan, IconCheck, IconFlag, IconSearch } from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  DescriptionItem,
  DescriptionList,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  StatusTag,
  UserAvatar,
} from '../../components/ui';
import { publicUserPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { copy } from './admin-copy';
import { adminErrorDescriber, adminErrorText } from './admin-error';
import { AdminFilterBar, statusOptions } from './admin-filter-bar';
import { moderationCopy } from './admin-moderation-copy';
import { useIsSuperAdmin } from './admin-role';
import {
  DecisionBar,
  LoadMoreButton,
  QueueShell,
  useAdminUser,
  useQueue,
  useRowReasons,
} from './admin-queue';
import {
  assignReport,
  createSanction,
  fetchAdminUsers,
  fetchReports,
  fetchReport,
  fetchSanctions,
  resolveReport,
  revokeSanction,
} from './admin-api';

/*
 * Moderasyon yüzeyleri: şikâyet kayıtları ve yaptırımlar.
 *
 * Şikâyet listesi hedef özetini, bildiren özetini ve delili zaten döndürdüğü
 * için ayrıntı paneli ek bir istek yapmaz. Yaptırım formu, kullanıcı yönetimi
 * sayfasındaki akışın aynısını sayfa üzerinden kullanılabilir kılar.
 */

type Report = Awaited<ReturnType<typeof fetchReports>>['reports'][number];
type Sanction = Awaited<ReturnType<typeof fetchSanctions>>['sanctions'][number];
type AdminUser = Awaited<ReturnType<typeof fetchAdminUsers>>['users'][number];

// Seçenekler sözleşmeden türetilir; elle yazılan bir liste arka uçtaki
// enum'dan sessizce ayrışabilirdi.
const REPORT_STATUSES = moderationReportStatusSchema.options;
const SANCTION_TYPES = moderationSanctionTypeSchema.options;
const RESTRICTION_SCOPES = moderationRestrictionScopeSchema.options;
const REASON_CODES = moderationReasonCodeSchema.options;

function isMessageTarget(targetType: string): boolean {
  return targetType === 'dm_message' || targetType === 'group_chat_message';
}

type ModerationSanctionType = (typeof SANCTION_TYPES)[number];
type ModerationRestrictionScope = (typeof RESTRICTION_SCOPES)[number];
type ModerationReasonCode = (typeof REASON_CODES)[number];

/* ------------------------------------------------------------- şikâyetler */

export function ReportsView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const m = moderationCopy[locale];
  const messages = getMessages(locale);
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const reasons = useRowReasons();
  const [decisions, setDecisions] = useState<Record<string, ModerationAction>>({});

  const queue = useQueue<Report>(
    async (cursor) => {
      const page = await fetchReports({
        limit: 20,
        ...(cursor ? { cursor } : {}),
        ...(status ? { status } : {}),
      });
      return { items: page.reports, nextCursor: page.nextCursor };
    },
    t.error,
    { key: status, describeError: adminErrorDescriber(locale) },
  );

  // Üstlenen yönetici yalnız açık panelde gösterilir; ham kimlik yerine ad
  // çözülür ve liste başına istek yapılmaz.
  const openReport = (queue.items ?? []).find((item) => item.publicId === openId) ?? null;
  const { user: assignee } = useAdminUser(openReport?.assignedAdminUserId ?? null);
  const assigneeLabel = assignee
    ? `${assignee.firstName} ${assignee.lastName} (@${assignee.username})`
    : m.unassigned;

  function act(report: Report, action: 'assign' | 'resolve') {
    if (action === 'assign') {
      void queue.run(
        async () => {
          const assigned = await assignReport(report.publicId);
          queue.replace((item) => item.publicId === report.publicId, assigned);
        },
        () => {},
      );
      return;
    }
    const note = reasons.get(report.publicId).trim();
    void queue.run(
      () => resolveReport(report.publicId, decisions[report.publicId] ?? 'no_violation', note),
      () => {
        reasons.clear(report.publicId);
        setOpenId(null);
        // Kapatılan kayıt "açık" filtresinde artık görünmemeli.
        if (status === 'open' || status === 'reviewing') {
          queue.remove((item) => item.publicId === report.publicId);
        } else {
          void queue.refresh();
        }
      },
    );
  }

  return (
    <>
      <AdminFilterBar
        filters={[
          {
            id: 'status',
            label: t.statusFilter,
            value: status,
            options: statusOptions(REPORT_STATUSES, messages, t.allStatuses, t.unknownType),
            onChange: setStatus,
          },
        ]}
      />
      <QueueShell
        locale={locale}
        heading={t.recordsSection}
        forbidden={queue.forbidden}
        error={queue.error}
        items={queue.items}
        emptyTitle={status ? t.filterNoMatch : t.emptyQueue}
        onRetry={() => void queue.refresh()}
      >
        <ul className="ss-rows">
          {(queue.items ?? []).map((report) => {
            const closed = report.status === 'resolved' || report.status === 'dismissed';
            return (
              <li key={report.publicId}>
                <DetailDrawer
                  open={openId === report.publicId}
                  onOpenChange={(next) => setOpenId(next ? report.publicId : null)}
                  wide
                  title={`${messages.states[report.targetType] ?? t.unknownType} · ${
                    messages.states[report.reasonCode] ?? t.unknownReason
                  }`}
                  description={report.targetSummary ?? t.notProvided}
                  closeLabel={t.closeDetails}
                  trigger={
                    <DetailTrigger
                      aria-label={`${t.openDetails}: ${report.targetSummary ?? report.publicId}`}
                    >
                      <div className="ss-row__main">
                        <span className="ss-row__title">
                          <IconFlag size={16} />{' '}
                          {messages.states[report.targetType] ?? t.unknownType}
                        </span>
                        <span className="ss-row__meta ss-clamp-2">
                          {report.targetSummary ?? '—'} ·{' '}
                          {messages.states[report.reasonCode] ?? t.unknownReason}
                        </span>
                        <span className="ss-row__meta" suppressHydrationWarning>
                          {formatDateTime(report.createdAt, locale)}
                        </span>
                      </div>
                      <StatusBadge status={report.status} messages={messages} />
                    </DetailTrigger>
                  }
                  footer={
                    closed ? undefined : (
                      <DecisionBar
                        t={t}
                        busy={queue.busy}
                        reason={reasons.get(report.publicId)}
                        onReason={(value) => reasons.set(report.publicId, value)}
                        actions={
                          <>
                            <button
                              type="button"
                              className="ss-button ss-button--secondary ss-button--sm"
                              disabled={queue.busy}
                              onClick={() => act(report, 'assign')}
                            >
                              {t.assign}
                            </button>
                            <label className="ss-label">
                              {m.decisionAction}
                              <select
                                value={decisions[report.publicId] ?? 'no_violation'}
                                disabled={queue.busy}
                                onChange={(event) =>
                                  setDecisions((current) => ({
                                    ...current,
                                    [report.publicId]: event.target.value as ModerationAction,
                                  }))
                                }
                              >
                                {moderationActionsByTarget[report.targetType].map((action) => (
                                  <option key={action} value={action}>
                                    {m.actions[action]}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              className="ss-button ss-button--primary ss-button--sm"
                              disabled={queue.busy || !reasons.get(report.publicId).trim()}
                              onClick={() => act(report, 'resolve')}
                            >
                              <IconCheck size={16} />
                              {t.resolve}
                            </button>
                          </>
                        }
                      />
                    )
                  }
                >
                  <section>
                    <h3 className="adm-detail__title">{m.reportSection}</h3>
                    <DescriptionList>
                      <DescriptionItem label={m.target}>
                        <StatusTag tone="neutral" plain>
                          {messages.states[report.targetType] ?? report.targetType}
                        </StatusTag>{' '}
                        {report.targetSummary ?? t.notProvided}
                      </DescriptionItem>
                      <DescriptionItem label={m.reason}>
                        {messages.states[report.reasonCode] ?? report.reasonCode}
                      </DescriptionItem>
                      <DescriptionItem label={t.statusFilter}>
                        <StatusBadge status={report.status} messages={messages} />
                      </DescriptionItem>
                      <DescriptionItem label={t.submittedAt}>
                        <span suppressHydrationWarning>
                          {formatDateTime(report.createdAt, locale)}
                        </span>
                      </DescriptionItem>
                      <DescriptionItem label={m.assignedTo}>{assigneeLabel}</DescriptionItem>
                    </DescriptionList>
                  </section>

                  <section>
                    <h3 className="adm-detail__title">{m.reporterSection}</h3>
                    <p className="adm-detail__text">{report.reporterSummary ?? t.notProvided}</p>
                  </section>

                  <section>
                    <h3 className="adm-detail__title">{m.description}</h3>
                    <p className="adm-detail__text">{report.description ?? m.noDescription}</p>
                  </section>

                  <section>
                    <h3 className="adm-detail__title">{m.evidenceSection}</h3>
                    {openId === report.publicId ? (
                      <ReportContent publicId={report.publicId} locale={locale} />
                    ) : null}
                    {!closed && isMessageTarget(report.targetType) ? (
                      <InlineAlert>{m.removeMessageHint}</InlineAlert>
                    ) : null}
                  </section>

                  <section>
                    <h3 className="adm-detail__title">{m.resolutionSection}</h3>
                    {report.resolutionCode ? (
                      <DescriptionList>
                        <DescriptionItem label={m.resolutionCode}>
                          {messages.states[report.resolutionCode] ?? report.resolutionCode}
                        </DescriptionItem>
                        <DescriptionItem label={m.resolutionNote}>
                          {report.resolutionNote ?? t.notProvided}
                        </DescriptionItem>
                        <DescriptionItem label={m.resolvedAt}>
                          <span suppressHydrationWarning>
                            {formatDateTime(report.resolvedAt, locale)}
                          </span>
                        </DescriptionItem>
                      </DescriptionList>
                    ) : (
                      <p className="adm-detail__text">
                        {closed ? m.closedNotice : m.pendingNotice}
                      </p>
                    )}
                  </section>
                </DetailDrawer>
              </li>
            );
          })}
        </ul>
        {queue.nextCursor ? (
          <LoadMoreButton t={t} loading={queue.loadingMore} onClick={() => void queue.loadMore()} />
        ) : null}
      </QueueShell>
    </>
  );
}

/* ----------------------------------------------------------- yaptırımlar */

export function SanctionsView({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const m = moderationCopy[locale];
  const messages = getMessages(locale);
  const [openId, setOpenId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AdminUser[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [target, setTarget] = useState<AdminUser | null>(null);
  const [sanctionType, setSanctionType] = useState<ModerationSanctionType>('warning');
  const [scope, setScope] = useState<ModerationRestrictionScope | ''>('');
  const [reasonCode, setReasonCode] = useState<ModerationReasonCode>('other');
  const [note, setNote] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const reasons = useRowReasons();
  // Kalıcı kapatma yalnız süper yöneticiye açıktır; seçenek olarak sunulursa
  // yetkisi olmayan yönetici her denemede 403 alır.
  const isSuperAdmin = useIsSuperAdmin();
  const sanctionTypes = isSuperAdmin
    ? SANCTION_TYPES
    : SANCTION_TYPES.filter((value) => value !== 'permanent_closure');

  const queue = useQueue<Sanction>(
    async (cursor) => {
      const page = await fetchSanctions({ limit: 20, ...(cursor ? { cursor } : {}) });
      return { items: page.sanctions, nextCursor: page.nextCursor };
    },
    t.error,
    { describeError: adminErrorDescriber(locale) },
  );

  // Yaptırım kaydı yalnız kimlik taşır; panelde ad ve kullanıcı adı gösterilir.
  const openSanction = (queue.items ?? []).find((item) => item.publicId === openId) ?? null;
  const { user: sanctionTarget } = useAdminUser(openSanction?.targetUserId ?? null);
  const { user: sanctionIssuer } = useAdminUser(openSanction?.issuedByUserId ?? null);

  async function search() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setFormError(null);
    try {
      const page = await fetchAdminUsers({ q, limit: 8 });
      setResults(page.users);
    } catch {
      setFormError(t.error);
    } finally {
      setSearching(false);
    }
  }

  function resetForm() {
    setTarget(null);
    setQuery('');
    setResults(null);
    setSanctionType('warning');
    setScope('');
    setReasonCode('other');
    setNote('');
    setExpiresAt('');
    setFormError(null);
  }

  async function submit() {
    if (!target) {
      setFormError(m.targetRequired);
      return;
    }
    if (!note.trim()) {
      setFormError(m.noteRequired);
      return;
    }
    if (sanctionType === 'temporary_restriction' && !scope) {
      setFormError(m.scopeRequired);
      return;
    }
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      setFormError(m.expiryPast);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await createSanction({
        targetUserPublicId: target.publicId,
        sanctionType,
        restrictionScope: scope || null,
        reasonCode,
        adminNote: note.trim(),
        ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
      });
      resetForm();
      setFormOpen(false);
      setSaved(true);
      await queue.refresh();
    } catch (error) {
      setFormError(adminErrorText(locale, error, t.error));
    } finally {
      setSaving(false);
    }
  }

  function revoke(sanction: Sanction) {
    const reason = reasons.get(sanction.publicId).trim();
    if (!reason) {
      setRevokeError(t.reasonRequired);
      return;
    }
    setRevokeError(null);
    void queue.run(
      () => revokeSanction(sanction.publicId, reason),
      () => {
        reasons.clear(sanction.publicId);
        setOpenId(null);
        void queue.refresh();
      },
    );
  }

  return (
    <>
      <Panel>
        <PanelHead
          title={m.issueSanction}
          description={m.issueSanctionLead}
          actions={
            <button
              type="button"
              className="ss-button ss-button--secondary ss-button--sm"
              aria-expanded={formOpen}
              onClick={() => {
                setFormOpen((current) => !current);
                setSaved(false);
              }}
            >
              {formOpen ? m.cancelForm : m.issueSanction}
            </button>
          }
        />
        {saved ? (
          <PanelBody>
            <InlineAlert tone="success">{m.sanctionCreated}</InlineAlert>
          </PanelBody>
        ) : null}
        {formOpen ? (
          <PanelBody>
            {formError ? <InlineAlert>{formError}</InlineAlert> : null}

            {target ? (
              <div className="adm-sanction-target">
                <UserAvatar name={`${target.firstName} ${target.lastName}`} size="md" />
                <div className="adm-sanction-target__text">
                  <strong>
                    {target.firstName} {target.lastName}
                  </strong>
                  <span>@{target.username}</span>
                </div>
                <StatusBadge status={target.accountStatus} messages={messages} />
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  onClick={() => {
                    setTarget(null);
                    setResults(null);
                  }}
                >
                  {m.changeTarget}
                </button>
              </div>
            ) : (
              <div className="adm-sanction-search">
                <label className="ss-label">
                  <span>{m.targetSearch}</span>
                  <input
                    className="ss-control"
                    value={query}
                    placeholder={m.targetSearchPlaceholder}
                    suppressHydrationWarning
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void search();
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="ss-button ss-button--secondary ss-button--sm"
                  disabled={searching || !query.trim()}
                  onClick={() => void search()}
                >
                  <IconSearch size={16} />
                  {searching ? m.searching : m.searchAction}
                </button>
                {results ? (
                  results.length === 0 ? (
                    <p className="adm-detail__text">{m.noTargetResults}</p>
                  ) : (
                    <ul className="ss-rows">
                      {results.map((user) => (
                        <li key={user.publicId}>
                          <button
                            type="button"
                            className="adm-row-trigger"
                            onClick={() => {
                              setTarget(user);
                              setResults(null);
                            }}
                          >
                            <div className="adm-row-trigger__body">
                              <UserAvatar name={`${user.firstName} ${user.lastName}`} size="sm" />
                              <div className="user-row__body">
                                <span className="user-row__name">
                                  {user.firstName} {user.lastName}
                                </span>
                                <span className="user-row__handle">@{user.username}</span>
                              </div>
                              <StatusBadge status={user.accountStatus} messages={messages} />
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )
                ) : null}
              </div>
            )}

            <div className="adm-sanction-fields">
              <FilterSelect
                label={m.sanctionType}
                value={sanctionType}
                onChange={(value) => setSanctionType(value as ModerationSanctionType)}
                options={sanctionTypes.map((value) => ({
                  value,
                  label: messages.states[value] ?? value,
                }))}
              />
              <FilterSelect
                label={m.restrictionScope}
                value={scope}
                onChange={(value) => setScope(value as ModerationRestrictionScope | '')}
                options={[
                  { value: '', label: m.scopeNone },
                  ...RESTRICTION_SCOPES.map((value) => ({
                    value,
                    label: messages.states[value] ?? value,
                  })),
                ]}
              />
              <FilterSelect
                label={m.reasonCode}
                value={reasonCode}
                onChange={(value) => setReasonCode(value as ModerationReasonCode)}
                options={REASON_CODES.map((value) => ({
                  value,
                  label: messages.states[value] ?? value,
                }))}
              />
              <label className="ss-label">
                <span>{m.expiresAt}</span>
                <input
                  type="datetime-local"
                  className="ss-control"
                  value={expiresAt}
                  suppressHydrationWarning
                  onChange={(event) => setExpiresAt(event.target.value)}
                />
                <small className="ss-label__hint">{m.expiresAtHint}</small>
              </label>
            </div>

            <label className="ss-label">
              <span>{m.adminNote}</span>
              <textarea
                className="ss-control"
                rows={3}
                value={note}
                placeholder={m.adminNotePlaceholder}
                suppressHydrationWarning
                onChange={(event) => setNote(event.target.value)}
              />
            </label>

            <div className="ss-btn-row">
              <button
                type="button"
                className="ss-button ss-button--primary"
                disabled={saving}
                onClick={() => void submit()}
              >
                <IconBan size={16} />
                {m.createSanction}
              </button>
            </div>
          </PanelBody>
        ) : null}
      </Panel>

      <QueueShell
        locale={locale}
        heading={m.sanctionSection}
        forbidden={queue.forbidden}
        error={queue.error}
        items={queue.items}
        emptyTitle={t.emptyQueue}
        onRetry={() => void queue.refresh()}
      >
        <ul className="ss-rows">
          {(queue.items ?? []).map((sanction) => (
            <li key={sanction.publicId}>
              <DetailDrawer
                open={openId === sanction.publicId}
                onOpenChange={(next) => setOpenId(next ? sanction.publicId : null)}
                wide
                title={messages.states[sanction.sanctionType] ?? sanction.sanctionType}
                description={messages.states[sanction.reasonCode] ?? sanction.reasonCode}
                closeLabel={t.closeDetails}
                trigger={
                  <DetailTrigger
                    aria-label={`${t.openDetails}: ${
                      messages.states[sanction.sanctionType] ?? sanction.sanctionType
                    }`}
                  >
                    <div className="ss-row__main">
                      <span className="ss-row__title">
                        <IconBan size={16} />{' '}
                        {messages.states[sanction.sanctionType] ?? t.unknownType}
                        {sanction.restrictionScope
                          ? ` (${messages.states[sanction.restrictionScope] ?? t.unknownType})`
                          : ''}
                      </span>
                      <span className="ss-row__meta ss-clamp-2">
                        {messages.states[sanction.reasonCode] ?? t.unknownReason}
                        {sanction.adminNote ? ` · ${sanction.adminNote}` : ''}
                      </span>
                      <span className="ss-row__meta" suppressHydrationWarning>
                        {formatDateTime(sanction.startsAt, locale)} →{' '}
                        {sanction.expiresAt
                          ? formatDateTime(sanction.expiresAt, locale)
                          : m.noExpiry}
                      </span>
                    </div>
                    <StatusBadge status={sanction.status} messages={messages} />
                  </DetailTrigger>
                }
                footer={
                  sanction.status === 'active' ? (
                    <>
                      {revokeError ? <InlineAlert>{revokeError}</InlineAlert> : null}
                      {/* Kalıcı kapatmayı yalnız süper yönetici kaldırabilir. */}
                      {sanction.sanctionType === 'permanent_closure' && !isSuperAdmin ? (
                        <InlineAlert>{m.superAdminOnly}</InlineAlert>
                      ) : null}
                      <DecisionBar
                        t={t}
                        busy={queue.busy}
                        reason={reasons.get(sanction.publicId)}
                        onReason={(value) => reasons.set(sanction.publicId, value)}
                        actions={
                          <button
                            type="button"
                            className="ss-button ss-button--ghost ss-button--sm"
                            disabled={
                              queue.busy ||
                              (sanction.sanctionType === 'permanent_closure' && !isSuperAdmin)
                            }
                            onClick={() => revoke(sanction)}
                          >
                            {t.revoke}
                          </button>
                        }
                      />
                    </>
                  ) : undefined
                }
              >
                <section>
                  <h3 className="adm-detail__title">{m.sanctionSection}</h3>
                  <DescriptionList>
                    <DescriptionItem label={m.targetUser}>
                      {sanctionTarget ? (
                        <Link href={publicUserPath(locale, sanctionTarget.username)}>
                          {sanctionTarget.firstName} {sanctionTarget.lastName} (@
                          {sanctionTarget.username})
                        </Link>
                      ) : (
                        sanction.targetUserId
                      )}
                    </DescriptionItem>
                    <DescriptionItem label={m.sanctionType}>
                      {messages.states[sanction.sanctionType] ?? sanction.sanctionType}
                    </DescriptionItem>
                    <DescriptionItem label={m.restrictionScope}>
                      {sanction.restrictionScope
                        ? (messages.states[sanction.restrictionScope] ?? sanction.restrictionScope)
                        : m.scopeNone}
                    </DescriptionItem>
                    <DescriptionItem label={m.reasonCode}>
                      {messages.states[sanction.reasonCode] ?? sanction.reasonCode}
                    </DescriptionItem>
                    <DescriptionItem label={m.sanctionPeriod}>
                      <span suppressHydrationWarning>
                        {formatDateTime(sanction.startsAt, locale)} →{' '}
                        {sanction.expiresAt
                          ? formatDateTime(sanction.expiresAt, locale)
                          : m.noExpiry}
                      </span>
                    </DescriptionItem>
                    <DescriptionItem label={m.issuedBy}>
                      {sanctionIssuer
                        ? `${sanctionIssuer.firstName} ${sanctionIssuer.lastName}`
                        : sanction.issuedByUserId}
                    </DescriptionItem>
                    <DescriptionItem label={m.relatedReport}>
                      {sanction.relatedReportPublicId ?? t.notProvided}
                    </DescriptionItem>
                    <DescriptionItem label={t.statusFilter}>
                      <StatusBadge status={sanction.status} messages={messages} />
                    </DescriptionItem>
                  </DescriptionList>
                </section>
                <section>
                  <h3 className="adm-detail__title">{m.adminNote}</h3>
                  <p className="adm-detail__text">{sanction.adminNote}</p>
                  {sanction.status === 'active' ? (
                    <p className="adm-detail__text">{m.activeSanctionNotice}</p>
                  ) : (
                    <p className="adm-detail__text">{m.revokedNotice}</p>
                  )}
                </section>
              </DetailDrawer>
            </li>
          ))}
        </ul>
        {queue.nextCursor ? (
          <LoadMoreButton t={t} loading={queue.loadingMore} onClick={() => void queue.loadMore()} />
        ) : null}
      </QueueShell>
    </>
  );
}

function ReportContent({ publicId, locale }: { publicId: string; locale: Locale }) {
  const t = copy[locale];
  const m = moderationCopy[locale];
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    void fetchReport(publicId)
      .then((result) => {
        if (active) setReport(result);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [publicId, attempt]);
  const evidence = report?.evidence;
  const superAdmin = useIsSuperAdmin();
  const { user: author } = useAdminUser(
    evidence && 'messageAuthorId' in evidence ? evidence.messageAuthorId : null,
  );
  if (error)
    return (
      <InlineAlert>
        {t.error}{' '}
        <button
          type="button"
          className="ss-button ss-button--secondary"
          onClick={() => setAttempt((value) => value + 1)}
        >
          {getMessages(locale).shell.retry}
        </button>
      </InlineAlert>
    );
  if (!report) return <p role="status">{t.loading}</p>;
  if (!evidence && report.targetType === 'dm_message' && !superAdmin)
    return <p>Özel mesaj içeriğini yalnızca süper yönetici görebilir.</p>;
  if (!evidence) return <p>{m.noEvidence}</p>;
  if (evidence.type === 'review')
    return (
      <div className="adm-evidence">
        <p className="adm-detail__text">
          {m.snapshot} · {evidence.rating}/5 · {evidence.eventTitle}
          {evidence.businessName ? ` · ${evidence.businessName}` : ''}
        </p>
        <time dateTime={evidence.createdAt}>{formatDateTime(evidence.createdAt, locale)}</time>
        <blockquote className="adm-evidence__body">{evidence.body}</blockquote>
      </div>
    );
  if ('body' in evidence)
    return (
      <div className="adm-evidence">
        <p className="adm-detail__text">
          {evidence.source === 'snapshot' ? m.snapshot : m.currentContent}
        </p>
        <DescriptionList>
          <DescriptionItem label={m.evidenceAuthor}>
            {evidence.authorName ?? t.notProvided}
          </DescriptionItem>
          <DescriptionItem label={m.evidenceSentAt}>
            {formatDateTime(evidence.createdAt, locale)}
          </DescriptionItem>
        </DescriptionList>
        <blockquote className="adm-evidence__body">{evidence.body || m.imageOnly}</blockquote>
        <div className="adm-evidence__images">
          {evidence.images.map((item, index) => (
            <a key={item.id} href={item.url} target="_blank" rel="noreferrer">
              <img src={item.url} alt={`${m.evidenceImage} ${index + 1}`} loading="lazy" />
            </a>
          ))}
        </div>
      </div>
    );
  if ('messageText' in evidence)
    return (
      <div className="adm-evidence">
        <DescriptionList>
          <DescriptionItem label={m.evidenceAuthor}>
            {author
              ? `${author.firstName} ${author.lastName} (@${author.username})`
              : t.notProvided}
          </DescriptionItem>
          <DescriptionItem label={m.evidenceSentAt}>
            {formatDateTime(evidence.messageCreatedAt, locale)}
          </DescriptionItem>
        </DescriptionList>
        <blockquote className="adm-evidence__body" dir="auto">
          {evidence.messageText}
        </blockquote>
      </div>
    );
  return <p>{m.noEvidence}</p>;
}
