/**
 * Newest `updatedAt` among the entries a hub actually lists.
 *
 * A hub page has no timestamp of its own, so its `<lastmod>` is derived from
 * the content it renders — the same rule the city and district hubs follow.
 * That keeps the value honest: it moves when the page changes, not when the
 * sitemap is rebuilt or a deployment happens.
 *
 * An empty hub yields `null` so the caller omits `<lastmod>` entirely instead
 * of inventing a date.
 */
export function hubLastmod(entries: ReadonlyArray<{ updatedAt: string }>): string | null {
  let newest: string | null = null;
  for (const entry of entries) {
    if (newest === null || entry.updatedAt > newest) newest = entry.updatedAt;
  }
  return newest;
}
