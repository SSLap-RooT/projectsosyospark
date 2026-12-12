// Generated from apps/web/src/features/moderation/moderation-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  createModerationAppealSchema,
  createEventDmReportSchema,
  createModerationReportSchema,
  moderationAppealResponseSchema,
  moderationAppealsResponseSchema,
  moderationReasonsResponseSchema,
  moderationReportResponseSchema,
  moderationReportsResponseSchema,
  type CreateModerationReport,
  type CreateEventDmReport,
} from '@sosyospark/contracts';
import { apiErrorResponseSchema } from '@sosyospark/contracts/auth';

export type ModerationReasonCode = CreateModerationReport['reasonCode'];
export type ModerationTargetType = CreateModerationReport['targetType'];

export class ModerationApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ModerationApiError';
  }
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) {
    let error = new ModerationApiError('UNKNOWN', 'Request failed', response.status);
    try {
      const parsed = apiErrorResponseSchema.safeParse(await response.json());
      if (parsed.success)
        error = new ModerationApiError(parsed.data.code, parsed.data.message, response.status);
    } catch {
      // keep the generic error
    }
    throw error;
  }
  return (await response.json()) as T;
}

export async function fetchReportReasons(): Promise<ModerationReasonCode[]> {
  const response = moderationReasonsResponseSchema.parse(await json('/api/v1/reports/reasons'));
  return response.reasons.map((reason) => reason.code);
}

export async function createReport(input: {
  targetType: ModerationTargetType;
  targetPublicId: string;
  reasonCode: ModerationReasonCode;
  description?: string;
}) {
  const body: CreateModerationReport = createModerationReportSchema.parse({
    targetType: input.targetType,
    targetPublicId: input.targetPublicId,
    reasonCode: input.reasonCode,
    description: input.description?.trim() ? input.description.trim() : null,
  });
  return moderationReportResponseSchema.parse(
    await json('/api/v1/reports', { method: 'POST', body: JSON.stringify(body) }),
  ).report;
}

export async function createEventConversationPeerReport(
  conversationPublicId: string,
  input: CreateEventDmReport,
) {
  const body = createEventDmReportSchema.parse(input);
  return moderationReportResponseSchema.parse(
    await json(`/api/v1/reports/event-conversations/${conversationPublicId}/peer`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ).report;
}

export async function createEventConversationMessageReport(
  conversationPublicId: string,
  messagePublicId: string,
  input: CreateEventDmReport,
) {
  const body = createEventDmReportSchema.parse(input);
  return moderationReportResponseSchema.parse(
    await json(
      `/api/v1/reports/event-conversations/${conversationPublicId}/messages/${messagePublicId}`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  ).report;
}

export async function fetchMyReports(limit = 20) {
  return moderationReportsResponseSchema.parse(await json(`/api/v1/reports/mine?limit=${limit}`))
    .reports;
}

export async function fetchMyAppeals(limit = 20) {
  return moderationAppealsResponseSchema.parse(await json(`/api/v1/appeals/mine?limit=${limit}`))
    .appeals;
}

export async function createAppeal(sanctionPublicId: string, message: string) {
  const body = createModerationAppealSchema.parse({ sanctionPublicId, message });
  return moderationAppealResponseSchema.parse(
    await json('/api/v1/appeals', { method: 'POST', body: JSON.stringify(body) }),
  ).appeal;
}
