'use client';

import {
  businessQueueSchema,
  businessReviewSchema,
  adminGroupsQuerySchema,
  adminEventsQuerySchema,
  adminGroupUpdateSchema,
  adminEventUpdateSchema,
  adminGroupRemoveSchema,
  adminGroupReactivateSchema,
  type AdminGroupsQuery,
  type AdminEventsQuery,
  type AdminGroupUpdate,
  type AdminEventUpdate,
  adminActionOkResponseSchema,
  adminUserBadgesResponseSchema,
  adminUserManagementResponseSchema,
  adminUserPostsQuerySchema,
  adminUserPostsResponseSchema,
  assignAdminUserBadgeSchema,
  grantAdminPremiumSchema,
  removeAdminUserPostSchema,
  revokeAdminPremiumSchema,
  sendAdminSystemMessageSchema,
  adminAuditLogResponseSchema,
  suspiciousUploadsQuerySchema,
  suspiciousUploadsResponseSchema,
  adminDashboardResponseSchema,
  adminLocationChangeRequestsResponseSchema,
  adminUserResponseSchema,
  adminUsersQuerySchema,
  adminUsersResponseSchema,
  auditLogQuerySchema,
  createModerationSanctionSchema,
  dismissModerationReportSchema,
  moderationAppealResponseSchema,
  moderationAppealsResponseSchema,
  moderationReportResponseSchema,
  moderationReportsResponseSchema,
  moderationSanctionResponseSchema,
  moderationSanctionsResponseSchema,
  removeReportedMessageSchema,
  resolveModerationReportSchema,
  type ModerationAction,
  eventResponseSchema,
  eventsResponseSchema,
  groupResponseSchema,
  groupsResponseSchema,
  adminGroupCategoriesResponseSchema,
  adminEventCategoriesResponseSchema,
  chatBlockedTermResponseSchema,
  chatBlockedTermsResponseSchema,
  createChatBlockedTermSchema,
  createGroupCategoryRequestSchema,
  createEventCategoryRequestSchema,
  updateChatBlockedTermSchema,
  updateGroupCategoryRequestSchema,
  updateEventCategoryRequestSchema,
  locationChangeRequestResponseSchema,
  organizationDocumentResponseSchema,
  organizationDocumentsResponseSchema,
  organizationManageResponseSchema,
  organizationMineResponseSchema,
  premiumPlansResponseSchema,
  premiumSettingsResponseSchema,
  rejectLocationChangeRequestSchema,
  reviewModerationAppealSchema,
  revokeModerationSanctionSchema,
  updatePremiumPlanSchema,
  updatePremiumSettingsSchema,
  badgeDefinitionResponseSchema,
  badgeDefinitionsResponseSchema,
  createBadgeDefinitionRequestSchema,
  updateBadgeDefinitionRequestSchema,
  type CreateBadgeDefinitionRequest,
  type UpdateBadgeDefinitionRequest,
  type CreateChatBlockedTerm,
  type CreateModerationSanction,
  type LocationChangeRequestStatus,
  type UpdateChatBlockedTerm,
  type UpdatePremiumPlan,
  type UpdatePremiumSettings,
} from '@sosyospark/contracts';
import { apiErrorResponseSchema } from '@sosyospark/contracts/auth';

export class AdminApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    /**
     * Arka ucun hataya eklediği makine okunur ayrıntılar (örn. konum değişikliği
     * bekleme süresinin kalan gün sayısı). Mesaj üretmek için kullanılır.
     */
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

async function parseError(response: Response): Promise<AdminApiError> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success)
      return new AdminApiError(
        parsed.data.code,
        parsed.data.message,
        response.status,
        parsed.data.details,
      );
  } catch {
    // fallback below
  }
  return new AdminApiError('UNKNOWN', 'Request failed', response.status);
}

async function json<T>(path: string | URL, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) {
    const error = await parseError(response);
    if (error.code === 'ADMIN_VERIFICATION_REQUIRED' && typeof window !== 'undefined')
      window.dispatchEvent(new Event('admin-verification-required'));
    throw error;
  }
  return (await response.json()) as T;
}

function url(path: string, query?: Record<string, string | number | boolean | undefined>): URL {
  const target = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') target.searchParams.set(key, String(value));
  }
  return target;
}

