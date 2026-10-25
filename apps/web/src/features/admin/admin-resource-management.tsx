'use client';

import {
  eventStatusSchema,
  groupStatusSchema,
  type AdminEventUpdate,
  type AdminGroupUpdate,
  type Event,
  type Group,
} from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { GroupInterestFields, readAdminGroupInterests } from '../groups/group-interest-fields';
import { DetailDrawer, DetailTrigger } from '../../components/detail-drawer';
import { formatDateTime } from '../../components/format';
import { StatusBadge } from '../../components/status-badge';
import { DescriptionItem, DescriptionList, InlineAlert, PanelBody } from '../../components/ui';
import { eventPath, groupPath } from '../auth/routes';
import { getMessages, type Locale, type Messages } from '../locale';
import { AdminFilterBar, statusOptions } from './admin-filter-bar';
import { eventCategoryName, groupCategoryName } from './admin-labels';
import {
  AdminApiError,
  decideEvent,
  fetchAdminEvents,
  fetchAdminGroups,
  removeAdminGroup,
  reactivateAdminGroup,
  updateAdminEvent,
  updateAdminGroup,
} from './admin-api';
import { adminErrorText } from './admin-error';
import { LoadMoreButton, QueueShell, useQueue } from './admin-queue';

const copy = {
  tr: {
    records: 'Tüm kayıtlar',
    all: 'Tüm durumlar',
    status: 'Durum',
    openDetails: 'Ayrıntıları aç',
    close: 'Kapat',
    section: 'Kayıt bilgisi',
    name: 'Ad / başlık',
    description: 'Açıklama',
    category: 'Kategori',
    summary: 'Özet',
    agenda: 'Program',
    notes: 'Katılımcı notları',
    scope: 'Kapsam',
    organizer: 'Düzenleyen',
    venue: 'Mekân',
    address: 'Adres',
    startsAt: 'Başlangıç',
    endsAt: 'Bitiş',
    capacity: 'Kontenjan',
    members: 'Üye',
    posts: 'Gönderi',
    createdAt: 'Oluşturulma',
    submittedAt: 'Gönderim tarihi',
    rejectionReason: 'Ret gerekçesi',
    openPublicPage: 'Sayfayı aç',
    save: 'Kaydet',
    remove: 'Grubu kaldır (arşivle)',
    reactivate: 'Grubu yeniden aktif et',
    archived: 'Grup arşivdeyken içerik düzenlenemez. Yeniden aktif hale getirebilirsiniz.',
    reactivateWarning:
      'Grup yeniden aktif olacak ve bölgesindeki kullanıcılara tekrar görünecek. Gerekçe denetim kaydına eklenir.',
    cancelEvent: 'Etkinliği iptal et',
    confirm: 'Onayla',
    back: 'Vazgeç',
    reason: 'Gerekçe',
    loadMore: 'Daha fazla göster',
    loading: 'Yükleniyor…',
    empty: 'Kayıt bulunamadı.',
    error: 'İşlem tamamlanamadı.',
    forbidden: 'Bu kayda yönetim erişiminiz yok.',
    unknown: 'Bilinmeyen kayıt',
    readonly: 'Bu kayıt salt okunur; durumu değiştirilemez.',
    saved: 'İşlem kaydedildi.',
    warning: 'Bu işlem kaydın durumunu değiştirir. Gerekçe denetim kaydına eklenir.',
  },
  en: {
    records: 'All records',
    all: 'All statuses',
    status: 'Status',
    openDetails: 'Open details',
    close: 'Close',
    section: 'Record',
    name: 'Name / title',
    description: 'Description',
    category: 'Category',
    summary: 'Summary',
    agenda: 'Agenda',
    notes: 'Participant notes',
    scope: 'Scope',
    organizer: 'Organizer',
    venue: 'Venue',
    address: 'Address',
    startsAt: 'Starts at',
    endsAt: 'Ends at',
    capacity: 'Capacity',
    members: 'Members',
    posts: 'Posts',
    createdAt: 'Created at',
    submittedAt: 'Submitted at',
    rejectionReason: 'Rejection reason',
    openPublicPage: 'Open page',
    save: 'Save',
    remove: 'Remove group (archive)',
    reactivate: 'Reactivate group',
    archived: 'Archived group content cannot be edited. You can reactivate the group.',
    reactivateWarning:
      'The group will become active and visible in its region again. The reason is recorded in the audit log.',
    cancelEvent: 'Cancel event',
    confirm: 'Confirm',
    back: 'Back',
    reason: 'Reason',
    loadMore: 'Show more',
    loading: 'Loading…',
    empty: 'No records found.',
    error: 'Action could not be completed.',
    forbidden: 'You cannot manage this resource.',
    unknown: 'Unknown record',
    readonly: 'This record is read-only; its status cannot be changed.',
    saved: 'Changes saved.',
    warning: 'This changes the record status. The reason is recorded in the audit log.',
  },
  de: {
    records: 'Alle Einträge',
    all: 'Alle Status',
    status: 'Status',
    openDetails: 'Details öffnen',
    close: 'Schließen',
    section: 'Eintrag',
    name: 'Name / Titel',
    description: 'Beschreibung',
    category: 'Kategorie',
    summary: 'Zusammenfassung',
    agenda: 'Programm',
    notes: 'Teilnehmerhinweise',
    scope: 'Umfang',
    organizer: 'Veranstalter',
    venue: 'Ort',
    address: 'Adresse',
    startsAt: 'Beginn',
    endsAt: 'Ende',
    capacity: 'Kapazität',
    members: 'Mitglieder',
    posts: 'Beiträge',
    createdAt: 'Erstellt am',
    submittedAt: 'Eingereicht am',
    rejectionReason: 'Ablehnungsgrund',
    openPublicPage: 'Seite öffnen',
    save: 'Speichern',
    remove: 'Gruppe entfernen (archivieren)',
    reactivate: 'Gruppe reaktivieren',
    archived:
      'Archivierte Gruppeninhalte sind schreibgeschützt. Du kannst die Gruppe reaktivieren.',
    reactivateWarning:
      'Die Gruppe wird wieder aktiv und in ihrer Region sichtbar. Die Begründung wird im Audit-Protokoll gespeichert.',
    cancelEvent: 'Veranstaltung absagen',
    confirm: 'Bestätigen',
    back: 'Zurück',
    reason: 'Begründung',
    loadMore: 'Mehr anzeigen',
    loading: 'Wird geladen…',
    empty: 'Keine Einträge gefunden.',
    error: 'Aktion fehlgeschlagen.',
    forbidden: 'Keine Verwaltungsberechtigung für diesen Eintrag.',
    unknown: 'Unbekannter Eintrag',
    readonly: 'Dieser Eintrag ist schreibgeschützt; der Status kann nicht geändert werden.',
    saved: 'Änderungen gespeichert.',
    warning: 'Dies ändert den Status. Die Begründung wird im Audit-Protokoll gespeichert.',
  },
} as const;

