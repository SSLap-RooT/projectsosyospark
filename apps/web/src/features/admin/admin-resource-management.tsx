'use client';

import {
  eventStatusSchema,
  groupStatusSchema,
  type Event,
  type Group,
} from '@sosyospark/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { StatusBadge } from '../../components/status-badge';
import {
  EmptyBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import {
  AdminApiError,
  fetchAdminGroups,
  fetchAdminGroup,
  updateAdminGroup,
  removeAdminGroup,
  fetchAdminEvents,
  fetchAdminEvent,
  updateAdminEvent,
  decideEvent,
} from './admin-api';

const copy = {
  tr: {
    groups: 'Tüm gruplar',
    events: 'Tüm etkinlikler',
    all: 'Tüm durumlar',
    status: 'Durum',
    detail: 'Detay / düzenle',
    close: 'Detayı kapat',
    name: 'Ad / başlık',
    description: 'Açıklama',
    category: 'Kategori',
    summary: 'Özet',
    agenda: 'Program',
    notes: 'Katılımcı notları',
    save: 'Kaydet',
    remove: 'Grubu kaldır (arşivle)',
    cancelEvent: 'Etkinliği iptal et',
    confirm: 'Onayla',
    cancel: 'Vazgeç',
    reason: 'Gerekçe',
    more: 'Daha fazla',
    retry: 'Yenile',
    empty: 'Kayıt bulunamadı.',
    error: 'İşlem tamamlanamadı.',
    forbidden: 'Bu kayda yönetim erişiminiz yok.',
    readonly: 'Bu kayıt salt okunur.',
    saved: 'İşlem kaydedildi.',
    warning: 'Bu işlem kaydın durumunu değiştirir. Gerekçe denetim kaydına eklenir.',
    listedGroups: 'grup listelendi',
    listedEvents: 'etkinlik listelendi',
  },
  en: {
    groups: 'All groups',
    events: 'All events',
    all: 'All statuses',
    status: 'Status',
    detail: 'Details / edit',
    close: 'Close details',
    name: 'Name / title',
    description: 'Description',
    category: 'Category',
    summary: 'Summary',
    agenda: 'Agenda',
    notes: 'Participant notes',
    save: 'Save',
    remove: 'Remove group (archive)',
    cancelEvent: 'Cancel event',
    confirm: 'Confirm',
    cancel: 'Back',
    reason: 'Reason',
    more: 'Load more',
    retry: 'Refresh',
    empty: 'No records found.',
    error: 'Action could not be completed.',
    forbidden: 'You cannot manage this resource.',
    readonly: 'This record is read-only.',
    saved: 'Changes saved.',
    warning: 'This changes the record status. The reason is recorded in the audit log.',
    listedGroups: 'groups listed',
    listedEvents: 'events listed',
  },
  de: {
    groups: 'Alle Gruppen',
    events: 'Alle Veranstaltungen',
    all: 'Alle Status',
    status: 'Status',
    detail: 'Details / bearbeiten',
    close: 'Details schließen',
    name: 'Name / Titel',
    description: 'Beschreibung',
    category: 'Kategorie',
    summary: 'Zusammenfassung',
    agenda: 'Programm',
    notes: 'Teilnehmerhinweise',
    save: 'Speichern',
    remove: 'Gruppe entfernen (archivieren)',
    cancelEvent: 'Veranstaltung absagen',
    confirm: 'Bestätigen',
    cancel: 'Zurück',
    reason: 'Begründung',
    more: 'Mehr laden',
    retry: 'Aktualisieren',
    empty: 'Keine Einträge gefunden.',
    error: 'Aktion fehlgeschlagen.',
    forbidden: 'Keine Verwaltungsberechtigung für diesen Eintrag.',
    readonly: 'Dieser Eintrag ist schreibgeschützt.',
    saved: 'Änderungen gespeichert.',
    warning: 'Dies ändert den Status. Die Begründung wird im Audit-Protokoll gespeichert.',
    listedGroups: 'Gruppen gelistet',
    listedEvents: 'Veranstaltungen gelistet',
  },
};
type Resource = Group | Event;
const isEvent = (item: Resource): item is Event => 'title' in item;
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
  const [items, setItems] = useState<Resource[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [detail, setDetail] = useState<Resource | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const generation = useRef(0);
  const errorText = useCallback(
    (cause: unknown) =>
      cause instanceof AdminApiError && cause.status === 403 ? t.forbidden : t.error,
    [t],
  );

  const load = useCallback(
    async (next?: string) => {
      const request = ++generation.current;
      setBusy(true);
      setError('');
      try {
        const query = { limit: 20, ...(next ? { cursor: next } : {}) };
        const result =
          kind === 'groups'
            ? await fetchAdminGroups({
                ...query,
                ...(status ? { status: groupStatusSchema.parse(status) } : {}),
              })
            : await fetchAdminEvents({
                ...query,
                ...(status ? { status: eventStatusSchema.parse(status) } : {}),
              });
        if (request !== generation.current) return;
        const rows = 'groups' in result ? result.groups : result.events;
        setItems((previous) => (next ? [...previous, ...rows] : rows));
        setCursor(result.nextCursor);
      } catch (cause) {
        if (request === generation.current) {
          setError(errorText(cause));
          setItems([]);
          setCursor(null);
        }
      } finally {
        if (request === generation.current) setBusy(false);
      }
    },
    [kind, status, errorText],
  );

  useEffect(() => {
    setDetail(null);
    setConfirm(false);
    setItems([]);
    setCursor(null);
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  async function open(publicId: string) {
    setBusy(true);
    setError('');
    setSaved(false);
    setDetail(null);
    setConfirm(false);
    try {
      setDetail(
        kind === 'groups' ? await fetchAdminGroup(publicId) : await fetchAdminEvent(publicId),
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function mutate(action: () => Promise<Resource>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const updated = await action();
      setDetail(updated);
      setConfirm(false);
      setSaved(true);
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const locked = detail ? readOnly(detail) : false;
  return (
    <Panel aria-busy={busy}>
      <PanelHead title={t[kind]} />
      <PanelBody className="ss-stack">
        <div className="ss-btn-row">
          <label className="ss-label">
            {t.status}
            <select
              className="ss-control"
              value={status}
              disabled={busy}
              onChange={(e) => {
                setSaved(false);
                setStatus(e.target.value);
              }}
            >
              <option value="">{t.all}</option>
              {(kind === 'groups' ? groupStatusSchema.options : eventStatusSchema.options).map(
                (value) => (
                  <option key={value} value={value}>
                    {messages.states[value] ?? value}
                  </option>
                ),
              )}
            </select>
          </label>
          <button
            className="ss-button ss-button--secondary"
            disabled={busy}
            onClick={() => void load()}
          >
            {t.retry}
          </button>
        </div>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        {saved ? <InlineAlert tone="success">{t.saved}</InlineAlert> : null}
        {busy ? <RowSkeleton /> : null}
        {!busy && !error && !items.length ? <EmptyBlock title={t.empty} /> : null}
        {items.length > 0 ? (
          <p className="ss-caption">
            {items.length} {kind === 'groups' ? t.listedGroups : t.listedEvents}
          </p>
        ) : null}
        <ul className="ss-rows">
          {items.map((item) => (
            <li key={item.publicId} className="adm-case">
              <div className="adm-case__head">
                <strong>{isEvent(item) ? item.title : item.name}</strong>
                <StatusBadge status={item.status} messages={messages} />
              </div>
              <button
                className="ss-button ss-button--secondary"
                disabled={busy}
                onClick={() => void open(item.publicId)}
              >
                {t.detail}
              </button>
            </li>
          ))}
        </ul>
        {cursor ? (
          <button
            className="ss-button ss-button--secondary"
            disabled={busy}
            onClick={() => void load(cursor)}
          >
            {t.more}
          </button>
        ) : null}
        {detail ? (
          <section className="ss-stack" aria-label={t.detail}>
            <div className="ss-btn-row">
              <StatusBadge status={detail.status} messages={messages} />
              <button
                className="ss-button ss-button--ghost"
                disabled={busy}
                onClick={() => setDetail(null)}
              >
                {t.close}
              </button>
            </div>
            {locked ? <p role="status">{t.readonly}</p> : null}
            <form
              key={`${detail.publicId}:${detail.status}`}
              className="ss-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (locked || busy) return;
                const form = new FormData(e.currentTarget);
                const text = (key: string) => String(form.get(key) ?? '').trim();
                const common = {
                  description: text('description'),
                  categorySlug: text('categorySlug'),
                };
                void mutate(() =>
                  isEvent(detail)
                    ? updateAdminEvent(detail.publicId, {
                        ...common,
                        title: text('name'),
                        summary: text('summary') || null,
                        agendaText: text('agendaText') || null,
                        participantNotes: text('participantNotes') || null,
                      })
                    : updateAdminGroup(detail.publicId, { ...common, name: text('name') }),
                );
              }}
            >
              <label className="ss-label">
                {t.name}
                <input
                  className="ss-control"
                  name="name"
                  required
                  minLength={3}
                  maxLength={isEvent(detail) ? 160 : 120}
                  defaultValue={isEvent(detail) ? detail.title : detail.name}
                  disabled={locked || busy}
                />
              </label>
              <label className="ss-label">
                {t.description}
                <textarea
                  className="ss-control"
                  name="description"
                  required
                  minLength={10}
                  maxLength={isEvent(detail) ? 2000 : 1000}
                  defaultValue={detail.description}
                  disabled={locked || busy}
                />
              </label>
              <label className="ss-label">
                {t.category}
                <input
                  className="ss-control"
                  name="categorySlug"
                  required
                  maxLength={80}
                  defaultValue={detail.category.slug}
                  disabled={locked || busy}
                />
              </label>
              {isEvent(detail) ? (
                <>
                  <label className="ss-label">
                    {t.summary}
                    <textarea
                      className="ss-control"
                      name="summary"
                      maxLength={280}
                      defaultValue={detail.summary ?? ''}
                      disabled={locked || busy}
                    />
                  </label>
                  <label className="ss-label">
                    {t.agenda}
                    <textarea
                      className="ss-control"
                      name="agendaText"
                      maxLength={4000}
                      defaultValue={detail.agendaText ?? ''}
                      disabled={locked || busy}
                    />
                  </label>
                  <label className="ss-label">
                    {t.notes}
                    <textarea
                      className="ss-control"
                      name="participantNotes"
                      maxLength={2000}
                      defaultValue={detail.participantNotes ?? ''}
                      disabled={locked || busy}
                    />
                  </label>
                </>
              ) : null}
              <button className="ss-button ss-button--primary" disabled={locked || busy}>
                {t.save}
              </button>
            </form>
            {(!isEvent(detail) || detail.status === 'published') && !locked ? (
              <button
                className="ss-button ss-button--danger"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setConfirm(true);
                }}
              >
                {isEvent(detail) ? t.cancelEvent : t.remove}
              </button>
            ) : null}
            {confirm ? (
              <ConfirmDialog
                open
                onOpenChange={(value) => {
                  if (!busy) setConfirm(value);
                }}
                title={isEvent(detail) ? t.cancelEvent : t.remove}
                description={t.warning}
                reason={{ label: t.reason, required: true }}
                confirmLabel={t.confirm}
                cancelLabel={t.cancel}
                danger
                pending={busy}
                error={error}
                onConfirm={(reason) =>
                  mutate(() =>
                    isEvent(detail)
                      ? decideEvent(detail.publicId, 'cancel', reason)
                      : removeAdminGroup(detail.publicId, reason ?? ''),
                  )
                }
              />
            ) : null}
          </section>
        ) : null}
      </PanelBody>
    </Panel>
  );
}
