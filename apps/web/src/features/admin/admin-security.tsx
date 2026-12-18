'use client';
import { useRef, useState, useEffect, useCallback } from 'react';
import {
  IconAlert,
  IconShield,
  IconGlobe,
  IconLock,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconClock,
  IconTrash,
  IconWifi,
  IconDocument,
  IconClose,
  IconChevronRight,
} from '../../components/icons';
import { useIsSuperAdmin } from './admin-role';

type Activity = {
  id?: string;
  ip?: string | null;
  browser?: string;
  method?: string;
  route?: string | null;
  duration?: number;
  requests?: number;
  retryAfter?: number | null;
  actor?: { username: string; name: string; id: string } | null;
  kind: string;
  area: string;
  at: number;
  source: string;
  status: number;
  bot: boolean;
};
type Report = {
  summary?: Record<Group, number>;
  events: Activity[];
  next?: string | null;
  failedAt?: number | null;
  host: null | {
    at: number;
    sshOk: number;
    sshDenied: number;
    alerts: string[];
    storage?: { freeBytes: number; changeBytes: number | null; archiveAt: number | null } | null;
    edge?: {
      partial: boolean;
      counts: Record<string, number>;
      recent: { kind: string; at: number; status: number }[];
    };
  };
};
const labels: Record<string, string> = {
  mockLocation: 'Sahte konum bildirimi',
  traffic: 'Yoğun istek trafiği',
  search: 'Arama motoru isteği',
  login: 'Başarısız giriş',
  invalid: 'Geçersiz doğrulama denemesi',
  verified: 'Yönetici doğrulandı',
  sent: 'Doğrulama kodu gönderildi',
  mailError: 'Kod gönderilemedi',
  denied: 'Yönetim erişimi reddedildi',
  rate: 'İstek sınırı aşıldı',
  scan: 'Şüpheli dosya taraması',
  forbidden: 'İzin verilmeyen istek',
  bot: 'Otomatik istek belirtisi',
  server: 'Sunucu hatası',
  size: 'Gönderilen dosya çok büyük',
};
const areas: Record<string, string> = {
  account: 'Üye girişi ve hesap',
  verification: 'Yönetici doğrulaması',
  panel: 'Yönetim paneli',
  mobile: 'Mobil uygulama',
  site: 'Site hizmetleri',
};
const when = (at: number) =>
  new Date(at).toLocaleString('tr-TR', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Europe/Istanbul',
  });
export function outcome(status: number) {
  if (status >= 500) return 'Sunucu işlemi tamamlayamadı';
  if (status === 401) return 'Oturum veya giriş bilgileri geçersiz';
  if (status === 403) return 'Erişim izni verilmedi';
  if (status === 404) return 'İstenen sayfa veya dosya bulunamadı';
  if (status === 429) return 'Çok sayıda istek nedeniyle engellendi';
  if (status >= 400) return 'İstek kabul edilmedi';
  if (status >= 300) return 'Yönlendirme veya önbellek yanıtı';
  return 'İstek karşılandı';
}
function priority(e: Activity) {
  if (
    ['scan', 'denied', 'invalid', 'mockLocation'].includes(e.kind) ||
    (e.requests ?? 0) >= 180 ||
    e.status >= 500
  )
    return 'Yüksek';
  if (e.status >= 400 || e.bot || (e.requests ?? 0) >= 60) return 'İncele';
  return 'Bilgi';
}

type Group = 'total' | 'high' | 'failed' | 'bots';
type Filters = {
  hours: number;
  q: string;
  area: string;
  kind: string;
  priority: string;
  group: Group;
  ip: string;
};
const defaults: Filters = {
  hours: 24,
  q: '',
  area: '',
  kind: '',
  priority: '',
  group: 'total',
  ip: '',
};
const cards = [
  ['total', 'Tüm olaylar', IconShield, 'blue'],
  ['high', 'Yüksek öncelik', IconAlert, 'red'],
  ['failed', 'Giriş ve kod hataları', IconLock, 'amber'],
  ['bots', 'Bot belirtileri', IconGlobe, 'violet'],
] as const;
const risks = { high: 'Yüksek', review: 'İncele', info: 'Bilgi' };
const ranges = [
  [1, 'Son 1 saat'],
  [24, 'Son 24 saat'],
  [168, 'Son 7 gün'],
  [720, 'Son 30 gün'],
] as const;

