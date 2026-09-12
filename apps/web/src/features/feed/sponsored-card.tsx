import type { SponsoredFeedItem } from '@sosyospark/contracts';
import { AdBanner } from '../ads/ad-banner';
import type { Locale, Messages } from '../locale';

/**
 * Sponsored placements are always labelled, never styled to pass as a post.
 */
export function SponsoredCard({
  item,
  messages,
  locale,
}: {
  item: SponsoredFeedItem;
  messages: Messages;
  locale: Locale;
}) {
  return <AdBanner item={item} messages={messages} locale={locale} />;
}
