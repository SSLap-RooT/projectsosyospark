'use client';

import type { ShowcaseItemSummary } from '@sosyospark/contracts';
import { EmptyBlock } from '../../components/ui';
import { IconShoppingBag } from '../../components/icons';
import type { Locale } from '../locale';
import type { Messages } from '../locale/messages';
import { ShowcaseCard } from './showcase-card';

export function ShowcaseGrid({
  locale,
  messages,
  items,
  username,
  emptyMessage,
}: {
  locale: Locale;
  messages: Messages;
  items: ShowcaseItemSummary[];
  username: string;
  emptyMessage?: string;
}) {
  const publicItems = items.filter(
    (item) => item.status === 'active' || item.status === 'reserved' || item.status === 'sold',
  );

  if (publicItems.length === 0) {
    return (
      <EmptyBlock
        icon={<IconShoppingBag size={28} />}
        title={messages.showcase.emptyTitle}
        description={emptyMessage || messages.showcase.emptyProfileShowcase}
      />
    );
  }

  return (
    <div className="showcase-grid">
      {publicItems.map((item) => (
        <ShowcaseCard
          key={item.publicId}
          locale={locale}
          messages={messages}
          item={item}
          username={username}
        />
      ))}
    </div>
  );
}
