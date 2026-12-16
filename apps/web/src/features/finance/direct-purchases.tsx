'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { Locale } from '../locale';
import { formatMoney } from '../../components/format';
import { participationAccountResponseSchema } from '@sosyospark/contracts';
import { directPurchaseSchema, type DirectPurchase } from '@sosyospark/contracts/finance';
import { IyzicoPaymentBrand } from '../payments/payment-branding';
import { CheckoutLegal } from '../legal/checkout-legal';
import { EmptyBlock, InlineAlert, Panel, PanelBody, PanelHead } from '../../components/ui';

const purchaseCopy = {
  tr: {
    total: 'Ödeme toplamı',
    billing: 'Fatura bilgileri',
    identity: 'T.C. Kimlik Numarası',
    phone: 'Cep telefonu',
    address: 'Fatura adresi',
    lead: 'Bilgilerini tamamladıktan sonra iyzico ödeme ekranına yönlendirileceksin.',
    pay: 'iyzico ile Satın Al',
    invalid: 'Kimlik numarası, telefon ve fatura adresi bilgilerini kontrol et.',
    failed: 'Ödeme başlatılamadı.',
  },
  en: {
    total: 'Payment total',
    billing: 'Billing details',
    identity: 'Turkish identity number',
    phone: 'Mobile phone',
    address: 'Billing address',
    lead: 'Complete your details to continue to the iyzico payment page.',
    pay: 'Buy with iyzico',
    invalid: 'Check your identity number, phone and billing address.',
    failed: 'Payment could not be started.',
  },
  de: {
    total: 'Gesamtbetrag',
    billing: 'Rechnungsdaten',
    identity: 'Türkische Identitätsnummer',
    phone: 'Mobiltelefon',
    address: 'Rechnungsadresse',
    lead: 'Ergänze deine Daten, um zur iyzico-Zahlungsseite zu gelangen.',
    pay: 'Mit iyzico kaufen',
    invalid: 'Prüfe Identitätsnummer, Telefon und Rechnungsadresse.',
    failed: 'Zahlung konnte nicht gestartet werden.',
  },
};

export async function purchaseJson(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message ?? 'İşlem tamamlanamadı.');
  return body;
}

type Product =
  | {
      purpose: 'participation_purchase';
      organizationProfilePublicId: string;
      quantity: 1 | 3 | 5 | 10;
    }
  | { purpose: 'premium_purchase'; planPublicId: string }
  | { purpose: 'ad_purchase'; campaignPublicId: string };

export function DirectPurchaseForm({
  product,
  totalKurus,
  locale = 'tr',
  onBusyChange,
  showTotal = true,
}: {
  product: Product;
  totalKurus?: string | undefined;
  locale?: Locale;
  onBusyChange?: (busy: boolean) => void;
  showTotal?: boolean;
}) {
  const t = purchaseCopy[locale];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => crypto.randomUUID());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    try {
      const parsed = directPurchaseSchema.safeParse({
        ...product,
        idempotencyKey: key,
        iyzicoBuyer: {
          identityNumber: data.get('identityNumber'),
          gsmNumber: data.get('gsmNumber'),
          registrationAddress: data.get('registrationAddress'),
        },
      });
      if (!parsed.success) throw new Error(t.invalid);
      const input: DirectPurchase = parsed.data;
      const result = await purchaseJson('/api/v1/purchases', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const destination = new URL(result.redirectUrl);
      if (
        destination.protocol !== 'https:' ||
        !['sandbox-cpp.iyzipay.com', 'cpp.iyzipay.com'].includes(destination.hostname)
      )
        throw new Error('Ödeme yönlendirmesi geçersiz.');
      window.location.assign(destination.toString());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.failed);
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return (
    <form className="ss-form purchase-checkout" onSubmit={(event) => void submit(event)}>
      <div className="purchase-checkout__body">
        <p className="ss-form__note">{t.lead}</p>
        {totalKurus && showTotal ? (
          <p className="purchase-checkout__total">
            {t.total}: <strong>{formatMoney(totalKurus, locale)}</strong>
          </p>
        ) : null}
        <fieldset disabled={busy} className="ss-fieldset ss-form__grid ss-form__grid--2">
          <legend className="ss-label">{t.billing}</legend>
          <label className="ss-label">
            {t.identity}
            <input
              name="identityNumber"
              inputMode="numeric"
              pattern="[0-9]{11}"
              maxLength={11}
              autoComplete="off"
              required
            />
          </label>
          <label className="ss-label">
            {t.phone}
            <input name="gsmNumber" type="tel" autoComplete="tel" required />
          </label>
          <label className="ss-label ss-form__span">
            {t.address}
            <textarea
              name="registrationAddress"
              minLength={10}
              maxLength={500}
              autoComplete="street-address"
              required
            />
          </label>
        </fieldset>
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <CheckoutLegal
          purchase={{
            kind: 'digital_service',
            serviceName:
              product.purpose === 'participation_purchase'
                ? 'Katılım Hakkı Paketi'
                : product.purpose === 'premium_purchase'
                  ? 'Premium'
                  : 'Reklam Paketi',
            amountKurus: totalKurus ?? null,
          }}
        />
        {product.purpose === 'ad_purchase' ? (
          <p>Satın alınan reklam iptal edilemez. Para iadesi yoktur.</p>
        ) : null}
      </div>
      <div className="purchase-checkout__actions">
        <button className="ss-button ss-button--primary" disabled={busy} type="submit">
          {busy
            ? locale === 'tr'
              ? 'Ödeme hazırlanıyor…'
              : locale === 'en'
                ? 'Preparing payment…'
                : 'Zahlung wird vorbereitet…'
            : t.pay}
        </button>
        <IyzicoPaymentBrand />
      </div>
    </form>
  );
}

