// Generated from apps/web/src/features/social/social-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  friendRequestResponseSchema,
  friendRequestsResponseSchema,
  friendsResponseSchema,
  getPublicUserProfileResponseSchema,
  mentionSearchResponseSchema,
  peopleDiscoverResponseSchema,
  profileEventsResponseSchema,
  profileGroupsResponseSchema,
  socialOkResponseSchema,
  type DiscoveredPerson,
  type FriendRequest,
  type FriendRequestsResponse,
  type FriendsResponse,
  type PeopleDiscoverFilter,
  type PublicUserProfile,
} from '@sosyospark/contracts';

export type PeopleSearchResult = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export class SocialApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'SocialApiError';
  }
}

async function parseError(response: Response): Promise<SocialApiError> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success) {
      return new SocialApiError(parsed.data.code, parsed.data.message, response.status);
    }
  } catch {
    // fallback below
  }
  return new SocialApiError('UNKNOWN', 'Request failed', response.status);
}

async function request(path: string, init: RequestInit = {}) {
  const response = await fetch(path, {
    credentials: 'include',
    cache: 'no-store',
    headers: { Accept: 'application/json', ...init.headers },
    ...init,
  });
  if (!response.ok) throw await parseError(response);
  return response;
}

/**
 * People lookup. Backed by the mention search endpoint, the only user search the
 * API exposes, so results stay inside the viewer's allowed scope.
 */
export async function searchPeople(term: string, limit = 8): Promise<PeopleSearchResult[]> {
  const url = new URL('/api/v1/posts/mentions/search', API_ORIGIN);
  url.searchParams.set('q', term);
  url.searchParams.set('limit', String(limit));
  const response = await request(url.toString());
  return mentionSearchResponseSchema.parse(await response.json()).users.map((user) => ({
    userId: user.userId,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  }));
}

export async function discoverPeople(
  filter: PeopleDiscoverFilter,
  limit = 20,
): Promise<DiscoveredPerson[]> {
  const url = new URL('/api/v1/people/discover', API_ORIGIN);
  url.searchParams.set('filter', filter);
  url.searchParams.set('limit', String(limit));
  const response = await request(url.toString());
  return peopleDiscoverResponseSchema.parse(await response.json()).people;
}

export async function fetchProfileGroups(username: string) {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}/groups`);
  return profileGroupsResponseSchema.parse(await response.json()).groups;
}

export async function fetchProfileEvents(username: string) {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}/events`);
  return profileEventsResponseSchema.parse(await response.json()).events;
}

export async function fetchPublicProfile(username: string): Promise<PublicUserProfile> {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}`);
  return getPublicUserProfileResponseSchema.parse(await response.json()).user;
}

export async function sendFriendRequest(username: string): Promise<FriendRequest | null> {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}/friend-request`, {
    method: 'POST',
  });
  return friendRequestResponseSchema.parse(await response.json()).request;
}

export async function cancelFriendRequest(publicId: string): Promise<void> {
  const response = await request(`/api/v1/friend-requests/${publicId}`, { method: 'DELETE' });
  socialOkResponseSchema.parse(await response.json());
}

export async function acceptFriendRequest(publicId: string): Promise<void> {
  const response = await request(`/api/v1/friend-requests/${publicId}/accept`, { method: 'POST' });
  socialOkResponseSchema.parse(await response.json());
}

export async function rejectFriendRequest(publicId: string): Promise<void> {
  const response = await request(`/api/v1/friend-requests/${publicId}/reject`, { method: 'POST' });
  socialOkResponseSchema.parse(await response.json());
}

export async function removeFriend(username: string): Promise<void> {
  const response = await request(`/api/v1/friends/${encodeURIComponent(username)}`, {
    method: 'DELETE',
  });
  socialOkResponseSchema.parse(await response.json());
}

export async function blockUser(username: string): Promise<void> {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}/block`, {
    method: 'POST',
  });
  socialOkResponseSchema.parse(await response.json());
}

export async function unblockUser(username: string): Promise<void> {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}/block`, {
    method: 'DELETE',
  });
  socialOkResponseSchema.parse(await response.json());
}

export async function muteUser(username: string): Promise<void> {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}/mute`, {
    method: 'POST',
  });
  socialOkResponseSchema.parse(await response.json());
}

export async function unmuteUser(username: string): Promise<void> {
  const response = await request(`/api/v1/users/${encodeURIComponent(username)}/mute`, {
    method: 'DELETE',
  });
  socialOkResponseSchema.parse(await response.json());
}

export async function fetchFriends(cursor?: string): Promise<FriendsResponse> {
  const url = new URL('/api/v1/friends', API_ORIGIN);
  url.searchParams.set('limit', '20');
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await request(url.toString());
  return friendsResponseSchema.parse(await response.json());
}

export async function fetchUserFriends(
  username: string,
  cursor?: string,
): Promise<FriendsResponse> {
  const url = new URL(`/api/v1/users/${encodeURIComponent(username)}/friends`, API_ORIGIN);
  url.searchParams.set('limit', '20');
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await request(url.toString());
  return friendsResponseSchema.parse(await response.json());
}

export async function fetchFriendRequests(
  kind: 'incoming' | 'outgoing',
  cursor?: string,
): Promise<FriendRequestsResponse> {
  const url = new URL(`/api/v1/friend-requests/${kind}`, API_ORIGIN);
  url.searchParams.set('limit', '20');
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await request(url.toString());
  return friendRequestsResponseSchema.parse(await response.json());
}
