'use client';
import { useState, useEffect, useCallback } from 'react';
import { Panel, PanelBody, PanelHead } from '../../components/ui';
import { useIsSuperAdmin } from './admin-role';

type Activity = {
  kind: string;
  area: string;
  at: number;
  source: string;
  status: number;
  bot: boolean;
};
type Report = {
  events: Activity[];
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
export function AdminSecurity() {
  const allowed = useIsSuperAdmin();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState('all');
  const [hours, setHours] = useState(24);
  const [count, setCount] = useState(12);
  const [source, setSource] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/v1/admin/security-events', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!r.ok) throw new Error();
      const data: Report = await r.json();
      if (!Array.isArray(data.events)) throw new Error();
      setReport(data);
      setError(false);
    } catch {
      setReport(null);
      setError(true);
    }
  }, []);
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);
  if (!allowed) return null;
  const all = (report?.events ?? []).filter((e) => e.at >= Date.now() - 3600000 * hours);
  const failed = all.filter((e) => ['login', 'invalid'].includes(e.kind));
  const selected = all.filter(
    (e) =>
      (filter === 'all' || (filter === 'auto' ? e.bot : e.kind === filter)) &&
      (!source || e.source === source),
  );
  const host = report?.host;
  const origin = (event: Activity) => 1 + all.findIndex((v) => v.source === event.source);
  return (
    <Panel>
      <PanelHead
        title="Güvenlik ve erişim hareketleri"
        description="Uygulamada en fazla yedi gün boyunca tutulan son 2.000 güvenlik olayı. Saatler Türkiye saatidir."
      />
      <PanelBody>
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
              {[1, 24, 168].map((h) => (
                <option key={h} value={h}>
                  {h === 168 ? 'Son yedi gün' : 'Son ' + h + ' saat'}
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
          <button className="ss-button ss-button--ghost" onClick={() => void load()}>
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
            <h2>Seçili sürenin tamamı · uygulama</h2>
            <p>
              Liste filtreleri özeti değiştirmez. Site ve uygulama aynı isteği kaydetmiş olabilir.
              Sayıları toplamayın.
            </p>
            {report.events.length >= 2000 ? (
              <p role="status">
                Kayıt sınırına ulaşıldı. En eski uygulama kaydı{' '}
                {when(Math.min(...report.events.map((e) => e.at)))}. Önceki olaylar eksik olabilir.
              </p>
            ) : null}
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
              gruplar ve günlük değişir.
            </p>
            <strong>Filtreye uyanlar · {selected.length} kayıt bulundu</strong>
            <ul className="adm-sec-list">
              {selected.slice(0, count).map((e, i) => (
                <li key={i}>
                  <div>
                    <strong>{labels[e.kind] ?? 'Güvenlik olayı'}</strong>{' '}
                    {e.bot && e.kind !== 'bot' ? <span> · Olası bot</span> : null}
                    <p>
                      {areas[e.area] ?? 'Site'} · {outcome(e.status)}
                    </p>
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
