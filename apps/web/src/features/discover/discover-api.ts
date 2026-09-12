import {
  cityDiscoverResponseSchema,
  type CityDiscoverCategory,
  type CityDiscoverResponse,
} from '@sosyospark/contracts';

export async function fetchCityDiscover(
  category: CityDiscoverCategory = 'all',
  limit = 12,
): Promise<CityDiscoverResponse> {
  const params = new URLSearchParams({ category, limit: String(limit) });
  const response = await fetch(`/api/v1/discover/city?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error('DISCOVER_FAILED');
  }
  return cityDiscoverResponseSchema.parse(await response.json());
}
