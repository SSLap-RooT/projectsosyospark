// Generated from apps/web/src/features/organizations/organizations-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  createOrganizationInvitationRequestSchema,
  createOrganizationProfileRequestSchema,
  createOrganizationRequestSchema,
  organizationDocumentsResponseSchema,
  organizationInvitationsResponseSchema,
  organizationMineResponseSchema,
  organizationManageResponseSchema,
  organizationMembersResponseSchema,
  organizationOkResponseSchema,
  organizationProfileResponseSchema,
  organizationsResponseSchema,
  createOrganizationAnnouncementSchema,
  organizationAnnouncementResponseSchema,
  organizationAnnouncementsResponseSchema,
  updateOrganizationAnnouncementSchema,
  updateOrganizationMemberRoleRequestSchema,
  createGroupPostRequestSchema,
  createPostResponseSchema,
  feedResponseSchema,
  organizationAmenitiesResponseSchema,
  organizationGalleryResponseSchema,
  organizationMenuResponseSchema,
  createOrganizationMenuItemResponseSchema,
  businessFacilitiesResponseSchema,
  updateBusinessFacilitiesRequestSchema,
  updateOrganizationAmenitiesRequestSchema,
  updateOrganizationOpeningHoursRequestSchema,
  updateOrganizationProfileRequestSchema,
  updateOrganizationRequestSchema,
  updateOrganizationMenuCategoryRequestSchema,
  updateOrganizationMenuItemRequestSchema,
  deletePostResponseSchema,
  uploadPostMediaResponseSchema,
  updateOrganizationPostRequestSchema,
  boostPostRequestSchema,
  boostPostResponseSchema,
  type BoostedPostStatus,
  type BoostPackageType,
  type UpdateOrganizationPostRequest,
  type CreateGroupPostRequest,
  type CreateOrganizationInvitationRequest,
  type CreateOrganizationProfileRequest,
  type CreateOrganizationRequest,
  type OrganizationManage,
  type OrganizationsCursorQuery,
  type PublicOrganizationProfile,
  type UpdateOrganizationMemberRoleRequest,
  type UpdateOrganizationProfileRequest,
  type UpdateOrganizationRequest,
  type CreateOrganizationAnnouncement,
  type UpdateOrganizationAnnouncement,
  type UpdateBusinessFacilitiesRequest,
} from '@sosyospark/contracts';

export class OrganizationsApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'OrganizationsApiError';
  }
}

async function parseError(response: Response) {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success) {
      return new OrganizationsApiError(parsed.data.code, parsed.data.message, response.status);
    }
  } catch {
    // fallback below
  }
  return new OrganizationsApiError('UNKNOWN', 'Request failed', response.status);
}

function url(path: string, query?: OrganizationsCursorQuery): URL {
  const target = new URL(path, API_ORIGIN);
  if (query?.cursor) target.searchParams.set('cursor', query.cursor);
  if (query?.limit) target.searchParams.set('limit', String(query.limit));
  if (query?.type) target.searchParams.set('type', query.type);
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

export async function fetchOrganizations(query?: OrganizationsCursorQuery) {
  return organizationsResponseSchema.parse(
    await json(url('/api/v1/organizations', query).toString()),
  );
}

export async function fetchFollowingOrganizations(query?: OrganizationsCursorQuery) {
  return organizationsResponseSchema.parse(
    await json(url('/api/v1/organizations/following', query).toString()),
  );
}

export async function fetchOrganization(slug: string): Promise<PublicOrganizationProfile> {
  return organizationProfileResponseSchema.parse(await json(`/api/v1/organizations/${slug}`))
    .organization;
}

export async function followOrganization(slug: string) {
  return organizationProfileResponseSchema.parse(
    await json(`/api/v1/organizations/${slug}/follow`, { method: 'POST' }),
  ).organization;
}

export async function unfollowOrganization(slug: string) {
  return organizationProfileResponseSchema.parse(
    await json(`/api/v1/organizations/${slug}/follow`, { method: 'DELETE' }),
  ).organization;
}

export async function createOrganization(input: CreateOrganizationRequest) {
  const body = createOrganizationRequestSchema.parse(input);
  return organizationManageResponseSchema.parse(
    await json('/api/v1/organizations', { method: 'POST', body: JSON.stringify(body) }),
  ).organization;
}

export async function fetchMine(query?: OrganizationsCursorQuery) {
  return organizationMineResponseSchema.parse(
    await json(url('/api/v1/organizations/mine', query).toString()),
  );
}

export async function fetchManage(publicId: string): Promise<OrganizationManage> {
  return organizationManageResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/manage`),
  ).organization;
}

export async function submitOrganization(publicId: string): Promise<OrganizationManage> {
  return organizationManageResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/submit`, { method: 'POST' }),
  ).organization;
}

