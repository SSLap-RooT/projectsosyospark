'use client';
import { useRef, useState, useEffect, useCallback } from 'react';
import { Panel, PanelBody, PanelHead } from '../../components/ui';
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
  mockLocation: 'Cihaz sahte konum bildirdi, etkinlik doğrulaması durduruldu',
  traffic: 'Yoğun istek trafiği',
  search: 'Arama motoru olduğunu bildiren istek',
  error: 'Sunucu hatası',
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
  if (['scan', 'denied', 'invalid'].includes(e.kind) || (e.requests ?? 0) >= 180 || e.status >= 500)
    return 'Yüksek';
  if (e.status >= 400 || e.bot || (e.requests ?? 0) >= 60) return 'İncele';
  return 'Bilgi';
}
export function AdminSecurity() {
  const allowed = useIsSuperAdmin();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState('all');
  const [hours, setHours] = useState(24);
  const [count, setCount] = useState(12);
  const [source, setSource] = useState('');
  const [query, search] = useState('');
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState('');
  const [cursor, page] = useState<string[]>([]);
  const generation = useRef(0);
  const load = useCallback(async (history: string[] = []) => {
    const ticket = ++generation.current;
    const before = history.at(-1);
    setWorking(true);
    try {
      const r = await fetch(
        '/api/v1/admin/security-events' + (before ? '?before=' + encodeURIComponent(before) : ''),
        {
          credentials: 'include',
          cache: 'no-store',
        },
      );
      if (!r.ok) throw new Error();
      const data: Report = await r.json();
      if (!Array.isArray(data.events)) throw new Error();
      if (ticket !== generation.current) return;
      page(history);
      setCount(12);
      setReport(data);
      setError(false);
    } catch {
      if (ticket !== generation.current) return;
      setReport(null);
      setError(true);
    } finally {
      if (ticket === generation.current) setWorking(false);
    }
  }, []);
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);
  if (!allowed) return null;
  const all = (report?.events ?? []).filter((e) => e.at >= Date.now() - 3600000 * hours);
  const failed = all.filter((e) => ['login', 'invalid'].includes(e.kind));
  const needle = query.trim().toLowerCase();
  const selected = all.filter(
    (e) =>
      (filter === 'all' || (filter === 'auto' ? e.bot : e.kind === filter)) &&
      (!source || e.source === source) &&
      (!needle ||
        [
          e.ip,
          e.actor?.name,
          e.actor?.username,
          e.actor?.id,
          e.browser,
          e.status,
          e.route,
          e.method,
          priority(e),
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle)),
  );
  const groups = new Map<string, { ip: string; peak: number; total: number; source: string }>();
  for (const e of all) {
    if (!e.ip) continue;
    const group = groups.get(e.source) ?? { ip: e.ip, peak: 0, total: 0, source: e.source };
    group.total++;
    group.peak = Math.max(group.peak, e.requests ?? 0);
    groups.set(e.source, group);
  }
  const busiest = [...groups.values()]
    .sort((a, b) => b.peak - a.peak || b.total - a.total)
    .slice(0, 5);
  async function clear() {
    const ids = selected.flatMap((e) => (e.id ? [e.id] : []));
    if (
      working ||
      !ids.length ||
      !window.confirm(
        `Bu sayfada filtreye uyan ${ids.length} güvenlik olayı kalıcı olarak silinecek.\n${when(selected[selected.length - 1]!.at)} – ${when(selected[0]!.at)}\nYönetici işlemleri ve sunucu kayıtları korunacak. Devam edilsin mi?`,
      )
    )
      return;
    setWorking(true);
    try {
      const response = await fetch('/api/v1/admin/security-events/clear', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, confirmed: true }),
      });
      if (!response.ok) throw new Error();
      setNotice(`${ids.length} güvenlik olayı temizlendi. Yönetici geçmişi korundu.`);
      await load(cursor);
    } catch {
      setNotice('Temizleme doğrulanamadı. Listeyi yenileyip tekrar deneyin.');
    } finally {
      setWorking(false);
    }
  }
  const host = report?.host;
  const origin = (event: Activity) => 1 + all.findIndex((v) => v.source === event.source);
  return (
    <Panel>
      <PanelHead
        title="Güvenlik ve erişim hareketleri"
        description="Son 30 gün · Yalnız süper yönetici · Türkiye saati. Özet ve filtreler yüklenen 500 kayıtlık sayfayı kapsar."
      />
      <PanelBody>
        <a href="#admin-history">Yönetici işlem geçmişine geç ↓</a>
        <div className="adm-sec-tools">
          <label className="ss-label">
            Zaman aralığı
            <select
              value={hours}
              onChange={(e) => {
                setHours(Number(e.target.value));
                setSource('');
                setCount(12);
              }}
            >
              {[1, 24, 168, 720].map((h) => (
                <option key={h} value={h}>
                  {h === 720 ? 'Son 30 gün' : h === 168 ? 'Son yedi gün' : 'Son ' + h + ' saat'}
                </option>
              ))}
            </select>
          </label>
          <label className="ss-label">
            Olay türü
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setCount(12);
              }}
            >
              <option value="all">Tüm olaylar</option>
              <option value="auto">Bot belirtisi taşıyanların tümü</option>
              {Object.entries(labels).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="ss-label">
            Kayıtlarda ara
            <input
              type="search"
              maxLength={120}
              placeholder="IP, üye, tarayıcı veya durum"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                setCount(12);
              }}
            />
          </label>
          <button
            disabled={working}
            className="ss-button ss-button--ghost"
            onClick={() => void load()}
          >
            Yenile
          </button>
          {source ? (
            <button className="ss-button" onClick={() => setSource('')}>
              Kaynak filtresini kaldır
            </button>
          ) : null}
        </div>
        {error ? (
          <p role="alert">
            Güvenlik kayıtları yüklenemedi. Oturumunuzu kontrol edip yeniden deneyin.
          </p>
        ) : !report ? (
          <p role="status">Kayıtlar yükleniyor…</p>
        ) : (
          <>
            <h2>Güvenlik özeti</h2>
            {report.failedAt ? (
              <p className="adm-sec-warning">
                Son kayıt veya saklama hatası · {when(report.failedAt)}. Bazı kayıtlar eksik
                olabilir.
              </p>
            ) : null}
            <p>
              Liste filtreleri özeti değiştirmez. Site ve uygulama aynı isteği kaydetmiş olabilir.
              Sayıları toplamayın.
            </p>
            <div className="adm-sec-stats">
              {[
                ['Başarısız giriş ve kod denemesi', failed.length],
                ['Otomatik istek belirtisi', all.filter((e) => e.bot).length],
                ['Şüpheli tarama', all.filter((e) => e.kind === 'scan').length],
                ['Sınırlandırılan istek', all.filter((e) => e.kind === 'rate').length],
              ].map(([label, n]) => (
                <div key={label}>
                  <strong>{n}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            {busiest.length ? (
              <section className="adm-sec-host">
                <h3>En yoğun kaynaklar</h3>
                <p>
                  Bir dakika içinde aynı IP üzerinden görülen en yüksek istek sayısı. Ortak ağ veya
                  vekil sunucu birden fazla üyeyi temsil edebilir.
                </p>
                <div className="adm-sec-tools">
                  {busiest.map((g) => (
                    <button
                      type="button"
                      className="ss-button ss-button--ghost"
                      key={g.source}
                      onClick={() => {
                        setSource(g.source);
                        setCount(12);
                      }}
                    >
                      {g.ip} · {g.peak} istek/dk · {g.total} olay
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
            <section className="adm-sec-host">
              <h3>Sunucu sağlığı</h3>
              {host && Date.now() - host.at * 1000 < 420000 ? (
                <>
                  <p>
                    Son bir saatte {host.sshOk} başarılı uzak bağlantı, {host.sshDenied} reddedilen
                    veya geçersiz bağlantı kaydı. Son kontrol {when(host.at * 1000)}.
                  </p>
                  {host.storage ? (
                    <>
                      <p>
                        Boş alan ·{' '}
                        {(host.storage.freeBytes / 2 ** 30).toLocaleString('tr-TR', {
                          maximumFractionDigits: 2,
                        })}{' '}
                        GiB.{' '}
                        {host.storage.changeBytes === null ? (
                          'Günlük değişim için ilk 24 saatlik ölçüm bekleniyor.'
                        ) : (
                          <>
                            Yaklaşık 24 saatte kullanılan alan{' '}
                            {Math.abs(host.storage.changeBytes / 2 ** 20).toLocaleString('tr-TR', {
                              maximumFractionDigits: 1,
                            })}{' '}
                            MiB{' '}
                            {host.storage.changeBytes < 0
                              ? 'azaldı'
                              : host.storage.changeBytes > 0
                                ? 'arttı'
                                : 'değişti'}
                            .
                          </>
                        )}
                      </p>
                      <p>
                        {host.storage.archiveAt ? (
                          <>
                            Son günlük veritabanı arşivi · {when(host.storage.archiveAt * 1000)} ·{' '}
                            {Math.floor((host.at - host.storage.archiveAt) / 3600)} saat önce.
                            Yedekleme sırasında arşiv dizini kontrol edildi. Geri yükleme ayrıca
                            sınanmalı.
                          </>
                        ) : (
                          'Günlük veritabanı arşivinin zamanı doğrulanamadı.'
                        )}
                      </p>
                    </>
                  ) : (
                    <p>Disk ve yedek ayrıntıları izleyiciden henüz alınamadı.</p>
                  )}
                  <p>Bilgisayardaki şifreli tam yedeğin durumu sunucudan doğrulanamaz.</p>
                  {host.edge ? (
                    <details>
                      <summary>
                        Site genelindeki son bir saat · {host.edge.counts.scan} tarama,{' '}
                        {host.edge.counts.bot} olası bot, {host.edge.counts.search} arama motoru
                        isteği
                      </summary>
                      <p>
                        {host.edge.counts.denied} diğer reddedilen istek, {host.edge.counts.error}{' '}
                        diğer sunucu hatası. Bu sayılar uygulama kayıtlarıyla örtüşebilir.{' '}
                        {host.edge.partial
                          ? 'Yoğun trafik nedeniyle son kayıtların bir kısmı gösteriliyor.'
                          : ''}
                      </p>
                      <ul className="adm-sec-list">
                        {host.edge.recent.map((e, i) => (
                          <li key={i}>
                            <span>
                              {e.kind === 'denied' ? 'Erişim reddedildi' : labels[e.kind]} ·{' '}
                              {outcome(e.status)}
                            </span>
                            <time>{when(e.at * 1000)}</time>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  {host.alerts.length ? (
                    host.alerts.map((msg) => (
                      <p className="adm-sec-warning" key={msg}>
                        {msg}
                      </p>
                    ))
                  ) : (
                    <p>İzlenen hizmetlerde açık uyarı yok.</p>
                  )}
                </>
              ) : (
                <p>Güncel sunucu verisi alınamadı.</p>
              )}
            </section>
            <p>
              Bot belirtileri tarayıcı beyanına göre tahmin edilir. Otomatik istekler tek başına
              saldırı kanıtı değildir. Kaynak numaraları aynı ağdan gelen istekleri bu listede
              gruplar. IP ve tarayıcı bilgileri yalnızca uygulamaya ulaşan isteklerde bulunur. Yoğun
              trafik her 60 istekte bir işaretlenir. Dakikada 120 isteği aşan kaynakların
              tekrarlanan bot ve sınır olayları örneklenir.
            </p>
            <h3>Olay kayıtları</h3>
            <div className="adm-sec-tools">
              {source ? (
                <button className="ss-button" onClick={() => setSource('')}>
                  Seçili IP filtresini kaldır
                </button>
              ) : null}
              <button
                className="ss-button ss-button--ghost"
                disabled={working || !cursor.length}
                onClick={() => void load(cursor.slice(0, -1))}
              >
                Daha yeni kayıtlar
              </button>
              <span>Sayfa {cursor.length + 1}</span>
              <button
                className="ss-button ss-button--ghost"
                disabled={working || !report.next}
                onClick={() => report.next && void load([...cursor, report.next])}
              >
                Daha eski kayıtlar
              </button>
              <button
                disabled={working || !selected.length || selected.some((e) => !e.id)}
                className="ss-button ss-button--ghost"
                onClick={() => void clear()}
              >
                Filtredeki {selected.length} olayı temizle
              </button>
            </div>
            {notice ? <p role="status">{notice}</p> : null}
            <strong>Filtreye uyanlar · {selected.length} kayıt bulundu</strong>
            <ul className="adm-sec-list">
              {selected.slice(0, count).map((e, i) => (
                <li key={e.id ?? i}>
                  <div>
                    <span className="adm-priority" data-risk={priority(e)}>
                      {priority(e)}
                    </span>{' '}
                    <strong>{labels[e.kind] ?? 'Güvenlik olayı'}</strong>{' '}
                    {e.bot && e.kind !== 'bot' ? <span> · Olası bot</span> : null}
                    <p>
                      {areas[e.area] ?? 'Site'} · {outcome(e.status)}
                    </p>
                    <p>
                      {e.ip ?? 'IP belirlenemedi'} ·{' '}
                      {e.actor
                        ? e.actor.name + ' (@' + e.actor.username + ')'
                        : 'Doğrulanmış üye bilgisi yok'}
                    </p>
                    {e.requests ? <p>Bu dakika içinde aynı IP’den {e.requests} istek</p> : null}
                    {e.retryAfter ? (
                      <p>Hesap için bekleme süresi · {Math.ceil(e.retryAfter / 60)} dakika</p>
                    ) : null}
                    <details>
                      <summary>Tarayıcı ve istek ayrıntıları</summary>
                      <p>Tarayıcı beyanı · {e.browser || 'Tanınmadı'}</p>
                      {e.actor ? <p>Üye kimliği · {e.actor.id}</p> : null}
                      <p>
                        Yanıt kodu · {e.status}{' '}
                        {e.duration !== undefined ? ' · ' + e.duration + ' ms' : ''}
                      </p>
                      <p>
                        İşlem · {e.method} {e.route ?? 'Tanımlı bir sayfayla eşleşmedi'}
                      </p>
                    </details>
                  </div>
                  <div>
                    <time>{when(e.at)}</time>
                    <button
                      className="ss-button ss-button--ghost ss-button--sm"
                      onClick={() => {
                        setSource(e.source);
                        setCount(12);
                      }}
                    >
                      Kaynak {origin(e)} · Aynı kaynağı göster
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {selected.length > count ? (
              <button className="ss-button" onClick={() => setCount((n) => n + 25)}>
                Daha fazla göster
              </button>
            ) : null}
          </>
        )}
      </PanelBody>
    </Panel>
  );
}
