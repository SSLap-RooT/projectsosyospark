// Generated from apps/web/src/features/groups/groups-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  banGroupMemberRequestSchema,
  createGroupRequestSchema,
  createPostResponseSchema,
  groupBansResponseSchema,
  groupCategoriesResponseSchema,
  groupManagedCommentsResponseSchema,
  groupManagedEventsResponseSchema,
  groupMembersResponseSchema,
  groupModerationReasonRequestSchema,
  groupModerationResponseSchema,
  groupOkResponseSchema,
  groupPostsResponseSchema,
  groupResponseSchema,
  groupsResponseSchema,
  updateGroupMemberRoleRequestSchema,
  updateGroupRequestSchema,
  type BanGroupMemberRequest,
  type CreateGroupRequest,
  type CreateGroupPostRequest,
  type Group,
  type GroupMemberFilter,
  type GroupMember,
  type GroupsCursorQuery,
  type Post,
  type UpdateGroupMemberRoleRequest,
  type UpdateGroupRequest,
} from '@sosyospark/contracts';

export class GroupsApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'GroupsApiError';
    this.code = code;
    this.status = status;
  }
}

async function parseError(response: Response): Promise<GroupsApiError> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success)
      return new GroupsApiError(parsed.data.code, parsed.data.message, response.status);
  } catch {
    // keep fallback
  }
  return new GroupsApiError('UNKNOWN', 'Request failed', response.status);
}

function url(path: string, query?: GroupsCursorQuery): URL {
  const target = new URL(path, API_ORIGIN);
  if (query?.cursor) target.searchParams.set('cursor', query.cursor);
  if (query?.limit) target.searchParams.set('limit', String(query.limit));
  if (query?.category) target.searchParams.set('category', query.category);
  if (query?.recommended) target.searchParams.set('recommended', 'true');
  return target;
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (init?.method === 'GET' || !init?.method) requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

export async function fetchGroupCategories() {
  return groupCategoriesResponseSchema.parse(await json('/api/v1/groups/categories')).categories;
}

export async function fetchGroups(query?: GroupsCursorQuery) {
  return groupsResponseSchema.parse(await json(url('/api/v1/groups', query).toString()));
}

export async function fetchMyGroups(query?: GroupsCursorQuery) {
  return groupsResponseSchema.parse(await json(url('/api/v1/groups/mine', query).toString()));
}

export async function fetchGroup(slug: string): Promise<Group> {
  return groupResponseSchema.parse(await json(`/api/v1/groups/${slug}`)).group;
}

export async function createGroup(input: CreateGroupRequest): Promise<Group> {
  const body = createGroupRequestSchema.parse(input);
  return groupResponseSchema.parse(
    await json('/api/v1/groups', { method: 'POST', body: JSON.stringify(body) }),
  ).group;
}

export async function updateGroup(slug: string, input: UpdateGroupRequest): Promise<Group> {
  const body = updateGroupRequestSchema.parse(input);
  return groupResponseSchema.parse(
    await json(`/api/v1/groups/${slug}`, { method: 'PATCH', body: JSON.stringify(body) }),
  ).group;
}

export async function submitGroup(slug: string): Promise<Group> {
  return groupResponseSchema.parse(await json(`/api/v1/groups/${slug}/submit`, { method: 'POST' }))
    .group;
}

export async function joinGroup(slug: string): Promise<Group> {
  return groupResponseSchema.parse(await json(`/api/v1/groups/${slug}/join`, { method: 'POST' }))
    .group;
}

export async function leaveGroup(slug: string): Promise<void> {
  groupOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/membership`, { method: 'DELETE' }),
  );
}

export async function fetchGroupMembers(
  slug: string,
  query?: { filter?: GroupMemberFilter; q?: string; limit?: number },
): Promise<GroupMember[]> {
  const target = new URL(`/api/v1/groups/${slug}/members`, API_ORIGIN);
  target.searchParams.set('limit', String(query?.limit ?? 30));
  if (query?.filter) target.searchParams.set('filter', query.filter);
  if (query?.q) target.searchParams.set('q', query.q);
  return groupMembersResponseSchema.parse(await json(target.toString())).members;
}

export async function changeGroupMemberRole(
  slug: string,
  username: string,
  input: UpdateGroupMemberRoleRequest,
): Promise<Group> {
  const body = updateGroupMemberRoleRequestSchema.parse(input);
  return groupResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/members/${username}/role`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).group;
}

export async function removeGroupMember(slug: string, username: string): Promise<void> {
  groupOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/members/${username}`, { method: 'DELETE' }),
  );
}

export async function fetchGroupPosts(slug: string, cursor?: string) {
  return groupPostsResponseSchema.parse(
    await json(url(`/api/v1/groups/${slug}/posts`, { cursor, limit: 10 }).toString()),
  );
}

export async function createGroupPost(slug: string, input: CreateGroupPostRequest): Promise<Post> {
  return createPostResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/posts`, { method: 'POST', body: JSON.stringify(input) }),
  ).post;
}

export async function hideGroupPost(slug: string, publicId: string, reason?: string) {
  const body = groupModerationReasonRequestSchema.parse(reason ? { reason } : {});
  groupOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/posts/${publicId}/hide`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  );
}

export async function hideGroupComment(slug: string, publicId: string, reason?: string) {
  const body = groupModerationReasonRequestSchema.parse(reason ? { reason } : {});
  groupOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/comments/${publicId}/hide`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  );
}

export async function banGroupMember(slug: string, username: string, input: BanGroupMemberRequest) {
  const body = banGroupMemberRequestSchema.parse(input);
  groupOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/members/${username}/ban`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function unbanGroupMember(slug: string, username: string) {
  groupOkResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/members/${username}/unban`, { method: 'POST' }),
  );
}

export async function fetchGroupBans(slug: string) {
  return groupBansResponseSchema.parse(await json(`/api/v1/groups/${slug}/bans`)).bans;
}

export async function fetchGroupManagedComments(slug: string) {
  return groupManagedCommentsResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/comments?limit=30`),
  ).comments;
}

export async function fetchGroupManagedEvents(slug: string) {
  return groupManagedEventsResponseSchema.parse(await json(`/api/v1/groups/${slug}/events`)).events;
}

export async function fetchGroupModeration(slug: string) {
  return groupModerationResponseSchema.parse(await json(`/api/v1/groups/${slug}/moderation`));
}

export async function uploadGroupImage(slug: string, kind: 'avatar' | 'cover', file: File) {
  const response = await fetch(`/api/v1/groups/${slug}/${kind}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type,
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    credentials: 'include',
    body: file,
  });
  if (!response.ok) throw await parseError(response);
  return groupResponseSchema.parse(await response.json()).group;
}

export async function clearGroupImage(slug: string, kind: 'avatar' | 'cover') {
  return groupResponseSchema.parse(
    await json(`/api/v1/groups/${slug}/${kind}`, { method: 'DELETE' }),
  ).group;
}
