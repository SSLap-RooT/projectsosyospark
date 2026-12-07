import { cache } from 'react';
import {
  publicNewsArticleSchema,
  publicNewsListSchema,
  publicNewsSlugSchema,
  type PublicNewsQuery,
} from '@sosyospark/contracts';
import { publicApiBase } from '../public/public-detail-gate';

export async function loadNewsListing(query: Partial<PublicNewsQuery> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const response = await fetch(`${publicApiBase()}/news?${params}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Public news list returned HTTP ${response.status}`);
  return publicNewsListSchema.parse(await response.json());
}

export async function loadPublicNews(query: Partial<PublicNewsQuery> = {}) {
  return loadNewsListing(query).catch(() => null);
}

export const loadNewsArticle = cache(async (slug: string) => {
  if (!publicNewsSlugSchema.safeParse(slug).success) return null;
  const response = await fetch(`${publicApiBase()}/news/${encodeURIComponent(slug)}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Public news article returned HTTP ${response.status}`);
  return publicNewsArticleSchema.parse(await response.json());
});
