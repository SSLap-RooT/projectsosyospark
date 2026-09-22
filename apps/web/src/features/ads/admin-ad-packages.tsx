'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { adPricingResponseSchema } from '@sosyospark/contracts';
import { purchaseJson } from '../finance/direct-purchases';
import { tlToKurus } from '../finance/finance-api';

export function AdminAdPackages() {
  const [pricing, setPricing] = useState<
    ReturnType<typeof adPricingResponseSchema.parse>['pricing'] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void purchaseJson('/api/v1/admin/ads/pricing')
      .then((result) => setPricing(adPricingResponseSchema.parse(result).pricing))
      .catch(() => setPricing(null));
  }, []);
  if (!pricing) return null;
  async function save(event: FormEvent<HTMLFormElement>, code: string) {
    event.preventDefault();
    setError(null);
    const amount = tlToKurus(String(new FormData(event.currentTarget).get('price')));
    try {
      const result = await purchaseJson(`/api/v1/admin/ads/pricing/${code}`, {
        method: 'PATCH',
        body: JSON.stringify({ priceKurus: amount }),
      });
      setPricing(adPricingResponseSchema.parse(result).pricing);
    } catch {
      setError('Pozitif bir fiyat girin. Fiyatlar yalnız SuperAdmin tarafından değiştirilebilir.');
    }
  }
  return (
    <section>
      <h2>Reklam Paket Fiyatları</h2>
      {pricing.map((pack) => (
        <form
          key={pack.publicId}
          className="ss-form"
          onSubmit={(event) => void save(event, pack.publicId)}
        >
          <label className="ss-label">
            {pack.publicId === 'weekly' ? '1 Haftalık fiyat (7 gün)' : '1 Aylık fiyat (30 gün)'}
            <input
              name="price"
              inputMode="decimal"
              required
              defaultValue={
                pack.priceKurus
                  ? `${BigInt(pack.priceKurus) / 100n}.${(BigInt(pack.priceKurus) % 100n).toString().padStart(2, '0')}`
                  : ''
              }
            />
          </label>
          <button className="ss-button ss-button--primary" type="submit">
            Fiyatı Kaydet
          </button>
        </form>
      ))}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
