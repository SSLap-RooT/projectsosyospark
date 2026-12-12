// Generated from apps/web/src/features/governance/governance-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  communityApplicationResponseSchema,
  communityApplicationsResponseSchema,
  communityAssignmentsResponseSchema,
  communityAssignmentsQuerySchema,
  communityOkResponseSchema,
  revokeCommunityAssignmentSchema,
  createCommunityApplicationRequestSchema,
  type CommunityApplication,
  type CommunityAssignment,
  type CommunityRole,
  type CreateCommunityApplicationRequest,
} from '@sosyospark/contracts';

export class GovernanceApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'GovernanceApiError';
    this.code = code;
    this.status = status;
  }
}

async function parseError(response: Response): Promise<GovernanceApiError> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success) {
      return new GovernanceApiError(parsed.data.code, parsed.data.message, response.status);
    }
  } catch {
    // fallback
  }
  return new GovernanceApiError('UNKNOWN', 'Request failed', response.status);
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

export async function fetchMyCommunityApplications(): Promise<CommunityApplication[]> {
  return communityApplicationsResponseSchema.parse(
    await json('/api/v1/community-applications/mine?limit=50'),
  ).applications;
}

export async function fetchMyCommunityAssignments(): Promise<CommunityAssignment[]> {
  return communityAssignmentsResponseSchema.parse(
    await json('/api/v1/community-applications/assignments'),
  ).assignments;
}

export async function fetchAdminAssignments(
  query: Partial<ReturnType<typeof communityAssignmentsQuerySchema.parse>> = {},
) {
  const input = communityAssignmentsQuerySchema.parse(query);
  const target = new URL('/api/v1/admin/community-assignments', API_ORIGIN);
  for (const [key, value] of Object.entries(input))
    if (value !== undefined) target.searchParams.set(key, String(value));
  return communityAssignmentsResponseSchema.parse(await json(target.toString()));
}

export async function revokeAdminAssignment(
  publicId: string,
  input: ReturnType<typeof revokeCommunityAssignmentSchema.parse>,
) {
  return communityOkResponseSchema.parse(
    await json(`/api/v1/admin/community-assignments/${publicId}/revoke`, {
      method: 'POST',
      body: JSON.stringify(revokeCommunityAssignmentSchema.parse(input)),
    }),
  );
}

export async function createCommunityApplication(
  input: CreateCommunityApplicationRequest,
): Promise<CommunityApplication> {
  const body = createCommunityApplicationRequestSchema.parse(input);
  return communityApplicationResponseSchema.parse(
    await json('/api/v1/community-applications', { method: 'POST', body: JSON.stringify(body) }),
  ).application;
}

export async function fetchAdminCommunityApplications(role?: CommunityRole) {
  const target = new URL('/api/v1/admin/community-applications', API_ORIGIN);
  target.searchParams.set('limit', '50');
  target.searchParams.set('status', 'pending');
  if (role) target.searchParams.set('role', role);
  return communityApplicationsResponseSchema.parse(await json(target.toString()));
}

export async function decideCommunityApplication(
  publicId: string,
  action: 'approve' | 'reject',
  reason?: string,
) {
  return communityApplicationResponseSchema.parse(
    await json(`/api/v1/admin/community-applications/${publicId}/${action}`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  ).application;
}

export const COMMUNITY_ROLES: CommunityRole[] = [
  'group_representative',
  'province_representative',
  'district_representative',
];
