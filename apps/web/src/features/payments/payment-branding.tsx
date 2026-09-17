'use client';

import Image from 'next/image';
import { useState } from 'react';
import styles from './payment-branding.module.css';

export const paymentAssets = {
  visa: { src: '/payment/visa.svg', label: 'Visa', width: 56 },
  mastercard: { src: '/payment/mastercard.svg', label: 'MasterCard', width: 64 },
  iyzico: { src: '/payment/iyzico-ile-ode.svg', label: 'iyzico ile Öde', width: 128 },
} as const;

/** Text is visible until a real local asset loads; never display a broken image. */
function PaymentBrand({ brand }: { brand: keyof typeof paymentAssets }) {
  const asset = paymentAssets[brand];
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <span className={styles.brand} role="img" aria-label={asset.label}>
      {!loaded || failed ? <span aria-hidden="true">{asset.label}</span> : null}
      {!failed ? (
        <Image
          src={asset.src}
          alt=""
          aria-hidden="true"
          width={asset.width}
          height={28}
          unoptimized
          loading="eager"
          style={{ display: loaded ? 'block' : 'none', objectFit: 'contain' }}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  );
}

export function CardPaymentBrands() {
  return (
    <div className={styles.brands}>
      <PaymentBrand brand="visa" />
      <PaymentBrand brand="mastercard" />
    </div>
  );
}

export function IyzicoPaymentBrand() {
  return <PaymentBrand brand="iyzico" />;
}