export async function updateOrganization(publicId: string, input: UpdateOrganizationRequest) {
  return organizationManageResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(updateOrganizationRequestSchema.parse(input)),
    }),
  ).organization;
}

export async function createOrganizationProfile(
  publicId: string,
  input: CreateOrganizationProfileRequest,
) {
  const body = createOrganizationProfileRequestSchema.parse(input);
  return organizationManageResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/profiles`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).organization;
}

export async function uploadOrganizationDocument(params: {
  publicId: string;
  documentType: 'tax_certificate' | 'official_authorization' | 'registration_document' | 'other';
  file: File;
}) {
  const target = new URL(`/api/v1/organizations/${params.publicId}/documents`, API_ORIGIN);
  target.searchParams.set('documentType', params.documentType);
  const response = await fetch(target, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': params.file.type,
      'X-Upload-Filename': encodeURIComponent(params.file.name),
    },
    body: params.file,
  });
  if (!response.ok) throw await parseError(response);
  return organizationDocumentsResponseSchema.parse(await response.json()).documents;
}

export async function uploadOrganizationLogo(publicId: string, file: File) {
  const response = await fetch(`/api/v1/organizations/${publicId}/logo`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': file.type, 'X-Upload-Filename': encodeURIComponent(file.name) },
    body: file,
  });
  if (!response.ok) throw await parseError(response);
  return organizationManageResponseSchema.parse(await response.json()).organization;
}

export async function fetchOrganizationDocuments(publicId: string) {
  return organizationDocumentsResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/documents`),
  ).documents;
}

export async function fetchOrganizationMembers(publicId: string) {
  return organizationMembersResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/members`),
  ).members;
}

export async function inviteOrganizationMember(
  publicId: string,
  input: CreateOrganizationInvitationRequest,
) {
  const body = createOrganizationInvitationRequestSchema.parse(input);
  return organizationInvitationsResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/invitations`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).invitations;
}

export async function changeOrganizationMemberRole(
  publicId: string,
  username: string,
  input: UpdateOrganizationMemberRoleRequest,
) {
  const body = updateOrganizationMemberRoleRequestSchema.parse(input);
  return organizationMembersResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/members/${username}/role`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).members;
}

export async function revokeOrganizationMember(publicId: string, username: string) {
  organizationOkResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/members/${username}`, { method: 'DELETE' }),
  );
}

export async function fetchOrganizationAnnouncements(slug: string) {
  return organizationAnnouncementsResponseSchema.parse(
    await json(`/api/v1/organizations/${slug}/announcements`),
  ).announcements;
}

export async function fetchManagedAnnouncements(publicId: string) {
  return organizationAnnouncementsResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/announcements/manage`),
  ).announcements;
}

export async function createOrganizationAnnouncement(
  publicId: string,
  input: CreateOrganizationAnnouncement,
) {
  const body = createOrganizationAnnouncementSchema.parse(input);
  return organizationAnnouncementResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/announcements`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).announcement;
}

export async function updateOrganizationAnnouncement(
  publicId: string,
  announcementPublicId: string,
  input: UpdateOrganizationAnnouncement,
) {
  const body = updateOrganizationAnnouncementSchema.parse(input);
  return organizationAnnouncementResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/announcements/${announcementPublicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).announcement;
}

