import { publicEventListResponseSchema, type PublicListResponse } from '@sosyospark/contracts';
import { publicApiBase } from './public-detail-gate';

export type PublicListKind = 'events' | 'groups' | 'organizations' | 'campaigns';

const ENDPOINT: Record<PublicListKind, string> = {
  events: 'lists/events',
  groups: 'lists/groups',
  organizations: 'lists/organizations',
  campaigns: 'lists/campaigns',
};

/** Server-side fetch for an anonymous list page. Returns an empty page on any failure. */
export async function loadPublicList(
  kind: PublicListKind,
  cursor: string | undefined,
): Promise<PublicListResponse> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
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
