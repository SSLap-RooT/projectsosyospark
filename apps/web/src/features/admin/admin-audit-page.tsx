'use client';

import { AdminSecurity, outcome as describeStatus } from './admin-security';
import type { District, Province } from '@sosyospark/contracts';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  IconShield,
  IconList,
  IconWifi,
  IconUser,
  IconChevronRight,
  IconSettings,
} from '../../components/icons';
import { useIsSuperAdmin } from './admin-role';
import { EmptyBlock, ErrorBlock, ForbiddenBlock, RowSkeleton } from '../../components/ui';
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
  const superAdmin = useIsSuperAdmin();
  const [view, show] = useState<'events' | 'audit' | 'server'>('events');
  const [visited, setVisited] = useState(false);
  useEffect(() => {
    if (
      new URLSearchParams(window.location.search).has('actorUserId') ||
      window.location.hash === '#admin-history'
    ) {
      show('audit');
      setVisited(true);
    }
  }, []);
  if (regionalOnly || !superAdmin) return <History locale={locale} regionalOnly={regionalOnly} />;
  return (
    <div className="guard-page">
      <nav className="guard-tabs" aria-label="Güvenlik ve denetim">
        {(
          [
            ['events', 'Güvenlik olayları', IconShield],
            ['audit', 'Yönetici işlemleri', IconList],
            ['server', 'Sunucu ve trafik', IconWifi],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            aria-pressed={id === view}
            onClick={() => {
              show(id);
              if (id === 'audit') setVisited(true);
            }}
          >
            <Icon size={19} />
            {label}
          </button>
        ))}
      </nav>
      <div hidden={view !== 'events'}>
        <AdminSecurity />
      </div>
      {visited ? (
        <div hidden={view !== 'audit'}>
          <History locale={locale} regionalOnly={false} />
        </div>
      ) : null}
      {view === 'server' ? <AdminSecurity server /> : null}
    </div>
  );
}

function History({ locale, regionalOnly }: { locale: Locale; regionalOnly: boolean }) {
  const [advanced, expand] = useState(false);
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
    const from = String(form.get('from') ?? '');
    const to = String(form.get('to') ?? '');
    if (from && to && from > to) {
      const field = event.currentTarget.elements.namedItem('to') as HTMLInputElement;
      field.setCustomValidity(
        locale === 'tr'
          ? 'Bitiş tarihi başlangıçtan önce olamaz.'
          : locale === 'de'
            ? 'Ungültiger Zeitraum.'
            : 'Invalid date range.',
      );
      field.reportValidity();
      return;
    }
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
          `${value}${key === 'from' ? 'T00:00:00' : 'T23:59:59.999'}+03:00`,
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
    <div className="guard" id="admin-history">
      <div className="guard-bar">
        <h2>{regionalOnly ? text.regional : text.title}</h2>
        <small>{locale === 'tr' ? 'Türkiye saati · İşlem geçmişi korunur' : text.lead}</small>
      </div>
      <section className="guard-box">
        <form
          className="guard-audit-form"
          onSubmit={filter}
          onChange={(e) =>
            (e.currentTarget.elements.namedItem('to') as HTMLInputElement).setCustomValidity('')
          }
        >
          <div className="guard-base">
            <label className="ss-label">
              {text.search}
              <input name="q" type="search" maxLength={120} />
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
          <div className="guard-more" hidden={!advanced}>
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

            <label className="ss-check">
              <input type="checkbox" name="includeReads" />
              {text.reads}
            </label>
          </div>
          <div className="guard-actions">
            <button
              type="button"
              className="guard-btn"
              aria-expanded={advanced}
              onClick={() => expand(!advanced)}
            >
              <IconSettings size={17} />
              {locale === 'tr'
                ? 'Bölge ve tarih'
                : locale === 'de'
                  ? 'Region und Datum'
                  : 'Region and date'}
              {[
                query.from,
                query.to,
                query.actorRole,
                query.districtId,
                query.provinceId,
                query.includeReads,
              ].some(Boolean)
                ? ' •'
                : ''}
            </button>
            <div className="ss-form__actions">
              <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                {text.apply}
              </button>
              <button
                type="reset"
                className="ss-button ss-button--secondary"
                onClick={(event) => {
                  (
                    event.currentTarget.form!.elements.namedItem('to') as HTMLInputElement
                  ).setCustomValidity('');
                  setProvince('');
                  setQuery({});
                }}
              >
                {text.reset}
              </button>
            </div>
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
      </section>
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
        <div className="guard-totals">
          <strong>
            {text.page} · {events.length}
          </strong>
          <span data-tone="green">
            {text.success} · {count('success')}
          </span>
          <span data-tone="amber">
            {text.denied} · {count('denied')}
          </span>
          <span data-tone="red">
            {text.errorState} · {count('error')}
          </span>
        </div>
      ) : null}
      {!data && busy ? (
        <RowSkeleton />
      ) : events.length === 0 && !error ? (
        <EmptyBlock title={text.empty} />
      ) : null}
      <div className="guard-box guard-history">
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
      <small>{text.historical}</small>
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
    <article
      className="guard-row"
      data-tone={
        outcome === 'denied'
          ? 'amber'
          : outcome === 'error'
            ? 'red'
            : outcome === 'success'
              ? 'green'
              : 'blue'
      }
    >
      <span className="guard-symbol">
        <IconUser size={19} />
      </span>
      <div className="guard-title">
        <div>
          <strong>{auditActionTitle(event.action, event.targetType, locale)}</strong>
          <span className="guard-pill">{outcomeLabel}</span>
        </div>
        <small>{text[event.source ?? 'audit']}</small>
        {typeof metadata.reason === 'string' && metadata.reason ? (
          <p>
            <strong>{text.reason}:</strong>{' '}
            {locale === 'tr' ? readableValue(metadata.reason) : metadata.reason}
          </p>
        ) : null}
      </div>
      <div className="guard-origin">
        <strong>{event.actorDisplayName || event.actorUsername || text.unknown}</strong>
        <small>
          {[actorRole, event.provinceName, event.districtName].filter(Boolean).join(' · ')}
        </small>
      </div>
      <time dateTime={event.createdAt}>
        {new Date(event.createdAt).toLocaleString(locale, {
          dateStyle: 'short',
          timeStyle: 'medium',
          timeZone: 'Europe/Istanbul',
        })}
      </time>
      <details className="guard-detail adm-audit-details">
        <summary>
          {text.details}
          <IconChevronRight size={15} />
        </summary>
        {event.actorUserId ? (
          <button className="guard-btn" onClick={onActor}>
            {text.person}
          </button>
        ) : null}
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
    </article>
  );
}
