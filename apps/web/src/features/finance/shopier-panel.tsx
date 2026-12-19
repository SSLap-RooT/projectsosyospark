'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  shopierProductUrl,
  shopierSettings,
  type ShopierSettings,
  type ShopierAction,
} from '@sosyospark/contracts';
import { formatDateTime, formatMoney } from '../../components/format';
import { InlineAlert, Panel, PanelBody, PanelHead, StatusTag } from '../../components/ui';
import styles from './shopier.module.css';

const errors: Record<string, string> = {
  SHOPIER_IN_PROGRESS:
    'Yarım kalan ürün oluşturma işlemini kontrol edin. Kilidi kaldırmak için en az iki dakika bekleyin.',
  SHOPIER_AUTH:
    'Shopier anahtarı kabul etmedi (401). Hesap Yönetimi bölümünden aldığınız kişisel erişim anahtarını kontrol edin.',
  SHOPIER_ORDERS_ACCESS:
    'Shopier siparişlerin okunmasına izin vermedi (403). Sipariş erişimi her iki mod için de gerekli.',
  SHOPIER_ORDER_DETAIL_ACCESS:
    'Shopier sipariş ayrıntısını açmadı (403). Ödeme doğrulanamadığı için hak verilmedi.',
  SHOPIER_PRODUCTS_ACCESS:
    'Shopier ürünleri okumaya izin vermedi (403). Manuel ürün modunu kullanabilirsiniz. Mevcut ayarlar korundu.',
  SHOPIER_WRITE_ACCESS:
    'Shopier ürün oluşturma veya güncelleme izni vermedi (403). Manuel ürün modunu kullanabilirsiniz.',
  SHOPIER_STOCK: 'Shopier’de etkin bir ürünün stoğu tükenmiş. Stoğu kontrol edin.',
  SHOPIER_MODE: 'Ürün yönetim modu bu işleme uygun değil. Güncel ayarları kontrol edin.',
  SHOPIER_STALE: 'Ürün veya fiyat değişmiş. Güncel numarayı ve fiyatı yeniden kontrol edin.',
  SHOPIER_TEST_ORDER:
    'Test siparişi doğrulanamadı. Not SS-TEST, tutar 1,00 TL, ürün tek adet dijital ve ödeme tamamlanmış olmalı.',
  SHOPIER_RESPONSE: 'Shopier beklenen biçimde yanıt vermedi. Lütfen daha sonra yeniden deneyin.',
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

function ManualLink({
  item,
  onConfirm,
}: {
  item: ShopierSettings['offers'][number];
  onConfirm: (action: ShopierAction) => void;
}) {
  const [entry, setEntry] = useState(item.productId ?? '');
  const [accepted, setAccepted] = useState(false);
  const match =
    /^(?:https:\/\/(?:www\.)?shopier\.com\/(?:[A-Za-z0-9_-]+\/)?)?([1-9]\d{0,39})\/?$/i.exec(
      entry.trim(),
    );
  const id = match?.[1];
  return (
    <details open={!!item.productId && !item.syncedAt}>
      <summary>
        {!item.productId
          ? 'Manuel ürün bağla'
          : !item.syncedAt
            ? 'Fiyatı ve ürünü onayla'
            : 'Ürünü kontrol et veya değiştir'}
      </summary>
      <form
        className={styles.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (!id || !accepted) return;
          if (
            window.confirm(
              `${item.title} için ${id} numaralı ürünü ${formatMoney(item.priceKurus, 'tr')} fiyatıyla onaylıyor musunuz?`,
            )
          )
            onConfirm({
              action: 'manualLink',
              sku: item.sku,
              productId: id,
              previousProductId: item.productId,
              priceKurus: item.priceKurus,
              confirmed: true,
            });
        }}
      >
        <label className="ss-label">
          Shopier ürün numarası veya bağlantısı
          <input
            name="product"
            required
            maxLength={240}
            autoComplete="off"
            value={entry}
            onChange={(e) => {
              setEntry(e.target.value);
              setAccepted(false);
            }}
          />
        </label>
        {id ? (
          <a target="_blank" rel="noopener noreferrer" href={shopierProductUrl(id)}>
            Shopier’de {id} numaralı ürünü aç ↗
          </a>
        ) : (
          <small>
            {entry
              ? 'Geçerli bir Shopier ürün numarası girin.'
              : 'Ürün numarasını veya shopier.com ile başlayan doğrudan ürün bağlantısını yapıştırın.'}
          </small>
        )}
        <label className={styles.check}>
          <input
            required
            type="checkbox"
            disabled={!id}
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span>
            Ürünün mağazama ait, dijital, stokta, indirimsiz ve seçeneksiz olduğunu, ödeme tutarının{' '}
            {formatMoney(item.priceKurus, 'tr')} olduğunu kontrol ettim.
          </span>
        </label>
        <button disabled={!accepted || !id} className="ss-button ss-button--secondary">
          Ürünü ve fiyatı onayla
        </button>
      </form>
    </details>
  );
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
  const manual = settings?.mode === 'manual';
  const ready = settings?.offers.filter((o) => o.productId && o.syncedAt).length ?? 0;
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
                <StatusTag tone="neutral">
                  {manual ? 'Manuel ürün yönetimi' : 'Otomatik ürün yönetimi'}
                </StatusTag>
                <span>{settings.pending} ödeme bekleniyor</span>
              </div>
              <div className={styles.row}>
                <strong>{settings.enabled ? 'Web satışları açık' : 'Web satışları kapalı'}</strong>
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  disabled={!settings.enabled && (!settings.connected || !ready)}
                  onClick={() =>
                    void run(
                      [{ action: 'enable', enabled: !settings.enabled }],
                      settings.enabled
                        ? 'Yeni kod oluşturma kapatıldı. Mevcut siparişler kontrol edilmeye devam edecek.'
                        : 'Onaylı ve etkin ürünlerde satış açıldı.',
                    )
                  }
                >
                  {settings.enabled ? 'Satışları durdur' : 'Satışları aç'}
                </button>
              </div>
            </div>
            {settings.connected ? (
              <div className={styles.card}>
                <h2>{manual ? 'Manuel ürün yönetimi' : 'Otomatik ürün yönetimi'}</h2>
                <p>
                  {manual
                    ? 'Ürünleri ve fiyatları Shopier’de siz düzenlersiniz. Burada ürün numarasını ve fiyatı onaylarsınız.'
                    : 'SosyoSpark, ürünleri Shopier’den kontrol eder ve bağlı ürünlerde fiyatı günceller.'}{' '}
                  Sipariş doğrulaması her iki modda da otomatiktir.
                </p>
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  onClick={() => {
                    if (
                      window.confirm(
                        manual
                          ? 'Bağlı ürünler ve fiyatlar Shopier’den kontrol edilecek. Başarılı olursa satışlar yeniden açılana kadar duracak. Devam edilsin mi?'
                          : 'Ürün numaraları korunacak. Her ürünün fiyatını manuel onaylayıp satışları yeniden açmanız gerekecek. Devam edilsin mi?',
                      )
                    )
                      void run(
                        [{ action: 'mode', mode: manual ? 'automatic' : 'manual' }],
                        manual
                          ? 'Otomatik moda geçildi. Satışları tekrar açabilirsiniz.'
                          : 'Manuel moda geçildi. Bağlı ürünleri kontrol edip onaylayın.',
                      );
                  }}
                >
                  {manual ? 'Otomatik moda geç' : 'Manuel moda geç'}
                </button>
              </div>
            ) : null}
            <details className={styles.card} open={!settings.connected}>
              <summary>Shopier bağlantısı</summary>
              <form
                className={styles.stack}
                onSubmit={(e) => {
                  const token = field(e, 'token');
                  const mode = settings.connected
                    ? settings.mode
                    : field(e, 'mode') === 'automatic'
                      ? 'automatic'
                      : 'manual';
                  if (
                    settings.connected &&
                    !window.confirm(
                      'Anahtar güncellendiğinde yeni satışlar durur. Manuel modda kayıtlı ürünleri tekrar onaylamanız gerekir. Bağlantıyı kontrol edip satışları tekrar açmanız gerekir. Devam edilsin mi?',
                    )
                  )
                    return;
                  e.currentTarget.reset();
                  void run(
                    [{ action: 'connect', token, mode }],
                    mode === 'manual'
                      ? 'Sipariş listesi okundu. Satışa açılacak her ürünü numarası ve fiyatıyla onaylayın.'
                      : 'Otomatik bağlantı doğrulandı. Ürünleri kontrol ettikten sonra satışları açabilirsiniz.',
                  );
                }}
              >
                {!settings.connected ? (
                  <fieldset className={styles.modes}>
                    <legend>Ürünleri nasıl yönetmek istiyorsunuz?</legend>
                    <label className={styles.check}>
                      <input type="radio" name="mode" value="manual" defaultChecked />
                      <span>
                        <strong>Manuel</strong>
                        <br />
                        Shopier’de oluşturduğunuz ürünü numarasıyla bağlayın. Yalnızca sipariş
                        erişimi gerekir.
                      </span>
                    </label>
                    <label className={styles.check}>
                      <input type="radio" name="mode" value="automatic" />
                      <span>
                        <strong>Otomatik</strong>
                        <br />
                        Ürünleri bu panelden oluşturun ve fiyatları eşitleyin. Shopier ürün okuma ve
                        yazma izni gerekir.
                      </span>
                    </label>
                  </fieldset>
                ) : null}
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
                  Kimseyle paylaşmayın. Her iki modda da ödeme doğrulaması için siparişler okunur.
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
                Premium bölümünden değiştirin. Mobil mağaza fiyatları ayrı kalır.
                {manual
                  ? ' Fiyat değişince o paket satışa kapanır. Shopier’de tutarı güncelleyin, ardından burada tekrar onaylayın.'
                  : ' Bağlı ürünlerde fiyat, Shopier tarafından doğrulandıktan sonra kaydedilir.'}
              </p>
              {!manual && pending.length ? (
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
              {manual ? (
                <small>
                  Shopier’de sipariş notu alanının açık olduğundan emin olun. Ürün ve stok bilgileri
                  bu modda otomatik kontrol edilmez.
                </small>
              ) : (
                <small>
                  Yeni ürünler site logosu, 9.999 adet stok ve özel listeleme ile oluşturulur.
                  Shopier’de görünürlük, stok ve vergi ayarlarını satıştan önce inceleyin.
                </small>
              )}
            </div>
            <div className={styles.grid}>
              {settings.offers.map((item) => (
                <section
                  key={`${settings.mode}-${item.sku}-${item.productId}-${item.priceKurus}-${item.syncedAt}`}
                  className={styles.card}
                >
                  <div className={styles.row}>
                    <h3>{item.title}</h3>
                    <StatusTag tone={item.available ? 'success' : 'neutral'}>
                      {item.available
                        ? 'Satışta'
                        : item.productId
                          ? item.syncedAt
                            ? 'Bağlı'
                            : 'Onay bekliyor'
                          : 'Bağlanmadı'}
                    </StatusTag>
                  </div>
                  <strong className={styles.price}>{formatMoney(item.priceKurus, 'tr')}</strong>
                  {item.productId ? (
                    <small>
                      Ürün no {item.productId}
                      {item.syncedAt ? (
                        <>
                          {' '}
                          · {manual ? 'Son onay' : 'Son eşitleme'}{' '}
                          {formatDateTime(item.syncedAt, 'tr')}
                        </>
                      ) : null}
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
                            `${item.title} paketinin web fiyatı ${formatMoney(priceKurus, 'tr')} olarak değiştirilsin mi?${manual && item.productId ? ' Bu paketin satışı tekrar onaylayana kadar duracak.' : ''}`,
                          )
                        )
                          void run(
                            [{ action: 'price', mode: settings.mode, sku: item.sku, priceKurus }],
                            item.productId
                              ? manual
                                ? 'Web fiyatı kaydedildi. Shopier fiyatını kontrol edip onaylayın.'
                                : 'Web ve Shopier fiyatları eşitlendi.'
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
                  {manual ? (
                    settings.connected ? (
                      <ManualLink
                        item={item}
                        onConfirm={(action) =>
                          void run([action], 'Ürün ve fiyat manuel olarak onaylandı.')
                        }
                      />
                    ) : null
                  ) : (
                    <>
                      {item.productId ? (
                        <button
                          className="ss-button ss-button--secondary"
                          type="button"
                          onClick={() =>
                            void run(
                              [{ action: 'sync', sku: item.sku }],
                              'Shopier fiyatı doğrulandı.',
                            )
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
                            Shopier fiyatı yukarıdakiyle aynı olmalı. Dijital, indirimsiz,
                            seçeneksiz bir ürün kullanın.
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
                    </>
                  )}
                  {item.productId ? (
                    <button
                      type="button"
                      className="ss-button ss-button--secondary"
                      onClick={() => {
                        if (
                          item.productId &&
                          window.confirm(
                            'Paket satıştan kalkacak. Mağazadaki ürün silinmeyecek ve daha önce oluşturulan kodlar kontrol edilmeye devam edecek. Bağlantı kaldırılsın mı?',
                          )
                        )
                          void run(
                            [{ action: 'unlink', sku: item.sku, productId: item.productId }],
                            'Ürün bağlantısı kaldırıldı.',
                          );
                      }}
                    >
                      Bağlantıyı kaldır
                    </button>
                  ) : null}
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
            <details className={styles.card}>
              <summary>1 TL test siparişini kontrol et</summary>
              <p>
                İsteğe bağlı bu kontrol ödeme başlatmaz ve hak vermez. Normal paket fiyatlarını
                değiştirmeyin. Ayrı bir dijital ürüne ait, sipariş notu tam olarak{' '}
                <strong>SS-TEST</strong> olan 1,00 TL tutarındaki tek ürünlü, ödenmiş siparişi
                kontrol eder.
              </p>
              <form
                className={styles.row}
                onSubmit={(e) => {
                  const productId = field(e, 'product'),
                    orderId = field(e, 'order');
                  void run(
                    [{ action: 'checkTestOrder', orderId, productId }],
                    'Shopier sipariş ayrıntısı okundu. Ürün, SS-TEST notu ve 1,00 TL ödeme doğrulandı. Hak verilmedi.',
                  );
                }}
              >
                <label className="ss-label">
                  Test ürün numarası
                  <input name="product" inputMode="numeric" required pattern="[1-9][0-9]{0,39}" />
                </label>
                <label className="ss-label">
                  Test sipariş numarası
                  <input name="order" inputMode="numeric" required pattern="[1-9][0-9]{0,39}" />
                </label>
                <button className="ss-button ss-button--secondary" disabled={!settings.connected}>
                  Test siparişini kontrol et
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
