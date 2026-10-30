'use client';

import Link from 'next/link';
import type { ShowcaseItemSummary } from '@sosyospark/contracts';
import { IconShoppingBag } from '../../components/icons';
import { Panel, PanelBody, PanelHead } from '../../components/ui';
import { showcaseItemPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { formatPriceKurus } from './showcase-card';

export function ProfileShowcasePreview({
  items,
  username,
  locale,
  messages,
}: {
  items: ShowcaseItemSummary[];
  username: string;
  locale: Locale;
  messages: Messages;
}) {
  const visible = items
    .filter((item) => ['active', 'reserved', 'sold'].includes(item.status))
    .slice(0, 3);
  if (!visible.length) return null;
  const href =
    locale === 'en'
      ? `/en/user/${encodeURIComponent(username)}/showcase`
      : locale === 'de'
        ? `/de/benutzer/${encodeURIComponent(username)}/schaufenster`
        : `/kullanici/${encodeURIComponent(username)}/vitrin`;
  const label =
    locale === 'tr' ? 'Vitrine git' : locale === 'de' ? 'Zum Schaufenster' : 'Visit showcase';
  return (
    <Panel>
      <PanelHead title={messages.showcase.tabShowcase} />
      <PanelBody>
        <div className="profile-mini-showcase">
          {visible.map((item) => (
            <Link
              className="profile-mini-showcase__item"
              key={item.publicId}
              href={showcaseItemPath(locale, username, item.publicId)}
            >
              {item.coverImageUrl ? (
                <img src={item.coverImageUrl} alt="" loading="lazy" />
              ) : (
                <IconShoppingBag size={32} />
              )}
              <span>
                <strong>{item.title}</strong>
                <small>{formatPriceKurus(item.priceKurus)}</small>
              </span>
            </Link>
          ))}
          <Link className="ss-button ss-button--secondary ss-button--sm" href={href}>
            {label}
          </Link>
        </div>
      </PanelBody>
    </Panel>
  );
}
