import { eventCategoryDisplay } from '../events/events-pages';
import type { Locale, Messages } from '../locale';

/*
 * Yönetim listelerinde kategori adı.
 *
 * Arka uç kategoriyi `{ slug, nameKey }` olarak döndürür; `nameKey` bir çeviri
 * anahtarıdır (`groups.categories.sports`). Panelde ham anahtar gösterilmez.
 */

/**
 * Sözlükte karşılığı olmayan kategori anahtarını okunabilir bir ada çevirir.
 * `events.categories.children-and-family` → `Children and family`.
 */
function prettifyKey(nameKey: string, slug: string): string {
  const tail = nameKey.split('.').pop() || slug;
  return tail
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());
}

export function groupCategoryName(
  messages: Messages,
  category: { slug: string; nameKey: string },
): string {
  return (
    messages.groups.categoryLabels[category.slug] ?? prettifyKey(category.nameKey, category.slug)
  );
}

export function eventCategoryName(
  locale: Locale,
  category: { slug: string; nameKey: string },
): string {
  return eventCategoryDisplay(locale, category.slug, category.nameKey);
}
