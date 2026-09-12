'use client';

import Link from 'next/link';
import type { ShowcaseItemSummary } from '@sosyospark/contracts';
import { IconMapPin, IconShoppingBag } from '../../components/icons';
import { showcaseItemPath } from '../auth/routes';
import type { Locale } from '../locale';
import type { Messages } from '../locale/messages';

export function formatPriceKurus(priceKurus: string | number): string {
  const kurus = typeof priceKurus === 'string' ? parseInt(priceKurus, 10) : priceKurus;
  if (isNaN(kurus)) return '0 ₺';
  const lira = (kurus / 100).toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${lira} ₺`;
}

export function ShowcaseCard({
  locale,
  messages,
  item,
  username,
}: {
  locale: Locale;
  messages: Messages;
  item: ShowcaseItemSummary;
  username: string;
}) {
  const href = showcaseItemPath(locale, username, item.publicId);

  const statusLabel =
    item.status === 'active'
      ? messages.showcase.statusActive
      : item.status === 'reserved'
        ? messages.showcase.statusReserved
        : item.status === 'sold'
          ? messages.showcase.statusSold
          : item.status === 'draft'
            ? messages.showcase.statusDraft
            : messages.showcase.statusArchived;

  const itemTypeLabel =
    item.itemType === 'second_hand'
      ? messages.showcase.itemTypeSecondHand
      : messages.showcase.itemTypeHandmade;

  const deliveryLabel =
    item.deliveryMethod === 'in_person'
      ? messages.showcase.deliveryHandDelivery
      : item.deliveryMethod === 'shipping'
        ? messages.showcase.deliveryShipping
        : messages.showcase.deliveryHandDelivery;

  return (
    <Link className="showcase-card" href={href}>
      <div className="showcase-card__image-container">
        {item.coverImageUrl ? (
          <img
            className="showcase-card__image"
            src={item.coverImageUrl}
            alt={item.title}
            loading="lazy"
          />
        ) : (
          <div className="showcase-card__placeholder">
            <IconShoppingBag size={32} />
          </div>
        )}
        <span className={`showcase-card__status-badge showcase-card__status-badge--${item.status}`}>
          {statusLabel}
        </span>
      </div>

      <div className="showcase-card__body">
        <div className="showcase-card__price">{formatPriceKurus(item.priceKurus)}</div>
        <h3 className="showcase-card__title">{item.title}</h3>

        <div className="showcase-card__meta">
          <span className="showcase-card__badge">{itemTypeLabel}</span>
          <span className="showcase-card__badge">{deliveryLabel}</span>
        </div>

        {item.location ? (
          <div className="showcase-card__meta" style={{ marginTop: '0.2rem' }}>
            <span className="showcase-card__badge">
              <IconMapPin size={13} />
              {item.location.districtName}, {item.location.provinceName}
            </span>
          </div>
        ) : null}
      </div>
    </Link>
  );
}