export async function publishOrganizationAnnouncement(
  publicId: string,
  announcementPublicId: string,
) {
  return organizationAnnouncementResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/announcements/${announcementPublicId}/publish`, {
      method: 'POST',
    }),
  ).announcement;
}

export async function fetchOrganizationPosts(slug: string, cursor?: string) {
  const query = new URLSearchParams({ limit: '10' });
  if (cursor) query.set('cursor', cursor);
  return feedResponseSchema.parse(
    await json(`/api/v1/organizations/${encodeURIComponent(slug)}/posts?${query}`),
  );
}

export async function fetchManagedOrganizationPosts(publicId: string, cursor?: string) {
  const query = cursor ? `?${new URLSearchParams({ cursor }).toString()}` : '';
  return feedResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/posts/manage${query}`),
  );
}

export async function createOrganizationPost(publicId: string, input: CreateGroupPostRequest) {
  const body = createGroupPostRequestSchema.parse(input);
  return createPostResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/posts`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).post;
}

export async function updateOrganizationPost(
  publicId: string,
  postPublicId: string,
  input: UpdateOrganizationPostRequest,
) {
  const body = updateOrganizationPostRequestSchema.parse(input);
  return createPostResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/posts/${postPublicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).post;
}

export async function fetchOrganizationMenu(slug: string) {
  return organizationMenuResponseSchema.parse(await json(`/api/v1/organizations/${slug}/menu`))
    .categories;
}

export async function fetchManagedMenu(publicId: string) {
  return organizationMenuResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/menu/manage`),
  ).categories;
}

export async function createMenuCategory(publicId: string, name: string) {
  return organizationMenuResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/menu/categories`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  ).categories;
}

export async function createMenuItem(
  publicId: string,
  categoryPublicId: string,
  input: { name: string; description?: string; priceKurus: number },
) {
  return createOrganizationMenuItemResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/menu/categories/${categoryPublicId}/items`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  );
}

export async function fetchOrganizationAmenities(slug: string) {
  return organizationAmenitiesResponseSchema.parse(
    await json(`/api/v1/organizations/${slug}/amenities`),
  ).amenities;
}

export async function fetchManagedAmenities(publicId: string) {
  return organizationAmenitiesResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/amenities/manage`),
  ).amenities;
}

export async function updateOrganizationAmenities(publicId: string, slugs: string[]) {
  const body = updateOrganizationAmenitiesRequestSchema.parse({ slugs });
  return organizationAmenitiesResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/amenities`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  ).amenities;
}

export async function fetchOrganizationFacilities(slug: string) {
  return businessFacilitiesResponseSchema.parse(
    await json(`/api/v1/organizations/${slug}/facilities`),
  ).facilities;
}

export async function fetchManagedFacilities(publicId: string) {
  return businessFacilitiesResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/facilities/manage`),
  ).facilities;
}

export async function updateOrganizationFacilities(
  publicId: string,
  input: UpdateBusinessFacilitiesRequest,
) {
  const body = updateBusinessFacilitiesRequestSchema.parse(input);
  return businessFacilitiesResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/facilities`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  ).facilities;
}

