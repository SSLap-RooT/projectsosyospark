'use client';

import { AdminSecurity, outcome as describeStatus } from './admin-security';
import type { District, Province } from '@sosyospark/contracts';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { formatDateTime } from '../../components/format';
import {
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  Metric,
  MetricRow,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { listDistricts, listProvinces } from '../auth/api';
import type { Locale } from '../locale';
import { AdminApiError, fetchAudit } from './admin-api';
import {
  AuditSnapshot,
  auditActionTitle,
  resourceTitle,
  readableValue,
} from './admin-audit-presentation';

const copy = {
  tr: {
    title: 'Ayrıntılı denetim kaydı',
    regional: 'Bölgesel yönetici takibi',
    lead: 'Kararları, yönetim işlemlerini ve sonuçlarını kişi, bölge ve tarih üzerinden inceleyin.',
    search: 'Kişi, işlem veya gerekçe ara',
    role: 'Yönetici rolü',
    all: 'Tümü',
    province: 'İl',
    district: 'İlçe',
    from: 'Başlangıç',
    to: 'Bitiş',
    result: 'Sonuç',
    source: 'Kayıt türü',
    apply: 'Filtrele',
    reset: 'Temizle',
    more: 'Daha fazla yükle',
    details: 'İşlem ayrıntıları',
    before: 'Önce',
    after: 'Sonra',
    reason: 'Gerekçe',
    target: 'İlgili kayıt',
    reads: 'Görüntüleme işlemlerini de göster',
    person: 'Yalnız bu kişiyi izle',
    clearPerson: 'Kişi filtresini kaldır',
    empty: 'Bu filtrelerle kayıt bulunamadı.',
    error: 'Denetim kayıtları yüklenemedi.',
    historical:
      'Eski kayıtlarda o tarihte kaydedilmeyen rol veya değişiklik ayrıntıları bulunmayabilir. Özel mesaj, parola ve hassas belge içerikleri gösterilmez.',
    missing: 'Bu işlem için önce/sonra ayrıntısı kaydedilmemiş.',
    unknown: 'Kimlik bilgisi mevcut değil',
    page: 'Bu sayfadaki kayıtlar',
    success: 'Başarılı',
    denied: 'Reddedilen / geçersiz',
    errorState: 'Hata',
    started: 'Sonuç kaydı bekleniyor',
    recorded: 'Kaydedilmiş işlem',
    audit: 'İşlem kararı',
    request: 'Yönetim isteği',
    finance: 'Finans denetimi',
    super_admin: 'Süper yönetici',
    province_admin: 'İl yöneticisi',
    district_admin: 'İlçe yöneticisi',
    method: 'İşlem sonucu',
    duration: 'Süre',
    changes: 'Değişen alanlar',
    actorId: 'İşlemi yapan',
  },
  en: {
    title: 'Detailed audit log',
    regional: 'Regional manager activity',
    lead: 'Review decisions, management operations and outcomes by person, region and date.',
    search: 'Search person, action or reason',
    role: 'Manager role',
    all: 'All',
    province: 'Province',
    district: 'District',
    from: 'From',
    to: 'To',
    result: 'Outcome',
    source: 'Record type',
    apply: 'Filter',
    reset: 'Reset',
    more: 'Load more',
    details: 'Operation details',
    before: 'Before',
    after: 'After',
    reason: 'Reason',
    target: 'Related record',
    reads: 'Include viewing operations',
    person: 'Follow this person',
    clearPerson: 'Clear person filter',
    empty: 'No records match these filters.',
    error: 'Audit records could not be loaded.',
    historical:
      'Older records may lack role or change details that were not recorded at the time. Private messages, passwords and sensitive documents are excluded.',
    missing: 'Before/after details were not recorded for this operation.',
    unknown: 'Identity unavailable',
    page: 'Records on this page',
    success: 'Successful',
    denied: 'Denied / invalid',
    errorState: 'Error',
    started: 'Outcome pending',
    recorded: 'Recorded operation',
    audit: 'Decision record',
    request: 'Management request',
    finance: 'Finance audit',
    super_admin: 'Super admin',
    province_admin: 'Province manager',
    district_admin: 'District manager',
    method: 'Request',
    duration: 'Duration',
    changes: 'Changed fields',
    actorId: 'User identifier',
  },
  de: {
    title: 'Detailliertes Prüfprotokoll',
    regional: 'Aktivität regionaler Verwalter',
    lead: 'Prüfe Entscheidungen, Verwaltungsvorgänge und Ergebnisse nach Person, Region und Datum.',
    search: 'Person, Aktion oder Grund suchen',
    role: 'Verwalterrolle',
    all: 'Alle',
    province: 'Provinz',
    district: 'Bezirk',
    from: 'Von',
    to: 'Bis',
    result: 'Ergebnis',
    source: 'Eintragstyp',
    apply: 'Filtern',
    reset: 'Zurücksetzen',
    more: 'Mehr laden',
    details: 'Vorgangsdetails',
    before: 'Vorher',
    after: 'Nachher',
    reason: 'Begründung',
    target: 'Betroffener Eintrag',
    reads: 'Lesezugriffe einschließen',
    person: 'Diese Person verfolgen',
    clearPerson: 'Personenfilter entfernen',
    empty: 'Keine passenden Einträge.',
    error: 'Prüfprotokoll konnte nicht geladen werden.',
    historical:
      'Älteren Einträgen können damals nicht erfasste Rollen- oder Änderungsdetails fehlen. Private Nachrichten, Passwörter und sensible Dokumente sind ausgeschlossen.',
    missing: 'Für diesen Vorgang wurden keine Vorher-/Nachher-Details erfasst.',
    unknown: 'Identität nicht verfügbar',
    page: 'Einträge auf dieser Seite',
    success: 'Erfolgreich',
    denied: 'Abgelehnt / ungültig',
    errorState: 'Fehler',
    started: 'Ergebnis ausstehend',
    recorded: 'Erfasster Vorgang',
    audit: 'Entscheidungsprotokoll',
    request: 'Verwaltungsanfrage',
    finance: 'Finanzprotokoll',
    super_admin: 'Superadmin',
    province_admin: 'Provinzverwalter',
    district_admin: 'Bezirksverwalter',
    method: 'Anfrage',
    duration: 'Dauer',
    changes: 'Geänderte Felder',
    actorId: 'Nutzerkennung',
  },
};

type AuditResponse = Awaited<ReturnType<typeof fetchAudit>>;
type Query = NonNullable<Parameters<typeof fetchAudit>[0]>;

export function AdminAuditPage({
  locale,
  regionalOnly = false,
}: {
  locale: Locale;
  regionalOnly?: boolean;
}) {
  const text = copy[locale];
  const [data, setData] = useState<AuditResponse | null>(null);
  const [query, setQuery] = useState<Query>({});
  useEffect(() => {
    const actorUserId = new URLSearchParams(window.location.search).get('actorUserId');
    if (
      actorUserId &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(actorUserId)
    )
      setQuery({ actorUserId });
  }, []);
  const [error, setError] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [province, setProvince] = useState('');
  const generation = useRef(0);
  useEffect(() => {
    void listProvinces()
      .then((result) => setProvinces(result.provinces))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    let active = true;
    setDistricts([]);
    if (province)
      void listDistricts(province)
        .then((result) => {
          if (active) setDistricts(result.districts);
        })
        .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [province]);
  const load = useCallback(
    async (cursor?: string) => {
      const current = ++generation.current;
      setBusy(true);
      setError(false);
      setForbidden(false);
      if (!cursor) setData(null);
      try {
        const response = await fetchAudit({
          ...query,
          limit: 30,
          ...(regionalOnly ? { regionalOnly: true } : {}),
          ...(cursor ? { cursor } : {}),
        });
        if (generation.current !== current) return;
        setData((previous) => ({
          ...response,
          events: cursor && previous ? [...previous.events, ...response.events] : response.events,
        }));
      } catch (caught) {
        if (generation.current !== current) return;
        setForbidden(caught instanceof AdminApiError && caught.status === 403);
        setError(true);
      } finally {
        if (generation.current === current) setBusy(false);
      }
    },
    [query, regionalOnly],
  );
  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next: Query = {};
    for (const key of [
      'q',
      'actorRole',
      'provinceId',
      'districtId',
      'outcome',
      'source',
      'action',
      'targetType',
    ] as const) {
      const value = String(form.get(key) ?? '').trim();
      if (value) Object.assign(next, { [key]: value });
    }
    for (const key of ['from', 'to'] as const) {
      const value = String(form.get(key) ?? '');
      if (value)
        next[key] = new Date(
          `${value}${key === 'from' ? 'T00:00:00' : 'T23:59:59.999'}`,
        ).toISOString();
    }
    if (form.get('includeReads')) next.includeReads = true;
    if (query.actorUserId) next.actorUserId = query.actorUserId;
    setQuery(next);
  }
  if (forbidden) return <ForbiddenBlock title={text.title} />;
  const events = data?.events ?? [];
  const count = (outcome: string) =>
    events.filter((event) => event.metadata.outcome === outcome).length;
  return (
    <div className="ss-stack">
      {!regionalOnly ? <AdminSecurity /> : null}
      <div id="admin-history" style={{ scrollMarginTop: '6rem' }} />
      <Panel>
        <PanelHead title={regionalOnly ? text.regional : text.title} description={text.lead} />
        <PanelBody>
          <form className="ss-form ss-form--wide" onSubmit={filter}>
            <div className="ss-form__grid">
              <label className="ss-label">
                {text.search}
                <input name="q" type="search" maxLength={120} />
              </label>
              <label className="ss-label">
                {text.role}
                <select name="actorRole">
                  <option value="">{text.all}</option>
                  {(!regionalOnly
                    ? ['super_admin', 'province_admin', 'district_admin']
                    : ['province_admin', 'district_admin']
                  ).map((role) => (
                    <option key={role} value={role}>
                      {text[role as 'super_admin' | 'province_admin' | 'district_admin']}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ss-label">
                {text.province}
                <select
                  name="provinceId"
                  value={province}
                  onChange={(event) => setProvince(event.target.value)}
                >
                  <option value="">{text.all}</option>
                  {provinces.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ss-label">
                {text.district}
                <select key={province} name="districtId" disabled={!province}>
                  <option value="">{text.all}</option>
                  {districts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ss-label">
                {text.from}
                <input name="from" type="date" />
              </label>
              <label className="ss-label">
                {text.to}
                <input name="to" type="date" />
              </label>
              <label className="ss-label">
                {text.result}
                <select name="outcome">
                  <option value="">{text.all}</option>
                  <option value="success">{text.success}</option>
                  <option value="denied">{text.denied}</option>
                  <option value="error">{text.errorState}</option>
                  <option value="started">{text.started}</option>
                </select>
              </label>
              <label className="ss-label">
                {text.source}
                <select name="source">
                  <option value="">{text.all}</option>
                  <option value="audit">{text.audit}</option>
                  <option value="request">{text.request}</option>
                  {!regionalOnly ? <option value="finance">{text.finance}</option> : null}
                </select>
              </label>
            </div>
            <label className="ss-check">
              <input type="checkbox" name="includeReads" />
              {text.reads}
            </label>
            <div className="ss-form__actions">
              <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                {text.apply}
              </button>
              <button
                type="reset"
                className="ss-button ss-button--secondary"
                onClick={() => {
                  setProvince('');
                  setQuery({});
                }}
              >
                {text.reset}
              </button>
            </div>
          </form>
          {query.actorUserId ? (
            <button
              className="ss-button ss-button--ghost"
              onClick={() => setQuery(({ actorUserId: _actor, ...rest }) => rest)}
            >
              {text.clearPerson}
            </button>
          ) : null}
        </PanelBody>
      </Panel>
      <p className="ss-head__lead">{text.historical}</p>
      {error ? (
        <ErrorBlock
          title={text.error}
          actions={
            <button className="ss-button" onClick={() => void load()}>
              {text.apply}
            </button>
          }
        />
      ) : null}
      {data ? (
        <MetricRow>
          <Metric label={text.page} value={events.length} />
          <Metric label={text.success} value={count('success')} />
          <Metric label={text.denied} value={count('denied')} />
          <Metric label={text.errorState} value={count('error')} />
        </MetricRow>
      ) : null}
      {!data && busy ? (
        <RowSkeleton />
      ) : events.length === 0 && !error ? (
        <EmptyBlock title={text.empty} />
      ) : null}
      <div className="ss-stack">
        {events.map((event) => (
          <AuditEntry
            key={`${event.source}:${event.publicId}`}
            event={event}
            locale={locale}
            onActor={() =>
              setQuery((current) => ({ ...current, actorUserId: event.actorUserId ?? undefined }))
            }
          />
        ))}
      </div>
      {data?.nextCursor ? (
        <button
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => void load(data.nextCursor ?? undefined)}
        >
          {text.more}
        </button>
      ) : null}
    </div>
  );
}

function AuditEntry({
  event,
  locale,
  onActor,
}: {
  event: AuditResponse['events'][number];
  locale: Locale;
  onActor: () => void;
}) {
  const text = copy[locale];
  const metadata = event.metadata;
  const outcome = metadata.outcome;
  const outcomeLabel =
    outcome === 'success'
      ? text.success
      : outcome === 'denied'
        ? text.denied
        : outcome === 'error'
          ? text.errorState
          : outcome === 'started'
            ? text.started
            : text.recorded;
  const actorRole =
    event.actorRole && event.actorRole in text ? text[event.actorRole as 'province_admin'] : '';
  return (
    <Panel>
      <PanelHead
        title={event.actorDisplayName || event.actorUsername || text.unknown}
        description={[
          actorRole,
          event.provinceName,
          event.districtName,
          formatDateTime(event.createdAt, locale),
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      <PanelBody>
        <div className="ss-toolbar">
          <StatusTag tone={outcome === 'denied' || outcome === 'error' ? 'warning' : 'neutral'}>
            {outcomeLabel}
          </StatusTag>
          <span>{text[event.source ?? 'audit']}</span>
          {event.actorUserId ? (
            <button className="ss-button ss-button--ghost ss-button--sm" onClick={onActor}>
              {text.person}
            </button>
          ) : null}
        </div>
        <p>
          <strong>{auditActionTitle(event.action, event.targetType, locale)}</strong>
        </p>
        {typeof metadata.reason === 'string' && metadata.reason ? (
          <p>
            <strong>{text.reason}:</strong>{' '}
            {locale === 'tr' ? readableValue(metadata.reason) : metadata.reason}
          </p>
        ) : null}
        <details className="adm-audit-details">
          <summary>{text.details}</summary>
          <dl>
            <dt>{text.actorId}</dt>
            <dd>
              {event.actorUsername
                ? '@' + event.actorUsername
                : (event.actorDisplayName ?? text.unknown)}
            </dd>
            <dt>{text.target}</dt>
            <dd>{resourceTitle(event.targetType, locale)}</dd>
            <dt>{text.method}</dt>
            <dd>
              {locale === 'tr' && typeof metadata.httpStatus === 'number'
                ? describeStatus(metadata.httpStatus)
                : auditActionTitle(event.action, event.targetType, locale)}
            </dd>
            {typeof metadata.durationMs === 'number' ? (
              <>
                <dt>{text.duration}</dt>
                <dd>
                  {metadata.durationMs} {locale === 'tr' ? 'milisaniye' : 'ms'}
                </dd>
              </>
            ) : null}
          </dl>
          {metadata.before || metadata.after ? (
            <div className="adm-audit-diff">
              <div>
                <h3>{text.before}</h3>
                <AuditSnapshot value={metadata.before} locale={locale} />
              </div>
              <div>
                <h3>{text.after}</h3>
                <AuditSnapshot value={metadata.after} locale={locale} />
              </div>
            </div>
          ) : (
            <p>{text.missing}</p>
          )}
          {locale === 'tr' ? (
            <AuditSnapshot
              locale={locale}
              value={Object.fromEntries(
                Object.entries(metadata).filter(([k]) =>
                  [
                    'decision',
                    'fromStatus',
                    'toStatus',
                    'count',
                    'previousRole',
                    'role',
                    'amountKurus',
                    'state',
                    'active',
                    'changedFields',
                  ].includes(k),
                ),
              )}
            />
          ) : null}
        </details>
      </PanelBody>
    </Panel>
  );
}