export async function pendingBusinessLocations() {
  return businessQueueSchema.parse(await json('/api/v1/admin/business-locations'));
}
export async function reviewBusinessLocation(
  id: string,
  input: ReturnType<typeof businessReviewSchema.parse>,
) {
  return json('/api/v1/admin/business-locations/' + id, {
    method: 'POST',
    body: JSON.stringify(businessReviewSchema.parse(input)),
  });
}
export async function fetchAdminDashboard() {
  return adminDashboardResponseSchema.parse(await json('/api/v1/admin/dashboard'));
}

export async function fetchAdminUsers(query?: {
  q?: string;
  status?: string;
  cursor?: string;
  limit?: number;
}) {
  const parsed = adminUsersQuerySchema.partial().parse(query ?? {});
  return adminUsersResponseSchema.parse(await json(url('/api/v1/admin/users', parsed)));
}

export async function fetchAdminUser(publicId: string) {
  return adminUserResponseSchema.parse(await json(`/api/v1/admin/users/${publicId}`)).user;
}

export async function fetchAdminUserManagement(publicId: string) {
  return adminUserManagementResponseSchema.parse(
    await json(`/api/v1/admin/users/${publicId}/management`),
  ).user;
}

export async function sendAdminUserSystemMessage(
  publicId: string,
  input: { subject: string; body: string },
) {
  const body = sendAdminSystemMessageSchema.parse(input);
  return adminActionOkResponseSchema.parse(
    await json(`/api/v1/admin/users/${publicId}/system-messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function grantAdminUserPremium(
  publicId: string,
  input: { planPublicId: string; reason: string },
) {
  const body = grantAdminPremiumSchema.parse(input);
  return adminActionOkResponseSchema.parse(
    await json(`/api/v1/admin/users/${publicId}/premium`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function revokeAdminUserPremium(publicId: string, reason: string) {
  const body = revokeAdminPremiumSchema.parse({ reason });
  return adminActionOkResponseSchema.parse(
    await json(`/api/v1/admin/users/${publicId}/premium`, {
      method: 'DELETE',
      body: JSON.stringify(body),
    }),
  );
}

export async function assignAdminUserBadge(
  publicId: string,
  input: { badgePublicId: string; reason?: string },
) {
  const body = assignAdminUserBadgeSchema.parse(input);
  return adminUserBadgesResponseSchema.parse(
    await json(`/api/v1/admin/users/${publicId}/badges`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).badges;
}

export async function removeAdminUserBadge(publicId: string, badgePublicId: string) {
  return adminUserBadgesResponseSchema.parse(
    await json(`/api/v1/admin/users/${publicId}/badges/${badgePublicId}`, { method: 'DELETE' }),
  ).badges;
}

export async function fetchAdminUserPosts(
  publicId: string,
  query?: { cursor?: string; limit?: number },
) {
  const parsed = adminUserPostsQuerySchema.partial().parse(query ?? {});
  return adminUserPostsResponseSchema.parse(
    await json(url(`/api/v1/admin/users/${publicId}/posts`, parsed)),
  );
}

export async function removeAdminUserPost(publicId: string, postPublicId: string, reason: string) {
  const body = removeAdminUserPostSchema.parse({ reason });
  return adminActionOkResponseSchema.parse(
    await json(`/api/v1/admin/users/${publicId}/posts/${postPublicId}`, {
      method: 'DELETE',
      body: JSON.stringify(body),
    }),
  );
}

export async function fetchReports(query?: { status?: string; cursor?: string; limit?: number }) {
  return moderationReportsResponseSchema.parse(
    await json(url('/api/v1/admin/moderation/reports', query)),
  );
}

export async function fetchReport(publicId: string) {
  return moderationReportResponseSchema.parse(
    await json(`/api/v1/admin/moderation/reports/${publicId}`),
  ).report;
}

export async function assignReport(publicId: string) {
  return moderationReportResponseSchema.parse(
    await json(`/api/v1/admin/moderation/reports/${publicId}/assign`, { method: 'POST' }),
  ).report;
}

export async function dismissReport(publicId: string, reason = 'no_violation') {
  const body = dismissModerationReportSchema.parse({ resolutionCode: reason });
  return moderationReportResponseSchema.parse(
    await json(`/api/v1/admin/moderation/reports/${publicId}/dismiss`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).report;
}

export async function resolveReport(publicId: string, action: ModerationAction, note: string) {
  const body = resolveModerationReportSchema.parse({
    action,
    resolutionNote: note,
  });
  return moderationReportResponseSchema.parse(
    await json(`/api/v1/admin/moderation/reports/${publicId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).report;
}

/**
 * Şikâyete konu mesajı siler ve şikâyeti sonuçlandırır.
 *
 * Eski istemciler için mesaj kaldırma uç noktası korunur.
 */
export async function removeReportedMessage(publicId: string, resolutionNote: string) {
  const body = removeReportedMessageSchema.parse({ resolutionNote });
  return moderationReportResponseSchema.parse(
    await json(`/api/v1/admin/moderation/reports/${publicId}/remove-message`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).report;
}

export async function fetchSanctions(query?: { cursor?: string; limit?: number }) {
  return moderationSanctionsResponseSchema.parse(
    await json(url('/api/v1/admin/moderation/sanctions', query)),
  );
}

export async function createSanction(input: CreateModerationSanction) {
  const body = createModerationSanctionSchema.parse(input);
  return moderationSanctionResponseSchema.parse(
    await json('/api/v1/admin/moderation/sanctions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).sanction;
}

export async function revokeSanction(publicId: string, reason: string) {
  const body = revokeModerationSanctionSchema.parse({ reason });
  return moderationSanctionResponseSchema.parse(
    await json(`/api/v1/admin/moderation/sanctions/${publicId}/revoke`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).sanction;
}

export async function fetchAppeals(query?: { cursor?: string; limit?: number }) {
  return moderationAppealsResponseSchema.parse(
    await json(url('/api/v1/admin/moderation/appeals', query)),
  );
}

export async function decideAppeal(
  publicId: string,
  decision: 'approve' | 'reject',
  note?: string,
) {
  const body = reviewModerationAppealSchema.parse({ reviewNote: note ?? null });
  return moderationAppealResponseSchema.parse(
    await json(`/api/v1/admin/moderation/appeals/${publicId}/${decision}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).appeal;
}

export async function fetchAudit(query?: Partial<ReturnType<typeof auditLogQuerySchema.parse>>) {
  const parsed = auditLogQuerySchema.partial().parse(query ?? {});
  return adminAuditLogResponseSchema.parse(await json(url('/api/v1/admin/audit', parsed)));
}

export async function fetchSuspiciousUploads(query?: { cursor?: string; limit?: number }) {
  const parsed = suspiciousUploadsQuerySchema.partial().parse(query ?? {});
  return suspiciousUploadsResponseSchema.parse(
    await json(url('/api/v1/admin/suspicious-uploads', parsed)),
  );
}

/* ------------------------------------------------------------ approval queues */

export type ApprovalDecision = 'approve' | 'reject' | 'request-changes';

export async function fetchLocationChangeRequests(status?: LocationChangeRequestStatus) {
  return adminLocationChangeRequestsResponseSchema.parse(
    await json(url('/api/v1/admin/location-change-requests', { status })),
  ).requests;
}

export async function decideLocationChangeRequest(
  requestId: string,
  decision: 'approve' | 'reject',
  rejectionReason?: string,
) {
  const body =
    decision === 'reject' ? rejectLocationChangeRequestSchema.parse({ rejectionReason }) : {};
  return locationChangeRequestResponseSchema.parse(
    await json(`/api/v1/admin/location-change-requests/${requestId}/${decision}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).request;
}

export async function fetchPendingOrganizations(query?: {
  limit?: number;
  cursor?: string;
  type?: 'business' | 'institution';
}) {
  return organizationMineResponseSchema.parse(
    await json(url('/api/v1/admin/organizations/pending', query ?? { limit: 20 })),
  );
}

export async function fetchActiveOrganizations(query?: {
  limit?: number;
  cursor?: string;
  type?: 'business' | 'institution';
}) {
  return organizationMineResponseSchema.parse(
    await json(url('/api/v1/admin/organizations/active', query ?? { limit: 20 })),
  );
}

/** Onay ön koşulu kabul edilmiş bir zorunlu belge olduğu için liste şarttır. */
export async function fetchOrganizationDocuments(organizationPublicId: string) {
  return organizationDocumentsResponseSchema.parse(
    await json(`/api/v1/admin/organizations/${organizationPublicId}/documents`),
  ).documents;
}

export async function reviewOrganizationDocument(
  documentPublicId: string,
  action: 'accept' | 'reject',
  reason?: string,
) {
  return organizationDocumentResponseSchema.parse(
    await json(`/api/v1/admin/organization-documents/${documentPublicId}/${action}`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  ).document;
}

/** Belge içeriği ikili (PDF/görsel) döner; önizleme için doğrudan URL kullanılır. */
export function organizationDocumentContentUrl(documentPublicId: string): string {
  return `/api/v1/admin/organization-documents/${documentPublicId}`;
}

export async function decideOrganization(
  publicId: string,
  decision: ApprovalDecision | 'suspend' | 'close',
  reason?: string,
) {
  return organizationManageResponseSchema.parse(
    await json(`/api/v1/admin/organizations/${publicId}/${decision}`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  ).organization;
}

export async function fetchAdminGroupCategories() {
  return adminGroupCategoriesResponseSchema.parse(await json('/api/v1/admin/group-categories'))
    .categories;
}

export async function createAdminGroupCategory(input: {
  slug: string;
  nameKey: string;
  position?: number;
}) {
  const body = createGroupCategoryRequestSchema.parse(input);
  return adminGroupCategoriesResponseSchema.parse(
    await json('/api/v1/admin/group-categories', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).categories;
}

export async function updateAdminGroupCategory(
  slug: string,
  input: { nameKey?: string; active?: boolean; position?: number },
) {
  const body = updateGroupCategoryRequestSchema.parse(input);
  return adminGroupCategoriesResponseSchema.parse(
    await json(`/api/v1/admin/group-categories/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).categories;
}

export async function fetchAdminEventCategories() {
  return adminEventCategoriesResponseSchema.parse(await json('/api/v1/admin/event-categories'))
    .categories;
}

export async function createAdminEventCategory(input: {
  slug: string;
  nameKey: string;
  position?: number;
}) {
  const body = createEventCategoryRequestSchema.parse(input);
  return adminEventCategoriesResponseSchema.parse(
    await json('/api/v1/admin/event-categories', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).categories;
}

export async function updateAdminEventCategory(
  slug: string,
  input: { nameKey?: string; active?: boolean; position?: number },
) {
  const body = updateEventCategoryRequestSchema.parse(input);
  return adminEventCategoriesResponseSchema.parse(
    await json(`/api/v1/admin/event-categories/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).categories;
}

export async function fetchPendingGroups(cursor?: string) {
  const response = groupsResponseSchema.parse(
    await json(url('/api/v1/admin/groups/pending', { limit: 20, ...(cursor ? { cursor } : {}) })),
  );
  return { items: response.groups, nextCursor: response.nextCursor };
}

export async function fetchAdminGroups(query: Partial<AdminGroupsQuery> = {}) {
  return groupsResponseSchema.parse(
    await json(url('/api/v1/admin/groups', adminGroupsQuerySchema.parse(query))),
  );
}

export async function fetchAdminGroup(publicId: string) {
  return groupResponseSchema.parse(await json(`/api/v1/admin/groups/${publicId}`)).group;
}

export async function updateAdminGroup(publicId: string, input: AdminGroupUpdate) {
  return groupResponseSchema.parse(
    await json(`/api/v1/admin/groups/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(adminGroupUpdateSchema.parse(input)),
    }),
  ).group;
}

export async function removeAdminGroup(publicId: string, reason: string) {
  return groupResponseSchema.parse(
    await json(`/api/v1/admin/groups/${publicId}`, {
      method: 'DELETE',
      body: JSON.stringify(adminGroupRemoveSchema.parse({ reason })),
    }),
  ).group;
}

export async function reactivateAdminGroup(publicId: string, reason: string) {
  return groupResponseSchema.parse(
    await json(`/api/v1/admin/groups/${publicId}/reactivate`, {
      method: 'POST',
      body: JSON.stringify(adminGroupReactivateSchema.parse({ reason })),
    }),
  ).group;
}

export async function fetchAdminEvents(query: Partial<AdminEventsQuery> = {}) {
  return eventsResponseSchema.parse(
    await json(url('/api/v1/admin/events', adminEventsQuerySchema.parse(query))),
  );
}

export async function fetchAdminEvent(publicId: string) {
  return eventResponseSchema.parse(await json(`/api/v1/admin/events/${publicId}`)).event;
}

export async function updateAdminEvent(publicId: string, input: AdminEventUpdate) {
  return eventResponseSchema.parse(
    await json(`/api/v1/admin/events/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(adminEventUpdateSchema.parse(input)),
    }),
  ).event;
}

export async function decideGroup(publicId: string, decision: ApprovalDecision, reason?: string) {
  return groupResponseSchema.parse(
    await json(`/api/v1/admin/groups/${publicId}/${decision}`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  ).group;
}

export async function fetchPendingEvents(cursor?: string) {
  const response = eventsResponseSchema.parse(
    await json(url('/api/v1/admin/events/pending', { limit: 20, ...(cursor ? { cursor } : {}) })),
  );
  return { items: response.events, nextCursor: response.nextCursor };
}

export async function decideEvent(
  publicId: string,
  decision: ApprovalDecision | 'cancel',
  reason?: string,
) {
  return eventResponseSchema.parse(
    await json(`/api/v1/admin/events/${publicId}/${decision}`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  ).event;
}

export async function fetchPremiumSettings() {
  return premiumSettingsResponseSchema.parse(await json('/api/v1/admin/premium/settings')).settings;
}

export async function updatePremiumSettings(input: UpdatePremiumSettings) {
  const body = updatePremiumSettingsSchema.parse(input);
  return premiumSettingsResponseSchema.parse(
    await json('/api/v1/admin/premium/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  ).settings;
}

export async function fetchAdminPremiumPlans() {
  return premiumPlansResponseSchema.parse(await json('/api/v1/admin/premium/plans')).plans;
}

export async function updateAdminPremiumPlan(publicId: string, input: UpdatePremiumPlan) {
  const body = updatePremiumPlanSchema.parse(input);
  return premiumPlansResponseSchema.parse(
    await json(`/api/v1/admin/premium/plans/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).plans;
}

export async function fetchChatBlockedTerms() {
  return chatBlockedTermsResponseSchema.parse(await json('/api/v1/admin/moderation/chat-rules'))
    .terms;
}

export async function createChatBlockedTerm(input: CreateChatBlockedTerm) {
  const body = createChatBlockedTermSchema.parse(input);
  return chatBlockedTermResponseSchema.parse(
    await json('/api/v1/admin/moderation/chat-rules', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).term;
}

export async function fetchAdminBadges() {
  return badgeDefinitionsResponseSchema.parse(await json('/api/v1/admin/badges')).badges;
}

export async function createAdminBadge(input: CreateBadgeDefinitionRequest) {
  const body = createBadgeDefinitionRequestSchema.parse(input);
  return badgeDefinitionResponseSchema.parse(
    await json('/api/v1/admin/badges', { method: 'POST', body: JSON.stringify(body) }),
  ).badge;
}

export async function updateAdminBadge(publicId: string, input: UpdateBadgeDefinitionRequest) {
  const body = updateBadgeDefinitionRequestSchema.parse(input);
  return badgeDefinitionResponseSchema.parse(
    await json(`/api/v1/admin/badges/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).badge;
}

export async function uploadAdminBadgeIcon(publicId: string, file: File) {
  const response = await fetch(`/api/v1/admin/badges/${publicId}/icon`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': file.type, 'X-Upload-Filename': encodeURIComponent(file.name) },
    body: file,
  });
  if (!response.ok) throw await parseError(response);
  return badgeDefinitionResponseSchema.parse(await response.json()).badge;
}

export async function updateChatBlockedTerm(publicId: string, input: UpdateChatBlockedTerm) {
  const body = updateChatBlockedTermSchema.parse(input);
  return chatBlockedTermResponseSchema.parse(
    await json(`/api/v1/admin/moderation/chat-rules/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  ).term;
}
