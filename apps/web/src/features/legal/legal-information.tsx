import Link from 'next/link';
import { Panel, PanelBody, PanelHead } from '../../components/ui';
import { legalLinks } from './legal-links';
import styles from './legal.module.css';

/** Account and payment access that does not depend on the public footer. */
export function LegalInformation() {
  return (
    <Panel lang="tr">
      <PanelHead title="Yasal Bilgiler" />
      <PanelBody {...(styles.checkout ? { className: styles.checkout } : {})}>
        <nav aria-label="Yasal Bilgiler">
          {legalLinks.map((link) => (
            <Link key={link.href} href={link.href} prefetch={false}>
              {link.label}
            </Link>
          ))}
        </nav>
      </PanelBody>
    </Panel>
  );
}