const movementLabels = {
  PURCHASE: 'Satın Alındı',
  RESERVE: 'İhaleye Ayrıldı',
  RELEASE: 'Serbest Bırakıldı',
  CONSUME: 'Kullanıldı',
};
type AccountResponse = ReturnType<typeof participationAccountResponseSchema.parse>;

export function ParticipationRightsPage({ publicId }: { publicId: string }) {
  const [data, setData] = useState<AccountResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<1 | 3 | 5 | 10>(1);
  useEffect(() => {
    void purchaseJson(`/api/v1/organizations/${publicId}/participation-rights`)
      .then((body) => setData(participationAccountResponseSchema.parse(body)))
      .catch(() =>
        setError('Katılım Hakları yalnız ilgili işletmenin yetkili kullanıcılarına açıktır.'),
      );
  }, [publicId]);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Yükleniyor…</p>;
  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">Katılım Haklarım</h1>
          <p className="ss-head__lead">
            İşletmenizin etkinliklere ev sahipliği yapmak için açılan ihalelere başvurmasını sağlar.
          </p>
        </div>
      </header>
      <Panel>
        <PanelHead title="Haklar nasıl kullanılır?" />
        <PanelBody>
          <p>
            İhaleye başvurduğunuzda, ilanda belirtilen sayıda hak geçici olarak ayrılır. İşletmeniz
            seçilirse bu haklar kullanılır. Seçilmezseniz, başvurunuzu geri çekerseniz veya ihale
            iptal edilirse ayrılan haklar tekrar kullanılabilir olur.
          </p>
          <div className="ss-form__grid ss-form__grid--2">
            <p>
              <strong>Kullanılabilir: {data.account.availableCredits}</strong>
              <br />
              <span className="ss-form__note">Yeni başvurularda kullanabileceğiniz haklar.</span>
            </p>
            <p>
              <strong>Blokede: {data.account.reservedCredits}</strong>
              <br />
              <span className="ss-form__note">Sonuç bekleyen başvurularınıza ayrılmış haklar.</span>
            </p>
          </div>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHead
          title="Katılım Hakkı Satın Al"
          description="İhtiyacınıza uygun paketi seçin. Ödeme tamamlandığında haklarınız işletmenizin hesabına eklenir."
        />
        <PanelBody>
          <fieldset className="ss-fieldset">
            <legend>Paket seçin</legend>
            {([1, 3, 5, 10] as const).map((value) => (
              <label key={value} className="ss-check">
                <input
                  type="radio"
                  name="package"
                  checked={quantity === value}
                  onChange={() => setQuantity(value)}
                />
                {value} Hak
              </label>
            ))}
          </fieldset>
          <DirectPurchaseForm
            key={quantity}
            product={{
              purpose: 'participation_purchase',
              organizationProfilePublicId: publicId,
              quantity,
            }}
            totalKurus={String(quantity * 10000)}
          />
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHead title="Hak Hareketleri" />
        {data.movements.length === 0 ? (
          <PanelBody>
            <EmptyBlock inline title="Henüz hak hareketi yok." />
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {data.movements.map((movement) => (
              <li key={movement.publicId}>
                <div className="ss-row">
                  <span className="ss-row__title">
                    {movementLabels[movement.type]} · {movement.quantity} Hak
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function DirectPurchaseResultPage() {
  const [status, setStatus] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('paymentIntent');
    if (!id) {
      setStatus('missing');
      return;
    }
    let active = true,
      tries = 0,
      timer: ReturnType<typeof setTimeout> | undefined;
    async function check() {
      try {
        const result = await purchaseJson(`/api/v1/purchases/${encodeURIComponent(id!)}`);
        if (!active) return;
        setStatus(result.status);
        if (['created', 'pending'].includes(result.status) && ++tries < 5)
          timer = setTimeout(() => void check(), 5000);
      } catch {
        if (active) setStatus('error');
      }
    }
    void check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [attempt]);
  const labels: Record<string, string> = {
    '': 'Ödeme sonucu kontrol ediliyor…',
    missing: 'Ödeme bulunamadı.',
    error: 'Bağlantı kurulamadı. Ödemen reddedilmiş olmayabilir.',
    failed: 'Ödeme tamamlanamadı.',
    expired: 'Ödeme süresi doldu.',
    cancelled: 'Ödeme iptal edildi.',
    succeeded: 'Satın alma tamamlandı.',
  };
  return (
    <div className="ss-page">
      <h1>Satın Alma Sonucu</h1>
      <p role="status">
        {labels[status] ?? 'Ödeme doğrulaması bekleniyor. Lütfen yeniden ödeme yapmayın.'}
      </p>
      <button className="ss-button" onClick={() => retry((n) => n + 1)}>
        Durumu yenile
      </button>
      <a className="ss-button" href="/premium/gecmis">
        Premium geçmişi
      </a>
      <a className="ss-button" href="/isletme-paneli">
        İşletme haklarım
      </a>
      <a className="ss-button" href="/yardim#contact">
        Destek iste
      </a>
    </div>
  );
}
