'use client';

import type {
  Event,
  Group,
  LocationChangeRequestStatus,
  OrganizationDocument,
  OrganizationDocumentType,
  OrganizationManage,
  OrganizationType,
} from '@sosyospark/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DetailDrawer, DetailTrigger } from '../../components/detail-drawer';
import { formatDateTime, formatFileSize } from '../../components/format';
import { IconCalendar, IconCheck, IconClose, IconEdit, IconMapPin } from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  DescriptionItem,
  DescriptionList,
  InlineAlert,
  LoadingBlock,
  StatusTag,
  UserAvatar,
} from '../../components/ui';
import { eventPath, groupPath, organizationPath, publicUserPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { BusinessLocationQueue } from './business-location-queue';
import { approvalsCopy } from './admin-approvals-copy';
import { copy } from './admin-copy';
import { adminErrorDescriber, adminErrorText } from './admin-error';
import { AdminFilterBar, statusOptions } from './admin-filter-bar';
import { eventCategoryName, groupCategoryName } from './admin-labels';
import {
  DecisionBar,
  LoadMoreButton,
  QueueShell,
  useAdminUser,
  useQueue,
  useRowReasons,
} from './admin-queue';
import {
  decideEvent,
  decideGroup,
  decideLocationChangeRequest,
  decideOrganization,
  fetchLocationChangeRequests,
  fetchOrganizationDocuments,
  fetchPendingEvents,
  fetchPendingGroups,
  fetchPendingOrganizations,
  fetchActiveOrganizations,
  organizationDocumentContentUrl,
  reviewOrganizationDocument,
  type ApprovalDecision,
} from './admin-api';

/*
 * Onay kuyrukları.
 *
 * Ortak desen: satırın tamamı bir `DetailTrigger`'dır, kaydın ayrıntısı sağdan
 * açılan `DetailDrawer`'da görünür ve karar düğmeleri panelin altbilgisine
 * sabitlenir. Böylece liste yerinde kalır, karar verilen kayıt düşer ve sayfa
 * başına dönmek yüklenmiş diğer sayfaları kaybettirmez.
 */

type LocationChange = Awaited<ReturnType<typeof fetchLocationChangeRequests>>[number];

/* ------------------------------------------------- konum değişikliği talepleri */

export function LocationChangeQueue({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const c = approvalsCopy[locale];
  const messages = getMessages(locale);
  const [status, setStatus] = useState<LocationChangeRequestStatus | ''>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const reasons = useRowReasons();

  const queue = useQueue<LocationChange>(
    async () => ({
      items: await fetchLocationChangeRequests(status || undefined),
      nextCursor: null,
    }),
    t.error,
    { key: status, describeError: adminErrorDescriber(locale) },
  );

  const active = (queue.items ?? []).find((item) => item.id === openId) ?? null;
  const activeUserId = active?.userId ?? null;

  // Talep kaydı yalnız kullanıcı kimliğini taşır; karar için hesabın durumu,
  // açık şikâyetleri ve aktif yaptırımları ayrıca çekilir.
  const { user: profile, failed: profileFailed } = useAdminUser(activeUserId);

  function decide(request: LocationChange, decision: 'approve' | 'reject') {
    const reason = reasons.get(request.id).trim();
    if (decision === 'reject' && !reason) {
      setFormError(t.reasonRequired);
      return;
    }
    setFormError(null);
    void queue.run(
      () =>
        decideLocationChangeRequest(
          request.id,
          decision,
          decision === 'reject' ? reason : undefined,
        ),
      () => {
        reasons.clear(request.id);
        queue.remove((item) => item.id === request.id);
        setOpenId(null);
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
            options: statusOptions(
              ['pending', 'approved', 'rejected', 'cancelled'],
              messages,
              t.allStatuses,
              t.unknownType,
            ),
            onChange: (value) => setStatus(value as LocationChangeRequestStatus | ''),
          },
        ]}
      />
      <QueueShell
        locale={locale}
        heading={status === '' || status === 'pending' ? t.pendingSection : t.recordsSection}
        forbidden={queue.forbidden}
        error={queue.error}
        items={queue.items}
        emptyTitle={status ? t.filterNoMatch : t.emptyQueue}
        onRetry={() => void queue.refresh()}
      >
        <ul className="ss-rows">
          {(queue.items ?? []).map((request) => (
            <li key={request.id}>
              <DetailDrawer
                open={openId === request.id}
                onOpenChange={(next) => {
                  setOpenId(next ? request.id : null);
                  if (!next) setFormError(null);
                }}
                wide
                title={request.displayName}
                description={`@${request.username}`}
                closeLabel={t.closeDetails}
                trigger={
                  <DetailTrigger aria-label={`${t.openDetails}: ${request.displayName}`}>
                    <div className="user-row">
                      <UserAvatar name={request.displayName} size="md" />
                      <div className="user-row__body">
                        <span className="user-row__name">{request.displayName}</span>
                        <span className="user-row__handle">@{request.username}</span>
                        <span className="user-row__meta">
                          <IconMapPin size={14} /> {request.current.provinceName} /{' '}
                          {request.current.districtName} → {request.requested.provinceName} /{' '}
                          {request.requested.districtName}
                        </span>
                        <span className="user-row__meta" suppressHydrationWarning>
                          {formatDateTime(request.createdAt, locale)}
                        </span>
                      </div>
                    </div>
                    <StatusBadge status={request.status} messages={messages} />
                  </DetailTrigger>
                }
                footer={
                  request.status === 'pending' ? (
                    <>
                      {formError ? <InlineAlert>{formError}</InlineAlert> : null}
                      <DecisionBar
                        t={t}
                        busy={queue.busy}
                        reason={reasons.get(request.id)}
                        onReason={(value) => reasons.set(request.id, value)}
                        actions={
                          <>
                            <button
                              type="button"
                              className="ss-button ss-button--primary ss-button--sm"
                              disabled={queue.busy}
                              onClick={() => decide(request, 'approve')}
                            >
                              <IconCheck size={16} />
                              {t.approve}
                            </button>
                            <button
                              type="button"
                              className="ss-button ss-button--ghost ss-button--sm"
                              disabled={queue.busy}
                              onClick={() => decide(request, 'reject')}
                            >
                              <IconClose size={16} />
                              {t.reject}
                            </button>
                          </>
                        }
                      />
                    </>
                  ) : undefined
                }
              >
                <section>
                  <h3 className="adm-detail__title">{c.profileSection}</h3>
                  {profileFailed ? (
                    <InlineAlert>{c.profileUnavailable}</InlineAlert>
                  ) : !profile ? (
                    <LoadingBlock label={t.loading} inline={false} />
                  ) : (
                    <DescriptionList>
                      <DescriptionItem label={c.requester}>
                        <Link href={publicUserPath(locale, profile.username)}>
                          {profile.firstName} {profile.lastName}
                        </Link>{' '}
                        <span className="ss-muted">@{profile.username}</span>
                      </DescriptionItem>
                      <DescriptionItem label={c.accountStatus}>
                        <StatusBadge status={profile.accountStatus} messages={messages} />
                      </DescriptionItem>
                      <DescriptionItem label={c.memberSince}>
                        <span suppressHydrationWarning>
                          {formatDateTime(profile.createdAt, locale)}
                        </span>
                      </DescriptionItem>
                      <DescriptionItem label={c.premiumMember}>
                        {profile.premium.isPremium ? t.premium : c.standardMember}
                      </DescriptionItem>
                      <DescriptionItem label={c.openReports}>
                        {profile.reportSummary.open}
                      </DescriptionItem>
                      <DescriptionItem label={c.activeSanctions}>
                        {profile.activeSanctions.length === 0
                          ? c.noActiveSanctions
                          : profile.activeSanctions
                              .map(
                                (sanction) =>
                                  messages.states[sanction.sanctionType] ?? sanction.sanctionType,
                              )
                              .join(', ')}
                      </DescriptionItem>
                    </DescriptionList>
                  )}
                </section>

                <section>
                  <h3 className="adm-detail__title">{c.requestSection}</h3>
                  <DescriptionList>
                    <DescriptionItem label={t.currentLocation}>
                      {request.current.provinceName} / {request.current.districtName}
                    </DescriptionItem>
                    <DescriptionItem label={t.requestedLocation}>
                      {request.requested.provinceName} / {request.requested.districtName}
                    </DescriptionItem>
                    <DescriptionItem label={t.requestedAt}>
                      <span suppressHydrationWarning>
                        {formatDateTime(request.createdAt, locale)}
                      </span>
                    </DescriptionItem>
                    <DescriptionItem label={c.reviewedAt}>
                      <span suppressHydrationWarning>
                        {formatDateTime(request.reviewedAt, locale)}
                      </span>
                    </DescriptionItem>
                    <DescriptionItem label={t.rejectionReason}>
                      {request.rejectionReason ?? t.notProvided}
                    </DescriptionItem>
                  </DescriptionList>
                </section>
              </DetailDrawer>
            </li>
          ))}
        </ul>
      </QueueShell>
    </>
  );
}

/* ------------------------------------------------------- kuruluş başvuruları */

/**
 * Arka ucun onay ön koşulu: işletmede vergi levhası, diğer türlerde resmî
 * yetki belgesi kabul edilmiş olmalı (`requiredAcceptedDocumentExists`).
 * Arayüz bu kuralı yalnızca önceden uyarır; zorunlu uygulama arka uçtadır.
 */
function requiredDocumentType(type: OrganizationType): OrganizationDocumentType {
  return type === 'business' ? 'tax_certificate' : 'official_authorization';
}

function documentTone(status: OrganizationDocument['status']) {
  if (status === 'accepted') return 'success' as const;
  if (status === 'rejected') return 'danger' as const;
  if (status === 'superseded') return 'neutral' as const;
  return 'warning' as const;
}

export function OrganizationQueue({
  locale,
  type,
}: {
  locale: Locale;
  type?: 'business' | 'institution';
}) {
  const c = approvalsCopy[locale];
  const t = copy[locale];
  const [status, setStatus] = useState<'pending_approval' | 'active' | 'locations'>(
    'pending_approval',
  );
  return (
    <>
      <AdminFilterBar
        filters={[
          {
            id: 'organization-status',
            label: c.organizationStatus,
            value: status,
            options: [
              { value: 'pending_approval', label: t.pendingSection },
              { value: 'active', label: c.activeOrganizations },
              ...(type !== 'institution'
                ? [{ value: 'locations', label: 'İşletme konum talepleri' }]
                : []),
            ],
            onChange: (value) =>
              setStatus(value === 'active' || value === 'locations' ? value : 'pending_approval'),
          },
        ]}
      />
      {status === 'locations' ? (
        <BusinessLocationQueue />
      ) : (
        <OrganizationStatusQueue
          key={`${type ?? 'all'}:${status}`}
          locale={locale}
          status={status}
          {...(type ? { type } : {})}
        />
      )}
    </>
  );
}

function OrganizationStatusQueue({
  locale,
  type,
  status,
}: {
  locale: Locale;
  type?: 'business' | 'institution';
  status: 'pending_approval' | 'active';
}) {
  const t = copy[locale];
  const c = approvalsCopy[locale];
  const messages = getMessages(locale);
  const [openId, setOpenId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [documents, setDocuments] = useState<OrganizationDocument[] | null>(null);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const reasons = useRowReasons();

  const queue = useQueue<OrganizationManage>(
    async (cursor) => {
      const page = await (
        status === 'active' ? fetchActiveOrganizations : fetchPendingOrganizations
      )({
        limit: 20,
        ...(cursor ? { cursor } : {}),
        ...(type ? { type } : {}),
      });
      return { items: page.organizations, nextCursor: page.nextCursor };
    },
    t.error,
    { describeError: adminErrorDescriber(locale) },
  );

  const openOrganization = (queue.items ?? []).find((item) => item.publicId === openId) ?? null;
  const requiredDocument = openOrganization ? requiredDocumentType(openOrganization.type) : null;
  const requiredAccepted =
    documents?.some(
      (document) => document.documentType === requiredDocument && document.status === 'accepted',
    ) ?? false;
  // Belgeler yüklenene kadar onay engellenmez; kararı arka uç zaten doğrular.
  const approveBlocked = documents !== null && !requiredAccepted;

  const loadDocuments = useCallback(
    async (organizationPublicId: string) => fetchOrganizationDocuments(organizationPublicId),
    [],
  );

  // Drawer açıldığında belgeler çekilir; onay ön koşulu buradan görünür olur.
  useEffect(() => {
    if (!openId) {
      setDocuments(null);
      setDocumentsError(null);
      return;
    }
    let cancelled = false;
    setDocuments(null);
    setDocumentsError(null);
    void (async () => {
      try {
        const found = await loadDocuments(openId);
        if (!cancelled) setDocuments(found);
      } catch (cause) {
        if (!cancelled) setDocumentsError(adminErrorText(locale, cause, t.error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadDocuments, locale, openId, t.error]);

  function review(
    organization: OrganizationManage,
    document: OrganizationDocument,
    action: 'accept' | 'reject',
  ) {
    const reason = reasons.get(organization.publicId).trim();
    if (action === 'reject' && !reason) {
      setDocumentsError(c.documentRejectReasonRequired);
      return;
    }
    setDocumentsError(null);
    void queue.run(
      () =>
        reviewOrganizationDocument(
          document.publicId,
          action,
          action === 'reject' ? reason : undefined,
        ),
      async () => {
        setDocuments(await fetchOrganizationDocuments(organization.publicId));
      },
      (cause) => setDocumentsError(adminErrorText(locale, cause, t.error)),
    );
  }

  function decide(
    organization: OrganizationManage,
    decision: ApprovalDecision | 'suspend' | 'close',
  ) {
    const reason = reasons.get(organization.publicId).trim();
    // Diğer kararlar için gerekçe zorunludur.
    if (decision !== 'approve' && !reason) {
      setFormError(t.reasonRequired);
      return;
    }
    if (decision === 'approve' && approveBlocked) {
      setFormError(c.requiredDocumentMissing);
      return;
    }
    setFormError(null);
    void queue.run(
      () =>
        decideOrganization(
          organization.publicId,
          decision,
          decision === 'approve' ? undefined : reason,
        ),
      () => {
        reasons.clear(organization.publicId);
        queue.remove((item) => item.publicId === organization.publicId);
        setOpenId(null);
      },
    );
  }

  return (
    <QueueShell
      locale={locale}
      heading={status === 'active' ? c.activeOrganizations : t.pendingSection}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((organization) => {
          const primary = organization.profiles[0] ?? null;
          return (
            <li key={organization.publicId}>
              <DetailDrawer
                open={openId === organization.publicId}
                onOpenChange={(next) => {
                  setOpenId(next ? organization.publicId : null);
                  if (!next) setFormError(null);
                }}
                wide
                title={organization.legalName}
                description={
                  primary
                    ? `${messages.states[organization.type] ?? organization.type} · ${primary.displayName}`
                    : (messages.states[organization.type] ?? organization.type)
                }
                closeLabel={t.closeDetails}
                trigger={
                  <DetailTrigger aria-label={`${t.openDetails}: ${organization.legalName}`}>
                    <div className="ss-row__main">
                      <span className="ss-row__title">{organization.legalName}</span>
                      <span className="ss-row__meta">
                        <StatusTag tone="neutral" plain>
                          {messages.states[organization.type] ?? organization.type}
                        </StatusTag>{' '}
                        {primary ? primary.displayName : t.notProvided}
                        {' · '}
                        <span suppressHydrationWarning>
                          {formatDateTime(organization.submittedAt, locale)}
                        </span>
                      </span>
                    </div>
                    <StatusBadge status={organization.status} messages={messages} />
                  </DetailTrigger>
                }
                footer={
                  <>
                    {formError ? <InlineAlert>{formError}</InlineAlert> : null}
                    {/* Onay, kabul edilmiş bir zorunlu belgeye bağlıdır; engel
                        düğmeye basıldıktan sonra değil, öncesinde görünmelidir. */}
                    {organization.status === 'pending_approval' && !formError && approveBlocked ? (
                      <InlineAlert>{c.requiredDocumentMissing}</InlineAlert>
                    ) : null}
                    <DecisionBar
                      t={t}
                      busy={queue.busy}
                      reason={reasons.get(organization.publicId)}
                      onReason={(value) => reasons.set(organization.publicId, value)}
                      actions={
                        organization.status === 'active' ? (
                          <>
                            <button
                              type="button"
                              className="ss-button ss-button--secondary ss-button--sm"
                              disabled={queue.busy}
                              onClick={() => decide(organization, 'suspend')}
                            >
                              {t.suspend}
                            </button>
                            <button
                              type="button"
                              className="ss-button ss-button--ghost ss-button--sm"
                              disabled={queue.busy}
                              onClick={() => decide(organization, 'close')}
                            >
                              {c.closeOrganization}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="ss-button ss-button--primary ss-button--sm"
                              disabled={queue.busy || approveBlocked}
                              onClick={() => decide(organization, 'approve')}
                            >
                              <IconCheck size={16} />
                              {t.approve}
                            </button>
                            <button
                              type="button"
                              className="ss-button ss-button--secondary ss-button--sm"
                              disabled={queue.busy}
                              onClick={() => decide(organization, 'request-changes')}
                            >
                              <IconEdit size={16} />
                              {t.requestChanges}
                            </button>
                            <button
                              type="button"
                              className="ss-button ss-button--ghost ss-button--sm"
                              disabled={queue.busy}
                              onClick={() => decide(organization, 'reject')}
                            >
                              <IconClose size={16} />
                              {t.reject}
                            </button>
                          </>
                        )
                      }
                    />
                  </>
                }
              >
                <section>
                  <h3 className="adm-detail__title">{c.applicationSection}</h3>
                  {organization.profiles[0]?.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      className="adm-application-logo"
                      src={`/api/v1/admin/organizations/${organization.publicId}/logo`}
                      alt={organization.profiles[0].displayName}
                      width={96}
                      height={96}
                    />
                  ) : null}
                  <DescriptionList>
                    <DescriptionItem label={c.legalName}>{organization.legalName}</DescriptionItem>
                    <DescriptionItem label={c.registrationNumber}>
                      {organization.registrationNumber ?? t.notProvided}
                    </DescriptionItem>
                    <DescriptionItem label={t.submittedAt}>
                      <span suppressHydrationWarning>
                        {organization.submittedAt
                          ? formatDateTime(organization.submittedAt, locale)
                          : t.dateNotRecorded}
                      </span>
                    </DescriptionItem>
                    <DescriptionItem label={t.decidedAt}>
                      <span suppressHydrationWarning>
                        {organization.decidedAt ||
                        (organization.status === 'active' && organization.approvedAt)
                          ? formatDateTime(
                              organization.decidedAt ?? organization.approvedAt,
                              locale,
                            )
                          : organization.status === 'pending_approval'
                            ? t.decisionPending
                            : t.dateNotRecorded}
                      </span>
                    </DescriptionItem>
                    <DescriptionItem label={t.rejectionReason}>
                      {organization.rejectionReason ?? t.notProvided}
                    </DescriptionItem>
                  </DescriptionList>
                </section>

                {organization.profiles.map((profile) => (
                  <section key={profile.publicId}>
                    <h3 className="adm-detail__title">
                      {c.organizationProfiles} · {profile.displayName}
                    </h3>
                    <DescriptionList>
                      <DescriptionItem label={c.profileAddress}>
                        {profile.addressText ?? t.notProvided}
                      </DescriptionItem>
                      <DescriptionItem label={c.profilePhone}>
                        {profile.publicPhone ?? t.notProvided}
                      </DescriptionItem>
                      <DescriptionItem label={c.profileEmail}>
                        {profile.publicEmail ?? t.notProvided}
                      </DescriptionItem>
                      <DescriptionItem label={c.profileWebsite}>
                        {profile.websiteUrl ? (
                          <a href={profile.websiteUrl} target="_blank" rel="noreferrer noopener">
                            {profile.websiteUrl}
                          </a>
                        ) : (
                          t.notProvided
                        )}
                      </DescriptionItem>
                      <DescriptionItem label={c.profileFollowers}>
                        {profile.followerCount}
                      </DescriptionItem>
                      <DescriptionItem label={c.amenities}>
                        {profile.amenities.length === 0
                          ? c.noAmenities
                          : profile.amenities.map((amenity) => amenity.slug).join(', ')}
                      </DescriptionItem>
                    </DescriptionList>
                    {profile.description ? (
                      <p className="adm-detail__text">{profile.description}</p>
                    ) : null}
                    {profile.openingHours ? (
                      <DescriptionList>
                        {profile.openingHours.days.map((day) => (
                          <DescriptionItem
                            key={day.weekday}
                            label={c.weekdays[day.weekday - 1] ?? String(day.weekday)}
                          >
                            {day.closed || !day.open || !day.close
                              ? c.closed
                              : `${day.open} – ${day.close}`}
                          </DescriptionItem>
                        ))}
                      </DescriptionList>
                    ) : null}
                    <p>
                      <Link
                        className="adm-detail__link"
                        href={organizationPath(locale, profile.slug)}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {c.openProfilePage}
                      </Link>
                    </p>
                  </section>
                ))}

                <section>
                  <h3 className="adm-detail__title">{c.documentsSection}</h3>
                  {documentsError ? <InlineAlert>{documentsError}</InlineAlert> : null}
                  {documents === null && !documentsError ? (
                    <p className="adm-detail__text">{t.loading}</p>
                  ) : documents?.length === 0 ? (
                    <p className="adm-detail__text">{c.documentsEmpty}</p>
                  ) : (
                    <ul className="adm-documents">
                      {(documents ?? []).map((document) => {
                        const isRequired = document.documentType === requiredDocument;
                        return (
                          <li key={document.publicId} className="adm-documents__item">
                            <div className="adm-documents__head">
                              <span className="adm-documents__name">
                                {c.documentTypes[document.documentType]}
                                {isRequired ? (
                                  <StatusTag tone="info" plain>
                                    {c.documentRequired}
                                  </StatusTag>
                                ) : null}
                              </span>
                              <StatusTag tone={documentTone(document.status)}>
                                {c.documentStatuses[document.status]}
                              </StatusTag>
                            </div>
                            <p className="adm-documents__meta">
                              {document.mimeType} · {formatFileSize(document.sizeBytes)} ·{' '}
                              <span suppressHydrationWarning>
                                {formatDateTime(document.createdAt, locale)}
                              </span>
                            </p>
                            {document.rejectionReason ? (
                              <p className="adm-detail__text">{document.rejectionReason}</p>
                            ) : null}
                            <div className="ss-btn-row">
                              <a
                                className="ss-button ss-button--secondary ss-button--sm"
                                href={organizationDocumentContentUrl(document.publicId)}
                                target="_blank"
                                rel="noreferrer noopener"
                              >
                                {c.documentOpen}
                              </a>
                              <button
                                type="button"
                                className="ss-button ss-button--primary ss-button--sm"
                                disabled={queue.busy || document.status === 'accepted'}
                                onClick={() => review(organization, document, 'accept')}
                              >
                                {c.documentAccept}
                              </button>
                              <button
                                type="button"
                                className="ss-button ss-button--ghost ss-button--sm"
                                disabled={queue.busy || document.status === 'rejected'}
                                onClick={() => review(organization, document, 'reject')}
                              >
                                {c.documentReject}
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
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
  );
}

/* -------------------------------------------------------------- gruplar */

export function GroupQueue({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const c = approvalsCopy[locale];
  const messages = getMessages(locale);
  const [openId, setOpenId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const reasons = useRowReasons();

  const queue = useQueue<Group>((cursor) => fetchPendingGroups(cursor), t.error, {
    describeError: adminErrorDescriber(locale),
  });

  function decide(group: Group, decision: ApprovalDecision) {
    const reason = reasons.get(group.publicId).trim();
    if (decision !== 'approve' && !reason) {
      setFormError(t.reasonRequired);
      return;
    }
    setFormError(null);
    void queue.run(
      () => decideGroup(group.publicId, decision, decision === 'approve' ? undefined : reason),
      () => {
        reasons.clear(group.publicId);
        queue.remove((item) => item.publicId === group.publicId);
        setOpenId(null);
      },
    );
  }

  return (
    <QueueShell
      locale={locale}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((group) => (
          <li key={group.publicId}>
            <DetailDrawer
              open={openId === group.publicId}
              onOpenChange={(next) => {
                setOpenId(next ? group.publicId : null);
                if (!next) setFormError(null);
              }}
              wide
              title={group.name}
              description={`${group.memberCount} ${c.groupMembers}`}
              closeLabel={t.closeDetails}
              trigger={
                <DetailTrigger aria-label={`${t.openDetails}: ${group.name}`}>
                  <div className="ss-row__main">
                    <span className="ss-row__title">{group.name}</span>
                    <span className="ss-row__meta ss-clamp-2">{group.description}</span>
                  </div>
                  <StatusBadge status={group.status} messages={messages} />
                </DetailTrigger>
              }
              footer={
                <>
                  {formError ? <InlineAlert>{formError}</InlineAlert> : null}
                  <DecisionBar
                    t={t}
                    busy={queue.busy}
                    reason={reasons.get(group.publicId)}
                    onReason={(value) => reasons.set(group.publicId, value)}
                    actions={
                      <>
                        <button
                          type="button"
                          className="ss-button ss-button--primary ss-button--sm"
                          disabled={queue.busy}
                          onClick={() => decide(group, 'approve')}
                        >
                          <IconCheck size={16} />
                          {t.approve}
                        </button>
                        <button
                          type="button"
                          className="ss-button ss-button--secondary ss-button--sm"
                          disabled={queue.busy}
                          onClick={() => decide(group, 'request-changes')}
                        >
                          <IconEdit size={16} />
                          {t.requestChanges}
                        </button>
                        <button
                          type="button"
                          className="ss-button ss-button--ghost ss-button--sm"
                          disabled={queue.busy}
                          onClick={() => decide(group, 'reject')}
                        >
                          <IconClose size={16} />
                          {t.reject}
                        </button>
                      </>
                    }
                  />
                </>
              }
            >
              <section>
                <h3 className="adm-detail__title">{c.groupSection}</h3>
                <DescriptionList>
                  <DescriptionItem label={c.groupCategory}>
                    {groupCategoryName(messages, group.category)}
                  </DescriptionItem>
                  <DescriptionItem label={c.groupScope}>
                    {messages.states[group.scope] ?? group.scope}
                  </DescriptionItem>
                  <DescriptionItem label={c.groupMembers}>{group.memberCount}</DescriptionItem>
                  <DescriptionItem label={c.groupPosts}>{group.postCount}</DescriptionItem>
                  <DescriptionItem label={c.groupCreatedAt}>
                    <span suppressHydrationWarning>{formatDateTime(group.createdAt, locale)}</span>
                  </DescriptionItem>
                  <DescriptionItem label={t.submittedAt}>
                    <span suppressHydrationWarning>
                      {formatDateTime(group.submittedAt, locale)}
                    </span>
                  </DescriptionItem>
                  <DescriptionItem label={c.groupSpokespersons}>
                    {group.spokespersons.length === 0
                      ? c.noSpokespersons
                      : group.spokespersons.map((person) => person.displayName).join(', ')}
                  </DescriptionItem>
                  <DescriptionItem label={t.rejectionReason}>
                    {group.rejectionReason ?? t.notProvided}
                  </DescriptionItem>
                </DescriptionList>
              </section>
              <section>
                <h3 className="adm-detail__title">{c.groupDescription}</h3>
                <p className="adm-detail__text">{group.description}</p>
                <p>
                  <Link
                    className="adm-detail__link"
                    href={groupPath(locale, group.slug)}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {c.openGroupPage}
                  </Link>
                </p>
              </section>
            </DetailDrawer>
          </li>
        ))}
      </ul>
      {queue.nextCursor ? (
        <LoadMoreButton t={t} loading={queue.loadingMore} onClick={() => void queue.loadMore()} />
      ) : null}
    </QueueShell>
  );
}

/* ------------------------------------------------------------- etkinlikler */

export function EventQueue({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const c = approvalsCopy[locale];
  const messages = getMessages(locale);
  const [openId, setOpenId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const reasons = useRowReasons();

  const queue = useQueue<Event>((cursor) => fetchPendingEvents(cursor), t.error, {
    describeError: adminErrorDescriber(locale),
  });

  function decide(event: Event, decision: ApprovalDecision) {
    if (decision !== 'reject' && new Date(event.endsAt).getTime() <= Date.now()) {
      setFormError(c.expiredPendingEvent);
      return;
    }
    const reason = reasons.get(event.publicId).trim();
    if (decision !== 'approve' && !reason) {
      setFormError(t.reasonRequired);
      return;
    }
    setFormError(null);
    void queue.run(
      () => decideEvent(event.publicId, decision, decision === 'approve' ? undefined : reason),
      () => {
        reasons.clear(event.publicId);
        queue.remove((item) => item.publicId === event.publicId);
        setOpenId(null);
      },
    );
  }

  return (
    <QueueShell
      locale={locale}
      forbidden={queue.forbidden}
      error={queue.error}
      items={queue.items}
      emptyTitle={t.emptyQueue}
      onRetry={() => void queue.refresh()}
    >
      <ul className="ss-rows">
        {(queue.items ?? []).map((event) => (
          <li key={event.publicId}>
            <DetailDrawer
              open={openId === event.publicId}
              onOpenChange={(next) => {
                setOpenId(next ? event.publicId : null);
                if (!next) setFormError(null);
              }}
              wide
              title={event.title}
              description={event.organizer.displayName}
              closeLabel={t.closeDetails}
              trigger={
                <DetailTrigger aria-label={`${t.openDetails}: ${event.title}`}>
                  <div className="ss-row__main">
                    <span className="ss-row__title">{event.title}</span>
                    <span className="ss-row__meta" suppressHydrationWarning>
                      <IconCalendar size={14} /> {formatDateTime(event.startsAt, locale)} ·{' '}
                      {event.venueName ?? c.noVenue} · {event.organizer.displayName}
                    </span>
                  </div>
                  <StatusBadge status={event.status} messages={messages} />
                </DetailTrigger>
              }
              footer={
                <>
                  {formError ? <InlineAlert>{formError}</InlineAlert> : null}
                  {new Date(event.endsAt).getTime() <= Date.now() ? (
                    <InlineAlert>{c.expiredPendingEvent}</InlineAlert>
                  ) : null}
                  <DecisionBar
                    t={t}
                    busy={queue.busy}
                    reason={reasons.get(event.publicId)}
                    onReason={(value) => reasons.set(event.publicId, value)}
                    actions={
                      <>
                        <button
                          type="button"
                          className="ss-button ss-button--primary ss-button--sm"
                          disabled={queue.busy || new Date(event.endsAt).getTime() <= Date.now()}
                          onClick={() => decide(event, 'approve')}
                        >
                          <IconCheck size={16} />
                          {t.approve}
                        </button>
                        <button
                          type="button"
                          className="ss-button ss-button--secondary ss-button--sm"
                          disabled={queue.busy || new Date(event.endsAt).getTime() <= Date.now()}
                          onClick={() => decide(event, 'request-changes')}
                        >
                          <IconEdit size={16} />
                          {t.requestChanges}
                        </button>
                        <button
                          type="button"
                          className="ss-button ss-button--ghost ss-button--sm"
                          disabled={queue.busy}
                          onClick={() => decide(event, 'reject')}
                        >
                          <IconClose size={16} />
                          {t.reject}
                        </button>
                      </>
                    }
                  />
                </>
              }
            >
              <section>
                <h3 className="adm-detail__title">{c.eventSection}</h3>
                <DescriptionList>
                  <DescriptionItem label={c.eventOrganizer}>
                    {event.organizer.displayName}
                  </DescriptionItem>
                  <DescriptionItem label={c.eventType}>
                    {messages.states[event.eventType] ?? event.eventType}
                  </DescriptionItem>
                  <DescriptionItem label={c.eventScope}>
                    {messages.states[event.scope] ?? event.scope}
                  </DescriptionItem>
                  <DescriptionItem label={c.eventHostingMode}>
                    {messages.states[event.hostingMode] ?? event.hostingMode}
                  </DescriptionItem>
                  <DescriptionItem label={c.eventCategory}>
                    {eventCategoryName(locale, event.category)}
                  </DescriptionItem>
                  <DescriptionItem label={c.eventStartsAt}>
                    <span suppressHydrationWarning>{formatDateTime(event.startsAt, locale)}</span>
                  </DescriptionItem>
                  <DescriptionItem label={c.eventEndsAt}>
                    <span suppressHydrationWarning>{formatDateTime(event.endsAt, locale)}</span>
                  </DescriptionItem>
                  <DescriptionItem label={c.eventDeadline}>
                    <span suppressHydrationWarning>
                      {formatDateTime(event.registrationDeadline, locale)}
                    </span>
                  </DescriptionItem>
                  <DescriptionItem label={t.submittedAt}>
                    <span suppressHydrationWarning>
                      {formatDateTime(event.submittedAt, locale)}
                    </span>
                  </DescriptionItem>
                  <DescriptionItem label={t.rejectionReason}>
                    {event.rejectionReason ?? t.notProvided}
                  </DescriptionItem>
                </DescriptionList>
              </section>

              <section>
                <h3 className="adm-detail__title">{c.eventLocation}</h3>
                <DescriptionList>
                  <DescriptionItem label={c.eventVenue}>
                    {event.venueName ?? c.noVenue}
                  </DescriptionItem>
                  <DescriptionItem label={c.eventAddress}>
                    {event.addressText ?? t.notProvided}
                  </DescriptionItem>
                  <DescriptionItem label={c.eventCapacity}>
                    {event.capacity} · {c.eventConfirmed}: {event.confirmedCount} ·{' '}
                    {c.eventWaitlist}: {event.waitlistCount}
                  </DescriptionItem>
                </DescriptionList>
              </section>

              <section>
                <h3 className="adm-detail__title">{c.eventDescription}</h3>
                <p className="adm-detail__text">{event.description}</p>
                <p>
                  <Link
                    className="adm-detail__link"
                    href={eventPath(locale, event.slug)}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {c.openEventPage}
                  </Link>
                </p>
              </section>
            </DetailDrawer>
          </li>
        ))}
      </ul>
      {queue.nextCursor ? (
        <LoadMoreButton t={t} loading={queue.loadingMore} onClick={() => void queue.loadMore()} />
      ) : null}
    </QueueShell>
  );
}
