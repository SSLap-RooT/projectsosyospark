import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageContainer, PageHeader, Panel } from '../../components/ui';
import { BrandMark } from '../shell/brand-mark';
import { ThemeToggle } from '../theme/theme-toggle';
import styles from './legal.module.css';

export function LegalPage({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <div className="app">
      <a className="app-skip" href="#main-content">
        İçeriğe geç
      </a>
      <header className="app-topbar">
        <div className="app-topbar__inner">
          <Link href="/" className="app-brand" aria-label="SosyoSpark ana sayfa">
            <BrandMark title="SosyoSpark" />
            <span className="app-brand__name">SosyoSpark</span>
          </Link>
          <ThemeToggle locale="tr" variant="icon" />
        </div>
      </header>
      <main id="main-content" className={styles.main} tabIndex={-1}>
        <PageContainer>
          <PageHeader title={title} lead={lead} />
          <Panel as="article" padded className={styles.document}>
            {children}
          </Panel>
        </PageContainer>
      </main>
    </div>
  );
}
