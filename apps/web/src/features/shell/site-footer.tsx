import Link from 'next/link';
import { legalLinks } from '../legal/legal-links';
import { CookiePreferencesButton } from '../legal/cookie-consent';
import { IyzicoPaymentBrand } from '../payments/payment-branding';
import styles from './site-footer.module.css';

export function SiteFooter() {
  return (
    <footer className={styles.footer} lang="tr">
      <div className={styles.inner}>
        <span className={styles.brand}>SosyoSpark</span>
        <nav aria-label="Kurumsal ve yasal bilgiler">
          <ul className={styles.links}>
            <li>
              <CookiePreferencesButton />
            </li>
            <li>
              <Link href="/yardim" prefetch={false}>
                Yardım ve iletişim
              </Link>
            </li>
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} prefetch={false}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.payment}>
          <IyzicoPaymentBrand compact />
        </div>
      </div>
    </footer>
  );
}
