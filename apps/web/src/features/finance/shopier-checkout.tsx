'use client';

import { useEffect, useRef, useState } from 'react';
import {
  checkoutTermsVersion,
  shopierOffer,
  shopierTicket,
  type ShopierOffer,
  type ShopierTicket,
  type ShopierSku,
} from '@sosyospark/contracts';
import { formatMoney } from '../../components/format';
import { CheckoutLegal } from '../legal/checkout-legal';
import { InlineAlert } from '../../components/ui';
import type { Locale } from '../locale';
import styles from './shopier.module.css';

const copy = {
  tr: {
    terms: 'Mesafeli Satış Sözleşmesi’ni',
    delivery: 'Teslimat ve İade Şartları’nı',
    accept: 'okudum ve kabul ediyorum.',
    required: 'Zorunlu adım',
    paste: 'Bu kodu Shopier’de “Sipariş notu” alanına yapıştır.',
    missing: 'Kod yoksa ödeme hesabınla otomatik olarak eşleştirilemez.',
    agreement: 'Ödeme öncesi onaylar',
    pay: 'Ödeme kodu oluştur',
    lead: 'Kodunu başkalarıyla paylaşma. Kodu kopyala ve Shopier’de sipariş notuna yapıştır. Sepette yalnızca bu paketten bir adet olmalı. Shopier’de ürün veya toplam tutar farklıysa ödeme yapma.',
    copy: 'Kodu kopyala',
    copied: 'Kopyalandı',
    manual: 'Kodu seçip elle kopyalayabilirsin.',
    open: 'Shopier’de öde',
    pending: 'Ödeme bekleniyor. Sipariş otomatik kontrol edilir. Ödediysen tekrar ödeme yapma.',
    done: 'Ödeme doğrulandı. Satın aldığın haklar hesabına eklendi.',
    refresh: 'Hesabımı yenile',
    error: 'İşlem başlatılamadı. Güncel fiyatı görmek için sayfayı yenile.',
    disabled: 'Bu paket şu anda satışa kapalı.',
    expires: 'Kodu kullanmak için son saat',
    expired:
      'Kodun süresi doldu. Ödeme yaptıysan yeniden ödeme yapmadan sipariş numaranla destek iste.',
    help: 'Destek iste',
    failed: 'Ödeme durumu yüklenemedi. Otomatik kontrol devam ediyor.',
  },
  en: {
    terms: 'Distance sales agreement',
    delivery: 'Delivery and return terms',
    accept: 'I have read and agree to these terms.',
    required: 'Required step',
    paste: 'Paste this code into the Shopier “Order note” field.',
    missing: 'Without the code we cannot match the payment to your account automatically.',
    agreement: 'Checkout agreements',
    pay: 'Generate payment code',
    lead: 'Copy this code into your Shopier order note. Buy one unit of this product only. Do not pay if the product or total differs.',
    copy: 'Copy code',
    copied: 'Copied',
    manual: 'Select and copy the code manually.',
    open: 'Pay on Shopier',
    pending: 'Awaiting payment. Orders are checked automatically. Do not pay twice.',
    done: 'Payment confirmed. Your purchase has been applied.',
    refresh: 'Refresh account',
    error: 'Could not start checkout. Refresh for current pricing.',
    disabled: 'Currently unavailable.',
    expires: 'Use code by',
    expired: 'Code expired. If you paid, contact support with your order number before retrying.',
    help: 'Contact support',
    failed: 'Status unavailable. Automatic checking continues.',
  },
  de: {
    terms: 'Fernabsatzvertrag',
    delivery: 'Liefer- und Rückgabebedingungen',
    accept: 'Ich habe die Bedingungen gelesen und akzeptiere sie.',
    required: 'Erforderlich',
    paste: 'Füge diesen Code bei Shopier in die Bestellnotiz ein.',
    missing: 'Ohne Code kann die Zahlung nicht automatisch deinem Konto zugeordnet werden.',
    agreement: 'Zustimmung vor dem Kauf',
    pay: 'Zahlungscode erstellen',
    lead: 'Kopiere den Code in die Bestellnotiz bei Shopier. Kaufe nur ein Stück dieses Produkts. Bei abweichendem Produkt oder Gesamtpreis nicht bezahlen.',
    copy: 'Code kopieren',
    copied: 'Kopiert',
    manual: 'Code bitte manuell kopieren.',
    open: 'Bei Shopier bezahlen',
    pending: 'Zahlung ausstehend. Wir prüfen automatisch. Bitte nicht erneut bezahlen.',
    done: 'Zahlung bestätigt. Der Kauf wurde gutgeschrieben.',
    refresh: 'Konto aktualisieren',
    error: 'Zahlung nicht verfügbar. Seite für aktuelle Preise neu laden.',
    disabled: 'Derzeit nicht verfügbar.',
    expires: 'Gültig bis',
    expired: 'Code abgelaufen. Nach Zahlung den Support mit der Bestellnummer kontaktieren.',
    help: 'Support kontaktieren',
    failed: 'Status nicht verfügbar. Prüfung läuft weiter.',
  },
};
export function useShopierOffers() {
  const [offers, setOffers] = useState<ShopierOffer[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/v1/purchases/shopier/catalog', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return shopierOffer.array().parse(await r.json());
      })
      .then(setOffers)
      .catch(() => {
        if (!controller.signal.aborted) setOffers([]);
      });
    return () => controller.abort();
  }, []);
  return offers;
}

