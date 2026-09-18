import Link from 'next/link';
import { BusinessDetails } from './business-details';
import { PurchaseSummary, type PurchaseSummaryData } from './purchase-summary';
import styles from './legal.module.css';

/** Keeps buyer data in the checkout render tree, never in a URL or persistent browser storage. */
export function CheckoutLegal({ purchase }: { purchase: PurchaseSummaryData }) {
  return (
    <div className={styles.checkout} lang="tr">
      <details>
        <summary>İşlem bilgileri ve sözleşme önizlemesi (taslak)</summary>
        <h3>İşletmeci / satıcı bilgileri</h3>
        <BusinessDetails />
        <PurchaseSummary purchase={purchase} />
      </details>
      <nav aria-label="Ödeme öncesi yasal bilgiler">
        <Link href="/teslimat-ve-iade" target="_blank" rel="noopener noreferrer">
          Teslimat ve İade Şartları (yeni sekme)
        </Link>
        <Link href="/gizlilik" target="_blank" rel="noopener noreferrer">
          Gizlilik (yeni sekme)
        </Link>
        <Link href="/mesafeli-satis-sozlesmesi" target="_blank" rel="noopener noreferrer">
          Mesafeli Satış Sözleşmesi (yeni sekme)
        </Link>
      </nav>
    </div>
  );
}