export async function updateOpeningHours(
  publicId: string,
  openingHours: {
    days: { weekday: number; closed: boolean; open: string | null; close: string | null }[];
  } | null,
) {
  const body = updateOrganizationOpeningHoursRequestSchema.parse({ openingHours });
  return organizationManageResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/opening-hours`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).organization;
}

export async function fetchOrganizationGallery(slug: string) {
  return organizationGalleryResponseSchema.parse(
    await json(`/api/v1/organizations/${slug}/gallery`),
  ).images;
}

function profileTargetQuery(profilePublicId?: string) {
  return profilePublicId ? `?${new URLSearchParams({ profilePublicId })}` : '';
}

export async function fetchManagedGallery(publicId: string, profilePublicId?: string) {
  return organizationGalleryResponseSchema.parse(
    await json(
      `/api/v1/organizations/${publicId}/gallery/manage${profileTargetQuery(profilePublicId)}`,
    ),
  ).images;
}

export async function uploadOrganizationCover(
  publicId: string,
  file: File,
  profilePublicId?: string,
) {
  const response = await fetch(
    `/api/v1/organizations/${publicId}/cover${profileTargetQuery(profilePublicId)}`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': file.type, 'X-Upload-Filename': encodeURIComponent(file.name) },
      body: file,
    },
  );
  if (!response.ok) throw await parseError(response);
  return organizationManageResponseSchema.parse(await response.json()).organization;
}

export async function uploadOrganizationGalleryImage(
  publicId: string,
  file: File,
  profilePublicId?: string,
) {
  const response = await fetch(
    `/api/v1/organizations/${publicId}/gallery${profileTargetQuery(profilePublicId)}`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': file.type, 'X-Upload-Filename': encodeURIComponent(file.name) },
      body: file,
    },
  );
  if (!response.ok) throw await parseError(response);
  return organizationGalleryResponseSchema.parse(await response.json()).images;
}

export async function deleteOrganizationGalleryImage(
  publicId: string,
  imagePublicId: string,
  profilePublicId?: string,
) {
  return organizationGalleryResponseSchema.parse(
    await json(
      `/api/v1/organizations/${publicId}/gallery/${imagePublicId}${profileTargetQuery(profilePublicId)}`,
      { method: 'DELETE' },
    ),
  ).images;
}

export async function updateOrganizationProfile(
  publicId: string,
  profilePublicId: string,
  input: UpdateOrganizationProfileRequest,
) {
  const body = updateOrganizationProfileRequestSchema.parse(input);
  return organizationManageResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/profiles/${profilePublicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).organization;
}

export async function updateMenuCategory(
  publicId: string,
  categoryPublicId: string,
  input: { name?: string; position?: number; active?: boolean },
) {
  const body = updateOrganizationMenuCategoryRequestSchema.parse(input);
  return organizationMenuResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/menu/categories/${categoryPublicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).categories;
}

export async function updateMenuItem(
  publicId: string,
  itemPublicId: string,
  input: {
    name?: string;
    description?: string;
    priceKurus?: number;
    position?: number;
    active?: boolean;
  },
) {
  const body = updateOrganizationMenuItemRequestSchema.parse(input);
  return organizationMenuResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/menu-items/${itemPublicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).categories;
}

export async function uploadOrganizationPostMedia(publicId: string, file: File) {
  const response = await fetch(`/api/v1/organizations/${publicId}/posts/media`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type,
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    body: file,
  });
  if (!response.ok) throw await parseError(response);
  return uploadPostMediaResponseSchema.parse(await response.json());
}

export async function uploadMenuItemImage(publicId: string, itemPublicId: string, file: File) {
  const response = await fetch(
    `/api/v1/organizations/${publicId}/menu-items/${itemPublicId}/image`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': file.type,
        'X-Upload-Filename': encodeURIComponent(file.name),
      },
      body: file,
    },
  );
  if (!response.ok) throw await parseError(response);
  return organizationMenuResponseSchema.parse(await response.json()).categories;
}

export async function deleteOrganizationPost(publicId: string, postPublicId: string) {
  deletePostResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/posts/${postPublicId}`, { method: 'DELETE' }),
  );
}

export async function fetchBoostStatus(
  publicId: string,
  postPublicId: string,
): Promise<BoostedPostStatus | null> {
  return boostPostResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/posts/${postPublicId}/boost`),
  ).boost;
}

export async function boostOrganizationPost(
  publicId: string,
  postPublicId: string,
  packageType: BoostPackageType,
): Promise<BoostedPostStatus | null> {
  const body = boostPostRequestSchema.parse({ packageType });
  return boostPostResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/posts/${postPublicId}/boost`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).boost;
}

export async function archiveOrganizationAnnouncement(
  publicId: string,
  announcementPublicId: string,
) {
  return organizationAnnouncementResponseSchema.parse(
    await json(`/api/v1/organizations/${publicId}/announcements/${announcementPublicId}/archive`, {
      method: 'POST',
    }),
  ).announcement;
}
