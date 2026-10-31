'use client';

import Image from 'next/image';
import { useState } from 'react';
import styles from './payment-branding.module.css';

/** Use the official combined logo; never substitute individual or imitation brand marks. */
export function IyzicoPaymentBrand({ compact = false }: { compact?: boolean }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className={`${styles.brand}${compact ? ` ${styles.compact}` : ''}`}>
      {failed ? (
        <span>Ödeme sağlayıcısı: iyzico</span>
      ) : (
        <Image
          src="/iyzico-ile-ode.svg"
          alt="Visa, MasterCard ve iyzico ile Öde"
          width={429}
          height={32}
          className={styles.logo}
          unoptimized
          loading="eager"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
