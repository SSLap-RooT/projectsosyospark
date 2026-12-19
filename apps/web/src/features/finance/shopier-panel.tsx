'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { shopierSettings, type ShopierSettings, type ShopierAction } from '@sosyospark/contracts';
import { formatDateTime, formatMoney } from '../../components/format';
import { InlineAlert, Panel, PanelBody, PanelHead, StatusTag } from '../../components/ui';
import styles from './shopier.module.css';

const errors: Record<string, string> = {
  SHOPIER_IN_PROGRESS: 'Ürün oluşturma işleminin üzerinden en az iki dakika geçmesini bekleyin.',
  SHOPIER_ACCESS: 'Anahtarı ve Shopier izinlerini kontrol edin.',
  SHOPIER_CONNECT: 'Önce Shopier hesabınızı bağlayın.',
  SHOPIER_RATE_LIMIT: 'Shopier istek sınırına ulaşıldı. Daha sonra tekrar deneyin.',
  SHOPIER_PRODUCT:
    'Ürün dijital, TL cinsinden, indirimsiz ve seçeneksiz olmalı. Ürün numarasını kontrol edin.',
  SHOPIER_DUPLICATE: 'Bu ürün zaten başka bir pakete bağlı.',
  SHOPIER_PRICE:
    'Fiyatlar eşleşmiyor. İlk bağlantıda Shopier fiyatını buradaki tutarla aynı yapın. Bağlı üründe fiyatı yeniden eşitleyin.',
  SHOPIER_LINK_REQUIRED:
    'Önce etkin bir ürün bağlayın. Önceki oluşturma yarıda kaldıysa Shopier ürünlerinizi kontrol edin.',
  SHOPIER_ORDER:
    'Sipariş doğrulanamadı. Sipariş notunu, ödeme zamanını, ürünü, adedi ve tutarı kontrol edin.',
  SHOPIER_UNREACHABLE:
    'Shopier yanıt vermedi. Yeni ürün oluşturmadan önce mağazanızı kontrol edin.',
  SHOPIER_REQUEST_FAILED:
    'Shopier işlemi kabul etmedi. Ürün numarasını ve hesap izinlerini kontrol edin.',
};
const endpoint = '/api/v1/admin/finance/shopier';
async function request(action?: ShopierAction) {
  const response = await fetch(endpoint, {
    cache: 'no-store',
    ...(action
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        }
      : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      errors[data.code] ?? 'İşlem yapılamadı. Yetkinizi ve girdiğiniz bilgileri kontrol edin.',
    );
  return shopierSettings.parse(data);
}
function field(e: FormEvent<HTMLFormElement>, name: string) {
  e.preventDefault();
  return String(new FormData(e.currentTarget).get(name) ?? '').trim();
}
function readPrice(input: string) {
  if (!/^\d{1,8}([.,]\d{1,2})?$/.test(input)) return null;
  const [whole, cents = ''] = input.replace(',', '.').split('.');
  const value = BigInt(whole!) * 100n + BigInt(cents.padEnd(2, '0'));
  return value > 0n ? value.toString() : null;
}

export function ShopierPanel() {
  const message = useRef<HTMLDivElement>(null);
  const [settings, setSettings] = useState<ShopierSettings | null>(null);
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void request()
      .then((s) => {
        if (live) setSettings(s);
      })
      .catch(() => {
        if (live) setError('Ayarlar yüklenemedi. Sayfayı yenileyin.');
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (error || notice) message.current?.focus();
  }, [error, notice]);
  async function run(actions: ShopierAction[], success: string) {
    if (busy || !actions.length) return;
    setError('');
    setNotice('');
    setBusy(true);
    let done = 0;
    try {
      for (const action of actions) {
        setSettings(await request(action));
        done++;
      }
      setNotice(success);
    } catch (e) {
      setError(
        (done ? `${done} ürün oluşturuldu. ` : '') +
          (e instanceof Error && Object.values(errors).includes(e.message)
            ? e.message
            : 'İşlem tamamlanamadı. Ayarları ve Shopier mağazanızı kontrol edin.'),
      );
      try {
        setSettings(await request());
      } catch {
        /* keep the last verified prices */
      }
    } finally {
      setBusy(false);
    }
  }
  const pending = settings?.offers.filter((o) => !o.productId && !o.creating) ?? [];
  const linked = settings?.offers.filter((o) => o.productId).length ?? 0;
  return (
    <Panel>
      <PanelHead
        title="Shopier ayarları"
        description="Web üzerinden satılan katılım hakları ve Premium üyelikler"
      />
      <PanelBody>
        <div tabIndex={-1} ref={message} aria-live="polite">
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
        </div>
        {!settings ? (
          error ? null : (
            <p role="status">Ayarlar yükleniyor…</p>
          )
        ) : (
          <fieldset className={styles.stack} disabled={busy} aria-busy={busy}>
            <div className={styles.banner}>
              <div className={styles.row}>
                <StatusTag tone={settings.connected ? 'success' : 'neutral'}>
                  {settings.connected ? 'Hesap bağlı' : 'Hesap bağlanmadı'}
                </StatusTag>
                <strong>
                  {linked} / {settings.offers.length} ürün bağlı
                </strong>
                <span>{settings.pending} ödeme bekleniyor</span>
              </div>
              <div className={styles.row}>
                <strong>{settings.enabled ? 'Web satışları açık' : 'Web satışları kapalı'}</strong>
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  disabled={!settings.enabled && (!settings.connected || !linked)}
                  onClick={() =>
                    void run(
                      [{ action: 'enable', enabled: !settings.enabled }],
                      settings.enabled
                        ? 'Yeni kod oluşturma kapatıldı. Mevcut siparişler kontrol edilmeye devam edecek.'
                        : 'Bağlı ürünlerde satış açıldı.',
                    )
                  }
                >
                  {settings.enabled ? 'Satışları durdur' : 'Satışları aç'}
                </button>
              </div>
            </div>
            <details className={styles.card} open={!settings.connected}>
              <summary>Shopier bağlantısı</summary>
              <form
                className={styles.stack}
                onSubmit={(e) => {
                  const token = field(e, 'token');
                  if (
                    settings.connected &&
                    !window.confirm(
                      'Anahtar güncellendiğinde yeni satışlar durur. Bağlantıyı kontrol edip satışları tekrar açmanız gerekir. Devam edilsin mi?',
                    )
                  )
                    return;
                  e.currentTarget.reset();
                  void run(
                    [{ action: 'connect', token }],
                    'Bağlantı doğrulandı. Ürünleri kontrol ettikten sonra satışları açabilirsiniz.',
                  );
                }}
              >
                <p>
                  Shopier’de Hesap → Hesap güvenliği bölümünden iki aşamalı doğrulamayı açın. Sonra
                  Hesap bölümünden bir{' '}
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href="https://developer.shopier.com/docs/creating-and-using-pats"
                  >
                    kişisel erişim anahtarı
                  </a>{' '}
                  oluşturun. Anahtar bir kez gösterilir ve mağazanıza geniş erişim verebilir.
                  Kimseyle paylaşmayın. SosyoSpark ürünlerinizi okur ve günceller, yeni ürün
                  oluşturur ve siparişlerinizi okur.
                </p>

                <label className="ss-label">
                  Kişisel erişim anahtarı
                  <input
                    type="password"
                    autoComplete="new-password"
                    spellCheck={false}
                    name="token"
                    minLength={12}
                    maxLength={2048}
                    required
                  />
                </label>
                <button className="ss-button ss-button--secondary">
                  Bağlantıyı doğrula ve kaydet
                </button>
              </form>
            </details>
            <div className={styles.stack}>
              <h2>Ürünler ve web fiyatları</h2>
              <p>
                Katılım paketlerinin toplam fiyatını TL olarak girin. Premium fiyatlarını Yönetim →
                Premium bölümünden değiştirin. Bağlı ürünlerin fiyatı Shopier’de doğrulandıktan
                sonra kaydedilir. Mobil mağaza fiyatları ayrı kalır.
              </p>
              {pending.length ? (
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={!settings.connected}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Shopier hesabında ${pending.length} dijital ürün oluşturulacak. Mevcut ürünleri önce numaralarıyla bağlayın. Devam edilsin mi?`,
                      )
                    )
                      void run(
                        pending.map((p) => ({ action: 'create', sku: p.sku })),
                        'Yeni ürünler oluşturuldu ve bağlandı.',
                      );
                  }}
                >
                  Eksik ürünleri Shopier’de oluştur ({pending.length})
                </button>
              ) : null}
              <small>
                Yeni ürünler site logosu, 9.999 adet stok ve özel listeleme ile oluşturulur.
                Shopier’de görünürlük, stok ve vergi ayarlarını satıştan önce inceleyin.
              </small>
            </div>
            <div className={styles.grid}>
              {settings.offers.map((item) => (
                <section key={item.sku} className={styles.card}>
                  <div className={styles.row}>
                    <h3>{item.title}</h3>
                    <StatusTag tone={item.available ? 'success' : 'neutral'}>
                      {item.available ? 'Satışta' : item.productId ? 'Bağlı' : 'Bağlanmadı'}
                    </StatusTag>
                  </div>
                  <strong className={styles.price}>{formatMoney(item.priceKurus, 'tr')}</strong>
                  {item.productId ? (
                    <small>
                      Ürün no {item.productId} · Son eşitleme {formatDateTime(item.syncedAt, 'tr')}
                    </small>
                  ) : null}
                  {item.sku.startsWith('rights-') ? (
                    <form
                      className={styles.row}
                      onSubmit={(e) => {
                        const priceKurus = readPrice(field(e, 'price'));
                        if (!priceKurus) {
                          setError('Pozitif bir tutar girin. Örneğin 249,90');
                          return;
                        }
                        if (
                          window.confirm(
                            `${item.title} paketinin web fiyatı ${formatMoney(priceKurus, 'tr')} olarak değiştirilsin mi?`,
                          )
                        )
                          void run(
                            [{ action: 'price', sku: item.sku, priceKurus }],
                            item.productId
                              ? 'Web ve Shopier fiyatları eşitlendi.'
                              : 'Paket fiyatı kaydedildi.',
                          );
                      }}
                    >
                      <label className="ss-label">
                        Paket fiyatı (TL)
                        <input
                          key={item.priceKurus}
                          name="price"
                          inputMode="decimal"
                          maxLength={11}
                          required
                          defaultValue={item.priceKurus.padStart(3, '0').replace(/(\d{2})$/, ',$1')}
                        />
                      </label>
                      <button className="ss-button ss-button--secondary">Fiyatı kaydet</button>
                    </form>
                  ) : null}
                  {item.creating ? (
                    <>
                      <InlineAlert>
                        Oluşturma sonucu bekleniyor. Shopier’de ürün varsa numarasıyla bağlayın.
                        Ürün oluşmadıysa iki dakika sonra kilidi kaldırabilirsiniz.
                      </InlineAlert>
                      <button
                        type="button"
                        className="ss-button ss-button--secondary"
                        onClick={() => {
                          if (
                            window.confirm(
                              'Shopier mağazanızda bu ürünün oluşmadığını kontrol ettiniz mi?',
                            )
                          )
                            void run(
                              [{ action: 'release', sku: item.sku }],
                              'Oluşturma kilidi kaldırıldı.',
                            );
                        }}
                      >
                        Oluşturma kilidini kaldır
                      </button>
                    </>
                  ) : null}
                  {item.productId ? (
                    <button
                      className="ss-button ss-button--secondary"
                      type="button"
                      onClick={() =>
                        void run([{ action: 'sync', sku: item.sku }], 'Shopier fiyatı doğrulandı.')
                      }
                    >
                      Fiyatı yeniden eşitle
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ss-button ss-button--secondary"
                      disabled={!settings.connected || item.creating}
                      onClick={() => {
                        if (window.confirm(`Shopier’de ${item.title} oluşturulsun mu?`))
                          void run(
                            [{ action: 'create', sku: item.sku }],
                            'Ürün oluşturuldu ve bağlandı.',
                          );
                      }}
                    >
                      Shopier’de oluştur
                    </button>
                  )}
                  <details>
                    <summary>
                      {item.productId ? 'Bağlı ürünü değiştir' : 'Mevcut ürünü bağla'}
                    </summary>
                    <form
                      className={styles.stack}
                      onSubmit={(e) => {
                        const productId = field(e, 'product');
                        if (
                          window.confirm(
                            `${productId} numaralı Shopier ürünü ${item.title} ile eşleştirilsin mi?`,
                          )
                        )
                          void run(
                            [{ action: 'link', sku: item.sku, productId }],
                            'Ürün doğrulandı ve bağlandı.',
                          );
                      }}
                    >
                      <small>
                        Shopier fiyatı yukarıdakiyle aynı olmalı. Dijital, indirimsiz, seçeneksiz
                        bir ürün kullanın.
                      </small>
                      <label className="ss-label">
                        Shopier ürün numarası
                        <input
                          name="product"
                          inputMode="numeric"
                          required
                          pattern="[1-9][0-9]{0,39}"
                        />
                      </label>
                      <button
                        disabled={!settings.connected}
                        className="ss-button ss-button--secondary"
                      >
                        Kontrol et ve bağla
                      </button>
                    </form>
                  </details>
                </section>
              ))}
            </div>
            <details className={styles.card}>
              <summary>Sipariş doğrulama</summary>
              <p>
                Bekleyen ödemeler yaklaşık 30 saniyede bir otomatik kontrol edilir. Gecikme olursa
                sipariş numarasıyla yeniden kontrol edebilirsiniz. Sipariş notundaki kod, ürün,
                adet, tutar ve ödeme durumu eşleşmelidir.
              </p>
              <form
                className={styles.row}
                onSubmit={(e) => {
                  const orderId = field(e, 'order');
                  void run(
                    [{ action: 'verify', orderId }],
                    'Sipariş doğrulandı. Daha önce teslim edildiyse ikinci kez hak verilmedi.',
                  );
                }}
              >
                <label className="ss-label">
                  Shopier sipariş numarası
                  <input name="order" inputMode="numeric" required pattern="[1-9][0-9]{0,39}" />
                </label>
                <button disabled={!settings.connected} className="ss-button ss-button--secondary">
                  Siparişi doğrula
                </button>
              </form>
            </details>
            {busy ? <p role="status">Shopier ile iletişim kuruluyor…</p> : null}
          </fieldset>
        )}
      </PanelBody>
    </Panel>
  );
}
