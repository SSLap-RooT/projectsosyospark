import { publicBusinessCatalogSchema } from '@sosyospark/contracts';
import { publicApiBase } from './public-detail-gate';

export async function fetchPublicBusinessCatalog(slug: string) {
  try {
    const response = await fetch(
      `${publicApiBase()}/organizations/${encodeURIComponent(slug)}/catalog`,
      {
        cache: 'no-store',
      },
    );
    if (!response.ok) return null;
    const catalog = publicBusinessCatalogSchema.safeParse(await response.json());
    return catalog.success ? catalog.data : null;
  } catch {
    return null;
  }
}
