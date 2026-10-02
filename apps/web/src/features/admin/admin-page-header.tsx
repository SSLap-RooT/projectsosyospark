'use client';

import type { ReactNode } from 'react';
import type { Locale } from '../locale';
import { adminLabels } from './admin-nav';

/**
 * Yönetim sayfasının tek `<h1>` sahibi.
 *
 * Daha önce hem `AdminPage` hem `QueueShell` aynı etiketi başlık olarak
 * basıyordu; panel başlıkları artık bölümü tanımlar, sayfa adı yalnızca
 * burada geçer.
 */
export function AdminPageHeader({
  locale,
  title,
  lead,
  actions,
}: {
  locale: Locale;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
}) {
  const labels = adminLabels(locale);
  return (
    <header className="ss-head">
      <div className="ss-head__text">
        <span className="ss-head__eyebrow">{labels.tag}</span>
        <h1 className="ss-head__title">{title}</h1>
        {lead ? <p className="ss-head__lead">{lead}</p> : null}
      </div>
      {actions ? <div className="ss-head__actions">{actions}</div> : null}
    </header>
  );
}
