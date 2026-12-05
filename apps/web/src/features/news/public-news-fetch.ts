import { cache } from 'react';
import {
  publicNewsArticleSchema,
  publicNewsListSchema,
  type PublicNewsQuery,
} from '@sosyospark/contracts';
import { publicApiBase } from '../public/public-detail-gate';

export async function loadPublicNews(query: Partial<PublicNewsQuery> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  try {
    const response = await fetch(`${publicApiBase()}/news?${params}`, { cache: 'no-store' });
    if (!response.ok) return null;
    return publicNewsListSchema.parse(await response.json());
  } catch {
    return null;
  }
}

export const loadNewsArticle = cache(async (slug: string) => {
  try {
    const response = await fetch(`${publicApiBase()}/news/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!response.ok) return null;
    return publicNewsArticleSchema.parse(await response.json());
  } catch {
    return null;
  }
});
