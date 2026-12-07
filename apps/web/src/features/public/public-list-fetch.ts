import {
  publicEventListResponseSchema,
  publicCityListResponseSchema,
  publicCityResponseSchema,
  publicDistrictListResponseSchema,
  publicDistrictResponseSchema,
  type PublicCity,
  type PublicDistrict,
  type PublicListResponse,
} from '@sosyospark/contracts';
import { publicApiBase } from './public-detail-gate';

export type PublicListKind = 'events' | 'groups' | 'organizations' | 'campaigns';

const ENDPOINT: Record<PublicListKind, string> = {
  events: 'lists/events',
  groups: 'lists/groups',
  organizations: 'lists/organizations',
  campaigns: 'lists/campaigns',
};

/**
 * Server-side fetch for an anonymous list page. Returns an empty page on any
 * failure. `province` narrows the same endpoint to one city hub, and `district`
 * (always paired with a province) narrows it to a district hub.
 */
export async function loadPublicList(
  kind: PublicListKind,
  cursor: string | undefined,
  province?: string,
  district?: string,
  timing?: 'past',
): Promise<PublicListResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  if (province) params.set('province', province);
  if (province && district) params.set('district', district);
  if (timing) params.set('timing', timing);
  const query = params.toString() ? `?${params.toString()}` : '';
  try {
    const response = await fetch(`${publicApiBase()}/${ENDPOINT[kind]}${query}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return { entries: [], nextCursor: null };
    return publicEventListResponseSchema.parse(await response.json());
  } catch {
    return { entries: [], nextCursor: null };
  }
}

/** Cities that hold content, for the hub index and the sitemap. */
export async function loadCityList(): Promise<PublicCity[]> {
  try {
    const response = await fetch(`${publicApiBase()}/cities`, { next: { revalidate: 300 } });
    if (!response.ok) return [];
    return publicCityListResponseSchema.parse(await response.json()).cities;
  } catch {
    return [];
  }
}

/** One city hub, or null when the province holds nothing. */
export async function loadCity(slug: string): Promise<PublicCity | null> {
  try {
    const response = await fetch(`${publicApiBase()}/cities/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    return publicCityResponseSchema.parse(await response.json()).city;
  } catch {
    return null;
  }
}

/** Districts that hold content, for the sitemap. */
export async function loadDistrictList(): Promise<PublicDistrict[]> {
  try {
    const response = await fetch(`${publicApiBase()}/districts`, { next: { revalidate: 300 } });
    if (!response.ok) return [];
    return publicDistrictListResponseSchema.parse(await response.json()).districts;
  } catch {
    return [];
  }
}

/** One district hub, or null when the district holds nothing. */
export async function loadDistrict(
  provinceSlug: string,
  districtSlug: string,
): Promise<PublicDistrict | null> {
  try {
    const response = await fetch(
      `${publicApiBase()}/districts/${encodeURIComponent(provinceSlug)}/${encodeURIComponent(districtSlug)}`,
      { next: { revalidate: 300 } },
    );
    if (!response.ok) return null;
    return publicDistrictResponseSchema.parse(await response.json()).district;
  } catch {
    return null;
  }
}