export function ShopierCheckoutForm({
  sku,
  organizationProfilePublicId,
  offer,
  locale = 'tr',
  onBusyChange,
  showTotal = true,
}: {
  sku: ShopierSku;
  organizationProfilePublicId?: string;
  offer: ShopierOffer | undefined;
  locale?: Locale;
  onBusyChange?: (value: boolean) => void;
  showTotal?: boolean;
}) {
  const t = copy[locale];
  const notice = useRef<HTMLElement>(null);
  const [sale, setSale] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [ticket, setTicket] = useState<ShopierTicket | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [copied, setCopied] = useState('');
  const [state, setState] = useState<'waiting' | 'done' | 'expired' | 'failed'>('waiting');
  useEffect(() => {
    if (!ticket) return;
    notice.current?.focus();
    let active = true,
      timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const response = await fetch('/api/v1/purchases/' + ticket.publicId, { cache: 'no-store' });
        if (!response.ok) throw Error();
        const { status } = await response.json();
        if (!active) return;
        if (status === 'succeeded') {
          setState('done');
          return;
        }
        if (Date.now() >= Date.parse(ticket.expiresAt)) {
          setState('expired');
          return;
        }
        setState('waiting');
      } catch {
        if (active) {
          if (Date.now() >= Date.parse(ticket.expiresAt)) {
            setState('expired');
            return;
          }
          setState('failed');
        }
      }
      if (active) timer = setTimeout(() => void check(), 10000);
    };
    void check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [ticket]);
  async function begin() {
    if (!offer?.available || busy || !sale || !delivery) return;
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    try {
      const response = await fetch('/api/v1/purchases/shopier', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku,
          organizationProfilePublicId,
          agreements: { distanceSale: sale, delivery, version: checkoutTermsVersion },
          expectedPriceKurus: offer.priceKurus,
        }),
      });
      if (!response.ok) throw Error();
      setTicket(shopierTicket.parse(await response.json()));
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  if (!offer?.available) return <p role="status">{t.disabled}</p>;
  if (state === 'done')
    return (
      <div className={styles.stack}>
        <InlineAlert tone="success">{t.done}</InlineAlert>
        <button
          type="button"
          className="ss-button ss-button--primary"
          onClick={() => window.location.reload()}
        >
          {t.refresh}
        </button>
      </div>
    );
  return (
    <div className={styles.stack}>
      {showTotal ? (
        <p className="purchase-checkout__total">
          Ödeme toplamı <strong>{formatMoney(offer.priceKurus, locale)}</strong>
        </p>
      ) : null}
      {!ticket ? <p>{t.lead}</p> : null}
      {ticket ? (
        state === 'expired' ? (
          <InlineAlert>{t.expired}</InlineAlert>
        ) : (
          <>
            <section tabIndex={-1} ref={notice} className={styles.code} aria-label={t.required}>
              <span className={styles.required}>{t.required}</span>
              <h3>{t.paste}</h3>
              <p>{t.missing}</p>
              <strong dir="ltr">{ticket.code}</strong>
              <button
                type="button"
                className="ss-button ss-button--secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(ticket.code);
                    setCopied(t.copied);
                  } catch {
                    setCopied(t.manual);
                  }
                }}
              >
                {t.copy}
              </button>
              <span role="status">{copied}</span>
              <small>
                {t.expires}{' '}
                {new Date(ticket.expiresAt).toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            </section>
            <p>{t.lead}</p>
            <a
              className="ss-button ss-button--primary"
              target="_blank"
              rel="noopener noreferrer"
              href={ticket.url}
            >
              {t.open} ↗
            </a>
            <p role="status">{state === 'failed' ? t.failed : t.pending}</p>
          </>
        )
      ) : null}
      {ticket ? (
        <a href="/yardim#contact" target="_blank" rel="noopener noreferrer">
          {t.help}
        </a>
      ) : null}
      <CheckoutLegal
        purchase={{
          kind: 'digital_service',
          serviceName: offer.title,
          amountKurus: offer.priceKurus,
        }}
      />
      {!ticket ? (
        <fieldset className={styles.modes} disabled={busy}>
          <legend>{t.agreement}</legend>
          <label className={styles.check}>
            <input
              type="checkbox"
              required
              checked={sale}
              onChange={(e) => setSale(e.currentTarget.checked)}
            />
            <span>
              <a href="/mesafeli-satis-sozlesmesi" target="_blank" rel="noopener noreferrer">
                {t.terms}
              </a>{' '}
              {t.accept}
            </span>
          </label>
          <label className={styles.check}>
            <input
              type="checkbox"
              required
              checked={delivery}
              onChange={(e) => setDelivery(e.currentTarget.checked)}
            />
            <span>
              <a href="/teslimat-ve-iade" target="_blank" rel="noopener noreferrer">
                {t.delivery}
              </a>{' '}
              {t.accept}
            </span>
          </label>
        </fieldset>
      ) : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {!ticket ? (
        <button
          type="button"
          disabled={busy || !sale || !delivery}
          className="ss-button ss-button--primary"
          onClick={() => void begin()}
        >
          {busy ? '…' : t.pay}
        </button>
      ) : null}
    </div>
  );
}