export function AdminSecurity({ server = false }: { server?: boolean }) {
  const allowed = useIsSuperAdmin();
  const [report, setReport] = useState<Report | null>(null);
  const [criteria, setCriteria] = useState<Filters>(defaults);
  const [input, setInput] = useState('');
  const [advanced, expand] = useState(false);
  const [cursor, page] = useState<string[]>([]);
  const [working, setWorking] = useState(false);
  const [clearing, setClearing] = useState(false);
  const resultBox = useRef<HTMLElement>(null);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState('');
  const generation = useRef(0);
  const load = useCallback(async (f: Filters, history: string[] = []) => {
    const current = ++generation.current;
    setWorking(true);
    setError(false);
    try {
      const response = await fetch('/api/v1/admin/security-events/search', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hours: f.hours,
          group: f.group === 'total' ? undefined : f.group,
          q: f.q.trim().replace(/^@/, ''),
          area: f.area || undefined,
          kind: f.kind || undefined,
          ip: f.ip || undefined,
          priority: f.priority || undefined,
          before: history.at(-1),
        }),
      });
      if (!response.ok) throw new Error();
      const data: Report = await response.json();
      if (!Array.isArray(data.events)) throw new Error();
      if (current !== generation.current) return;
      setReport(data);
      page(history);
    } catch {
      if (current === generation.current) {
        setError(true);
        setReport(null);
      }
    } finally {
      if (current === generation.current) setWorking(false);
    }
  }, []);
  useEffect(() => {
    if (allowed) void load(criteria);
    return () => {
      generation.current += 1;
    };
  }, [allowed, criteria, load]);
  if (!allowed) return null;
  const events = report?.events ?? [];
  const update = (change: Partial<Filters>) => {
    setNotice('');
    setCriteria({ ...criteria, q: input.trim(), ...change });
    if (change.q !== undefined) setInput(change.q);
  };
  function reset() {
    update({ ...defaults, hours: criteria.hours });
    expand(false);
  }
  const active = !!(
    criteria.q ||
    criteria.area ||
    criteria.ip ||
    criteria.kind ||
    criteria.priority ||
    criteria.group !== 'total'
  );
  async function clear() {
    const ids = events.flatMap((e) => (e.id ? [e.id] : []));
    if (
      working ||
      input.trim() !== criteria.q ||
      !ids.length ||
      ids.length !== events.length ||
      !window.confirm(
        `Bu sayfadaki ${ids.length} güvenlik olayı kalıcı olarak silinecek.\n${when(events.at(-1)!.at)} – ${when(events[0]!.at)}\nDiğer sayfalar, yönetici geçmişi ve sunucu kayıtları korunacak. Devam edilsin mi?`,
      )
    )
      return;
    setWorking(true);
    setClearing(true);
    try {
      const response = await fetch('/api/v1/admin/security-events/clear', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, confirmed: true }),
      });
      if (!response.ok) throw new Error();
      setNotice(`${ids.length} güvenlik olayı temizlendi. Yönetici geçmişi korundu.`);
      await load(criteria);
    } catch {
      setNotice('Temizleme doğrulanamadı. Listeyi yenileyip tekrar deneyin.');
    } finally {
      setWorking(false);
      setClearing(false);
    }
  }
  const showPage = (history: string[]) => {
    resultBox.current?.scrollIntoView?.({ block: 'start' });
    void load(criteria, history);
  };
  const groups = new Map<string, number>();
  for (const e of events)
    if (e.ip) groups.set(e.ip, Math.max(groups.get(e.ip) ?? 0, e.requests ?? 0));
  const busiest = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const pickIp = (ip: string) => update({ ...defaults, hours: criteria.hours, ip });
  return (
    <div className="guard" aria-busy={working} inert={clearing}>
      <div className="guard-bar">
        <h2>{server ? 'Sunucu durumu' : 'Güvenlik olayları'}</h2>
        <div className="guard-actions">
          {!server ? (
            <label className="guard-range">
              <IconClock size={17} />
              <select
                aria-label="Zaman aralığı"
                value={criteria.hours}
                onChange={(e) => update({ hours: Number(e.target.value) })}
              >
                {ranges.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button className="guard-btn" disabled={working} onClick={() => void load(criteria)}>
            <IconRefresh size={17} /> Yenile
          </button>
        </div>
      </div>
      {error ? (
        <p className="guard-note" role="alert">
          Güvenlik kayıtları yüklenemedi. Oturumu kontrol edip yeniden deneyin.
        </p>
      ) : null}
      {!report && !error ? <p role="status">Kayıtlar yükleniyor…</p> : null}
      {report?.failedAt ? (
        <p className="guard-note" role="alert">
          Son kayıt hatası · {when(report.failedAt)}. Bazı olaylar eksik olabilir.
        </p>
      ) : null}
      {server ? (
        report && <Infrastructure host={report.host} />
      ) : (
        <>
          {report ? (
            <div className="guard-metrics" aria-label="Zaman aralığındaki olaylar">
              {cards.map(([group, label, Icon, color]) => (
                <button
                  key={group}
                  data-tone={color}
                  aria-pressed={criteria.group === group}
                  onClick={() => update({ group, priority: '', kind: '' })}
                >
                  <span className="guard-symbol">
                    <Icon size={21} />
                  </span>
                  <span>
                    <strong>{report.summary?.[group]?.toLocaleString('tr-TR') ?? '—'}</strong>
                    {label}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <section ref={resultBox} className="guard-box" style={{ scrollMarginTop: '6rem' }}>
            <form
              className="guard-filter"
              onSubmit={(e) => {
                e.preventDefault();
                update({ q: input.trim() });
              }}
            >
              <label className="guard-search">
                <IconSearch size={19} />
                <input
                  type="search"
                  aria-label="Kayıtlarda ara"
                  placeholder="IP, üye, tarayıcı veya yanıt kodu"
                  value={input}
                  maxLength={120}
                  onChange={(e) => setInput(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="guard-btn"
                aria-expanded={advanced}
                onClick={() => expand(!advanced)}
              >
                <IconSettings size={18} />
                Filtreler
              </button>
              <button className="guard-btn guard-primary">Ara</button>
            </form>
            {advanced ? (
              <div className="guard-more">
                {(
                  [
                    ['kind', 'Olay türü', labels],
                    ['area', 'Uygulama alanı', areas],
                    ['priority', 'Öncelik', risks],
                  ] as const
                ).map(([key, label, options]) => (
                  <label key={key}>
                    {label}
                    <select
                      value={criteria[key]}
                      onChange={(e) => update({ [key]: e.target.value })}
                    >
                      <option value="">Tümü</option>
                      {Object.entries(options).map(([k, v]) => (
                        <option value={k} key={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : null}
            {active ? (
              <div className="guard-active">
                {criteria.group !== 'total' && (
                  <button onClick={() => update({ group: 'total' })}>
                    {cards.find((c) => c[0] === criteria.group)?.[1]}
                    <IconClose size={15} />
                  </button>
                )}
                {(['q', 'ip', 'area', 'kind', 'priority'] as const).map((k) =>
                  criteria[k] ? (
                    <button key={k} onClick={() => update({ [k]: '' })}>
                      {k === 'kind'
                        ? labels[criteria.kind]
                        : k === 'area'
                          ? areas[criteria.area]
                          : k === 'priority'
                            ? risks[criteria.priority as keyof typeof risks]
                            : criteria[k]}
                      <IconClose size={15} />
                    </button>
                  ) : null,
                )}
                <button className="guard-link" onClick={reset}>
                  Tüm filtreleri kaldır
                </button>
              </div>
            ) : null}
            {notice ? (
              <p className="guard-note" role="status">
                {notice}
              </p>
            ) : null}
            {report && (
              <>
                <div className="guard-caption">
                  <strong aria-live="polite">
                    {working ? 'Güncelleniyor…' : events.length + ' olay gösteriliyor'}
                  </strong>
                  <span>Sayfa {cursor.length + 1} · Türkiye saati</span>
                </div>
                {!events.length ? (
                  <div className="guard-empty">
                    <IconShield size={36} />
                    <strong>Bu seçimle eşleşen olay yok.</strong>
                    {active ? (
                      <button className="guard-link" onClick={reset}>
                        Filtreleri sıfırla
                      </button>
                    ) : null}
                  </div>
                ) : null}
                <ul className="guard-records">
                  {events.map((e, i) => (
                    <EventRow key={e.id ?? i} event={e} pick={pickIp} />
                  ))}
                </ul>
                <div className="guard-pager">
                  <button
                    className="guard-btn"
                    disabled={working || !cursor.length}
                    onClick={() => showPage(cursor.slice(0, -1))}
                  >
                    Daha yeni
                  </button>
                  <span>{cursor.length + 1}</span>
                  <button
                    className="guard-btn"
                    disabled={working || !report.next}
                    onClick={() => report.next && showPage([...cursor, report.next])}
                  >
                    Daha eski
                  </button>
                </div>
              </>
            )}
          </section>
          {busiest.length > 0 && (
            <details className="guard-box guard-help">
              <summary>Bu sayfadaki en yoğun IP adresleri</summary>
              <p>
                Bir dakikadaki en yüksek istek sayısı gösterilir. Aynı IP adresini birden fazla kişi
                kullanabilir.
              </p>
              {busiest.map(([ip, n]) => (
                <button className="guard-btn" key={ip} onClick={() => pickIp(ip)}>
                  {ip} · {n} istek/dk
                </button>
              ))}
            </details>
          )}
          <details className="guard-box guard-help">
            <summary>Kayıtlar nasıl okunur?</summary>
            <p>
              Üstteki sayılar seçilen zamanın tamamını kapsar. Bir olay birden çok gruba girebilir.
              IP, tarayıcı ve hesap ayrıntılarını yalnız süper yönetici görebilir. Güvenlik olayları
              30 gün tutulur.
            </p>
            <p>
              Bot işareti tarayıcı beyanına dayalı bir tahmindir. Tek başına saldırı kanıtı
              sayılmaz. Yoğun trafik her 60 istekte bir kaydedilir. Dakikada 120 isteği aşan IP
              adreslerinde tekrarlanan bot ve sınır olaylarından örnek alınır.
            </p>
          </details>
          {events.length > 0 ? (
            <div className="guard-clean">
              <span>Yalnızca bu sayfadaki olaylar silinir.</span>
              <button
                className="guard-link"
                disabled={working || input.trim() !== criteria.q || events.some((e) => !e.id)}
                onClick={() => void clear()}
              >
                <IconTrash size={16} />
                Filtredeki {events.length} olayı temizle
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function EventRow({ event: e, pick }: { event: Activity; pick: (ip: string) => void }) {
  const risk = priority(e);
  const Icon =
    e.kind === 'login' || e.kind === 'invalid'
      ? IconLock
      : e.bot
        ? IconGlobe
        : risk === 'Yüksek'
          ? IconAlert
          : IconShield;
  const date = when(e.at);
  return (
    <li
      className="guard-row"
      data-tone={risk === 'Yüksek' ? 'red' : risk === 'İncele' ? 'amber' : 'blue'}
    >
      <span className="guard-symbol">
        <Icon size={19} />
      </span>
      <div className="guard-title">
        <div>
          <strong>{labels[e.kind] ?? 'Güvenlik olayı'}</strong>
          <span className="guard-pill">{risk}</span>
        </div>
        <small>
          {areas[e.area] ?? 'Site'}
          {e.bot && e.kind !== 'bot' ? ' · Olası bot' : ''}
        </small>
        <small>{outcome(e.status)}</small>
      </div>
      <div className="guard-origin">
        {e.ip ? (
          <button
            title="Bu IP adresine göre filtrele"
            className="guard-link"
            onClick={() => pick(e.ip!)}
          >
            {e.ip}
          </button>
        ) : (
          <span>IP belirlenemedi</span>
        )}
        <small>{e.actor ? e.actor.name + ' (@' + e.actor.username + ')' : 'Üye bilgisi yok'}</small>
        {e.requests ? <small>{e.requests} istek/dk</small> : null}
      </div>
      <time dateTime={new Date(e.at).toISOString()}>{date}</time>
      <details className="guard-detail">
        <summary>
          Tarayıcı ve istek ayrıntıları <IconChevronRight size={15} />
        </summary>
        <dl>
          <div>
            <dt>Tarayıcı beyanı</dt>
            <dd>{e.browser || 'Tanınmadı'}</dd>
          </div>
          <div>
            <dt>İşlem</dt>
            <dd>
              {e.method} {e.route ?? 'Tanımlı bir sayfayla eşleşmedi'}
            </dd>
          </div>
          <div>
            <dt>Yanıt kodu</dt>
            <dd>
              {e.status}
              {e.duration !== undefined ? ' · ' + e.duration + ' ms' : ''}
            </dd>
          </div>
          {e.actor ? (
            <div>
              <dt>Üye kimliği</dt>
              <dd>{e.actor.id}</dd>
            </div>
          ) : null}
          {e.retryAfter ? (
            <div>
              <dt>Bekleme süresi</dt>
              <dd>{Math.ceil(e.retryAfter / 60)} dakika</dd>
            </div>
          ) : null}
        </dl>
      </details>
    </li>
  );
}
function Infrastructure({ host }: { host: Report['host'] }) {
  if (!host || Date.now() - host.at * 1000 >= 420000)
    return <p className="guard-note">Güncel sunucu verisi alınamadı.</p>;
  const { alerts, storage, edge } = host;
  const change = storage?.changeBytes;
  return (
    <>
      <section className="guard-box guard-health" data-tone={alerts.length ? 'red' : 'green'}>
        <span className="guard-symbol">{alerts.length ? <IconAlert /> : <IconShield />}</span>
        <div>
          <strong>
            {alerts.length ? alerts.length + ' açık uyarı' : 'İzlenen hizmetlerde açık uyarı yok'}
          </strong>
          <small>Son kontrol · {when(host.at * 1000)}</small>
          {alerts.map((msg, i) => (
            <p key={i}>{msg}</p>
          ))}
        </div>
      </section>
      <div className="guard-services">
        <section>
          <IconWifi />
          <h3>Uzak bağlantılar</h3>
          <strong>{host.sshOk} başarılı</strong>
          <small>Son bir saatte {host.sshDenied} reddedilen veya geçersiz bağlantı kaydı</small>
        </section>
        <section>
          <IconDocument />
          <h3>Boş disk alanı</h3>
          <strong>
            {storage
              ? (storage.freeBytes / 2 ** 30).toLocaleString('tr-TR', {
                  maximumFractionDigits: 2,
                }) + ' GiB'
              : 'Ölçüm yok'}
          </strong>
          <small>
            {change == null
              ? 'Günlük değişim ölçümü bekleniyor'
              : change === 0
                ? 'Kullanılan alan değişmedi'
                : 'Son 24 saatte kullanılan alan ' +
                  Math.abs(change / 2 ** 20).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) +
                  ' MiB ' +
                  (change > 0 ? 'arttı' : 'azaldı')}
          </small>
        </section>
        <section>
          <IconClock />
          <h3>Veritabanı yedeği</h3>
          <strong>
            {storage?.archiveAt
              ? Math.floor((host.at - storage.archiveAt) / 3600) + ' saat önce'
              : 'Doğrulanamadı'}
          </strong>
          <small>
            {storage?.archiveAt ? when(storage.archiveAt * 1000) : 'Arşiv zamanı alınamadı'}
          </small>
        </section>
      </div>
      <small>
        Sunucudaki günlük arşivin zamanı gösterilir. Bilgisayardaki şifreli yedek ve geri yükleme
        sonucu ayrıca kontrol edilmelidir.
      </small>
      {edge ? (
        <section className="guard-box guard-edge">
          <h3>Site trafiği · Son 1 saat</h3>
          <dl>
            {Object.entries({
              scan: 'Tarama',
              bot: 'Olası bot',
              search: 'Arama motoru',
              denied: 'Diğer retler',
              error: 'Sunucu hatası',
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{v}</dt>
                <dd>{edge.counts[k] ?? 0}</dd>
              </div>
            ))}
          </dl>
          <small>
            Bu sayılar uygulama kayıtlarıyla örtüşebilir.{' '}
            {edge.partial ? 'Yoğun trafik nedeniyle son kayıtların bir kısmı gösteriliyor.' : ''}
          </small>
          <ul>
            {edge.recent.map((e, i) => (
              <li key={i}>
                <strong>
                  {e.kind === 'denied'
                    ? 'Erişim reddedildi'
                    : e.kind === 'error'
                      ? 'Sunucu hatası'
                      : labels[e.kind]}
                </strong>
                <span>{outcome(e.status)}</span>
                <time>{when(e.at * 1000)}</time>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="guard-note">Site trafiği bilgisi alınamadı.</p>
      )}
    </>
  );
}
