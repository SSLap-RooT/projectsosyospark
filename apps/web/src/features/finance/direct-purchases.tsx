'use client';

import { useEffect, useState } from 'react';
import { participationAccountResponseSchema } from '@sosyospark/contracts';
import { formatMoney } from '../../components/format';
import { EmptyBlock, Panel, PanelBody, PanelHead } from '../../components/ui';
import { ShopierCheckoutForm, useShopierOffers } from './shopier-checkout';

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

const movementLabels = {
  PURCHASE: 'Satın Alındı',
  RESERVE: 'İhaleye Ayrıldı',
  RELEASE: 'Serbest Bırakıldı',
  CONSUME: 'Kullanıldı',
};
type AccountResponse = ReturnType<typeof participationAccountResponseSchema.parse>;

export function ParticipationRightsPage({ publicId }: { publicId: string }) {
  const offers = useShopierOffers();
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
                {value} Hak{' '}
                {offers?.map((offer) =>
                  offer.sku === `rights-${value}` ? (
                    <strong key={offer.sku}>{formatMoney(offer.priceKurus, 'tr')}</strong>
                  ) : null,
                )}
              </label>
            ))}
          </fieldset>
          {offers ? (
            <ShopierCheckoutForm
              key={publicId + quantity}
              sku={`rights-${quantity}`}
              offer={offers.find((o) => o.sku === `rights-${quantity}`)}
              organizationProfilePublicId={publicId}
            />
          ) : (
            <p role="status">Paket fiyatları yükleniyor…</p>
          )}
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