type Resource = Group | Event;
type ResourceUpdate = AdminGroupUpdate | AdminEventUpdate;

const isEvent = (item: Resource): item is Event => 'title' in item;

const titleOf = (item: Resource) => (isEvent(item) ? item.title : item.name);

const categoryName = (item: Resource, locale: Locale, messages: Messages) =>
  isEvent(item)
    ? eventCategoryName(locale, item.category)
    : groupCategoryName(messages, item.category);

/**
 * Durumu gereği artık düzenlenemeyen kayıtlar. Etkinlikte bitiş saati geçmiş
 * olmak da kilit sayılır; geçmiş bir etkinliğin metni değiştirilemez.
 */
const readOnly = (item: Resource) =>
  isEvent(item)
    ? ['completed', 'cancelled', 'suspended'].includes(item.status) ||
      new Date(item.endsAt).getTime() <= Date.now()
    : ['archived', 'suspended'].includes(item.status);

export function AdminResourceManagement({
  kind,
  locale,
}: {
  kind: 'groups' | 'events';
  locale: Locale;
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [status, setStatus] = useState('');
  const [reviewRequired, setReviewRequired] = useState(false);
  useEffect(() => {
    if (kind === 'groups')
      setReviewRequired(
        new URLSearchParams(window.location.search).get('reviewRequired') === 'true',
      );
  }, [kind]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [saved, setSaved] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const errorText = (cause: unknown) =>
    cause instanceof AdminApiError && cause.status === 403
      ? t.forbidden
      : adminErrorText(locale, cause, t.error);

  const queue = useQueue<Resource>(
    async (cursor) => {
      const query = { limit: 20, ...(cursor ? { cursor } : {}) };
      if (kind === 'groups') {
        const result = await fetchAdminGroups({
          ...query,
          ...(status ? { status: groupStatusSchema.parse(status) } : {}),
          ...(reviewRequired ? { reviewRequired: true } : {}),
        });
        return { items: result.groups, nextCursor: result.nextCursor };
      }
      const result = await fetchAdminEvents({
        ...query,
        ...(status ? { status: eventStatusSchema.parse(status) } : {}),
      });
      return { items: result.events, nextCursor: result.nextCursor };
    },
    t.error,
    { key: `${status}:${reviewRequired}`, describeError: errorText },
  );

  const items = queue.items ?? [];
  const open = items.find((item) => item.publicId === openId) ?? null;
  const confirmTarget = items.find((item) => item.publicId === confirmId) ?? null;
  const reactivating =
    confirmTarget && !isEvent(confirmTarget) && confirmTarget.status === 'archived';
  const locked = open ? readOnly(open) : false;
  const formId = `admin-resource-${kind}`;

  /**
   * `after` verilmezse liste sunucudan tazelenir (düzenleme yolu); verilirse
   * çağıran listeyi kendisi günceller (satır düşürme yolu).
   */
  async function apply(action: () => Promise<Resource>, after?: () => void) {
    setFormError('');
    setSaved(false);
    let failed = false;
    await queue.run(action, after, (cause) => {
      failed = true;
      setFormError(errorText(cause));
    });
    if (!failed) setSaved(true);
  }

  return (
    <>
      {/* Yetki yoksa filtre de gösterilmez; listeyi süzemeyen bir denetim
          yalnız kafa karıştırır. */}
      {queue.forbidden ? null : (
        <AdminFilterBar
          filters={[
            {
              id: 'status',
              label: t.status,
              value: status,
              options: statusOptions(
                kind === 'groups' ? groupStatusSchema.options : eventStatusSchema.options,
                messages,
                t.all,
                t.unknown,
              ),
              onChange: (value) => {
                setSaved(false);
                setStatus(value);
              },
            },
          ]}
        />
      )}
      {kind === 'groups' && !queue.forbidden ? (
        <label className="ss-check">
          <input
            type="checkbox"
            checked={reviewRequired}
            onChange={(event) => setReviewRequired(event.target.checked)}
          />
          {locale === 'tr'
            ? 'İlgi eşleştirmesi inceleme bekleyenler'
            : locale === 'en'
              ? 'Awaiting interest review'
              : 'Offene Interessenprüfung'}
        </label>
      ) : null}
      {saved && !queue.forbidden ? (
        <PanelBody>
          <InlineAlert tone="success">{t.saved}</InlineAlert>
        </PanelBody>
      ) : null}
      <QueueShell
        locale={locale}
        heading={t.records}
        forbidden={queue.forbidden}
        error={queue.error}
        items={queue.items}
        emptyTitle={t.empty}
        onRetry={() => void queue.refresh()}
      >
        <ul className="ss-rows">
          {items.map((item) => (
            <li key={item.publicId}>
              <DetailDrawer
                open={openId === item.publicId}
                onOpenChange={(value) => {
                  setFormError('');
                  setSaved(false);
                  setOpenId(value ? item.publicId : null);
                }}
                wide
                title={titleOf(item)}
                description={categoryName(item, locale, messages)}
                closeLabel={t.close}
                trigger={
                  <DetailTrigger
                    aria-label={`${t.openDetails}: ${titleOf(item)}`}
                    onClick={() => {
                      setFormError('');
                      setSaved(false);
                    }}
                  >
                    <span className="adm-resource-row">
                      <span className="adm-resource-row__title">{titleOf(item)}</span>
                      <span className="adm-resource-row__meta">
                        {categoryName(item, locale, messages)}
                      </span>
                    </span>
                    <StatusBadge status={item.status} messages={messages} />
                  </DetailTrigger>
                }
                footer={
                  <>
                    {/* Kilitli kayıtta eylemler gizlenmez, devre dışı bırakılır;
                        yönetici neyin neden yapılamadığını görebilmelidir. */}
                    {locked ? (
                      <p className="ss-caption">
                        {!isEvent(item) && item.status === 'archived' ? t.archived : t.readonly}
                      </p>
                    ) : null}
                    {formError ? <InlineAlert>{formError}</InlineAlert> : null}
                    <div className="ss-btn-row">
                      <button
                        type="submit"
                        form={formId}
                        className="ss-button ss-button--primary"
                        disabled={locked || queue.busy}
                      >
                        {t.save}
                      </button>
                      {!isEvent(item) && item.status === 'archived' ? (
                        <button
                          type="button"
                          className="ss-button ss-button--primary"
                          disabled={queue.busy}
                          onClick={() => {
                            setFormError('');
                            setConfirmId(item.publicId);
                          }}
                        >
                          {t.reactivate}
                        </button>
                      ) : null}
                      {!locked && (!isEvent(item) || item.status === 'published') ? (
                        <button
                          type="button"
                          className="ss-button ss-button--danger"
                          disabled={queue.busy}
                          onClick={() => {
                            setFormError('');
                            setConfirmId(item.publicId);
                          }}
                        >
                          {isEvent(item) ? t.cancelEvent : t.remove}
                        </button>
                      ) : null}
                    </div>
                  </>
                }
              >
                <ResourceDetail
                  item={item}
                  locale={locale}
                  t={t}
                  formId={formId}
                  disabled={locked || queue.busy}
                  onSubmit={(input) =>
                    void apply(() =>
                      isEvent(item)
                        ? updateAdminEvent(item.publicId, input as AdminEventUpdate)
                        : updateAdminGroup(item.publicId, input as AdminGroupUpdate),
                    )
                  }
                />
              </DetailDrawer>
            </li>
          ))}
        </ul>
        {queue.nextCursor ? (
          <LoadMoreButton t={t} loading={queue.loadingMore} onClick={() => void queue.loadMore()} />
        ) : null}
      </QueueShell>
      {confirmTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(value) => {
            if (!queue.busy && !value) setConfirmId(null);
          }}
          title={isEvent(confirmTarget) ? t.cancelEvent : reactivating ? t.reactivate : t.remove}
          description={reactivating ? t.reactivateWarning : t.warning}
          reason={{ label: t.reason, required: true }}
          confirmLabel={t.confirm}
          cancelLabel={t.back}
          danger={!reactivating}
          pending={queue.busy}
          error={formError}
          onConfirm={(reason) => {
            const target = confirmTarget;
            void apply(
              async () => {
                const updated = isEvent(target)
                  ? decideEvent(target.publicId, 'cancel', reason)
                  : reactivating
                    ? reactivateAdminGroup(target.publicId, reason ?? '')
                    : removeAdminGroup(target.publicId, reason ?? '');
                const result = await updated;
                if (reactivating && (!status || status === result.status))
                  queue.replace((entry) => entry.publicId === target.publicId, result);
                return result;
              },
              () => {
                if (!reactivating || (status && status !== 'active'))
                  queue.remove((entry) => entry.publicId === target.publicId);
                setConfirmId(null);
                setOpenId(null);
              },
            );
          }}
        />
      ) : null}
    </>
  );
}

