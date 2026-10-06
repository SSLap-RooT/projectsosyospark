'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { participationAccountResponseSchema } from '@sosyospark/contracts';
import { directPurchaseSchema, type DirectPurchase } from '@sosyospark/contracts/finance';
import { IyzicoPaymentBrand } from '../payments/payment-branding';
import { kurusToTl } from './finance-api';
import { CheckoutLegal } from '../legal/checkout-legal';
import { EmptyBlock, Panel, PanelBody, PanelHead } from '../../components/ui';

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
}: {
  product: Product;
  totalKurus?: string | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => crypto.randomUUID());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const input: DirectPurchase = directPurchaseSchema.parse({
        ...product,
        idempotencyKey: key,
        iyzicoBuyer: {
          identityNumber: data.get('identityNumber'),
          gsmNumber: data.get('gsmNumber'),
          registrationAddress: data.get('registrationAddress'),
        },
      });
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
      setError(caught instanceof Error ? caught.message : 'Ödeme başlatılamadı.');
      setBusy(false);
    }
  }
  return (
    <form className="ss-form" onSubmit={(event) => void submit(event)}>
      {totalKurus ? <p>Ödeme toplamı: {kurusToTl(totalKurus)}</p> : null}
      <label className="ss-label">
        T.C. Kimlik Numarası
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
        Cep telefonu
        <input name="gsmNumber" type="tel" autoComplete="tel" required />
      </label>
      <label className="ss-label">
        Fatura adresi
        <textarea
          name="registrationAddress"
          minLength={10}
          maxLength={500}
          autoComplete="street-address"
          required
        />
      </label>
      {error ? <p role="alert">{error}</p> : null}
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
      <button className="ss-button ss-button--primary" disabled={busy} type="submit">
        iyzico ile Satın Al
      </button>
      <IyzicoPaymentBrand />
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
  const [status, setStatus] = useState('Ödeme sonucu kontrol ediliyor…');
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('paymentIntent');
    if (!id) {
      setStatus('Ödeme bulunamadı.');
      return;
    }
    void purchaseJson(`/api/v1/purchases/${encodeURIComponent(id)}`)
      .then((result) =>
        setStatus(
          result.status === 'succeeded'
            ? 'Satın alma tamamlandı.'
            : result.status === 'failed'
              ? 'Ödeme tamamlanamadı.'
              : 'Ödeme doğrulaması bekleniyor.',
        ),
      )
      .catch(() => setStatus('Ödeme sonucu alınamadı.'));
  }, []);
  return (
    <div className="ss-page">
      <h1>Satın Alma Sonucu</h1>
      <p role="status">{status}</p>
    </div>
  );
}