function ResourceDetail({
  item,
  locale,
  t,
  formId,
  disabled,
  onSubmit,
}: {
  item: Resource;
  locale: Locale;
  t: (typeof copy)[Locale];
  formId: string;
  disabled: boolean;
  onSubmit: (input: ResourceUpdate) => void;
}) {
  const messages = getMessages(locale);
  // Pozitif bir tür koruması negatif dalı daraltmaz; grup alanları için ayrı
  // bir daraltma gerekir.
  const event = isEvent(item) ? item : null;
  const group = isEvent(item) ? null : item;
  return (
    <div className="ss-stack">
      <DescriptionList>
        <DescriptionItem label={t.status}>
          <StatusBadge status={item.status} messages={messages} />
        </DescriptionItem>
        <DescriptionItem label={t.category}>{categoryName(item, locale, messages)}</DescriptionItem>
        {event ? (
          <>
            <DescriptionItem label={t.organizer}>{event.organizer.displayName}</DescriptionItem>
            <DescriptionItem label={t.scope}>
              {messages.states[event.scope] ?? event.scope}
            </DescriptionItem>
            <DescriptionItem label={t.startsAt}>
              {formatDateTime(event.startsAt, locale)}
            </DescriptionItem>
            <DescriptionItem label={t.endsAt}>
              {formatDateTime(event.endsAt, locale)}
            </DescriptionItem>
            <DescriptionItem label={t.capacity}>
              {`${event.confirmedCount} / ${event.capacity}`}
            </DescriptionItem>
            <DescriptionItem label={t.venue}>{event.venueName ?? '—'}</DescriptionItem>
            <DescriptionItem label={t.address}>{event.addressText ?? '—'}</DescriptionItem>
          </>
        ) : group ? (
          <>
            <DescriptionItem label={t.scope}>
              {messages.states[group.scope] ?? group.scope}
            </DescriptionItem>
            <DescriptionItem label={t.members}>{group.memberCount}</DescriptionItem>
            <DescriptionItem label={t.posts}>{group.postCount}</DescriptionItem>
            <DescriptionItem label={t.createdAt}>
              {formatDateTime(group.createdAt, locale)}
            </DescriptionItem>
          </>
        ) : null}
        {item.submittedAt ? (
          <DescriptionItem label={t.submittedAt}>
            {formatDateTime(item.submittedAt, locale)}
          </DescriptionItem>
        ) : null}
        {item.rejectionReason ? (
          <DescriptionItem label={t.rejectionReason}>{item.rejectionReason}</DescriptionItem>
        ) : null}
      </DescriptionList>
      <p className="adm-detail__text">{item.description}</p>
      <a
        className="adm-detail__link"
        href={event ? eventPath(locale, event.slug) : groupPath(locale, item.slug)}
      >
        {t.openPublicPage}
      </a>
      <form
        id={formId}
        className="ss-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (disabled) return;
          const form = new FormData(e.currentTarget);
          const text = (key: string) => String(form.get(key) ?? '').trim();
          const common = {
            description: text('description'),
            categorySlug: text('categorySlug'),
          };
          onSubmit(
            event
              ? {
                  ...common,
                  title: text('name'),
                  summary: text('summary') || null,
                  agendaText: text('agendaText') || null,
                  participantNotes: text('participantNotes') || null,
                }
              : {
                  description: text('description'),
                  name: text('name'),
                  ...readAdminGroupInterests(form),
                },
          );
        }}
      >
        <h3 className="adm-detail__title">{t.section}</h3>
        <label className="ss-label">
          {t.name}
          <input
            className="ss-control"
            name="name"
            required
            minLength={3}
            maxLength={event ? 160 : 120}
            defaultValue={titleOf(item)}
            disabled={disabled}
          />
        </label>
        <label className="ss-label">
          {t.description}
          <textarea
            className="ss-control"
            name="description"
            required
            minLength={10}
            maxLength={event ? 2000 : 1000}
            defaultValue={item.description}
            disabled={disabled}
          />
        </label>
        {event ? (
          <label className="ss-label">
            {t.category}
            <input
              className="ss-control"
              name="categorySlug"
              required
              maxLength={80}
              defaultValue={item.category.slug}
              disabled={disabled}
            />
          </label>
        ) : (
          <fieldset disabled={disabled}>
            <GroupInterestFields locale={locale} group={item as Group} admin />
          </fieldset>
        )}
        {event ? (
          <>
            <label className="ss-label">
              {t.summary}
              <textarea
                className="ss-control"
                name="summary"
                maxLength={280}
                defaultValue={event.summary ?? ''}
                disabled={disabled}
              />
            </label>
            <label className="ss-label">
              {t.agenda}
              <textarea
                className="ss-control"
                name="agendaText"
                maxLength={4000}
                defaultValue={event.agendaText ?? ''}
                disabled={disabled}
              />
            </label>
            <label className="ss-label">
              {t.notes}
              <textarea
                className="ss-control"
                name="participantNotes"
                maxLength={2000}
                defaultValue={event.participantNotes ?? ''}
                disabled={disabled}
              />
            </label>
          </>
        ) : null}
      </form>
    </div>
  );
}
