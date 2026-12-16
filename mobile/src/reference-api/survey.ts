// Generated from apps/web/src/features/survey/survey-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  adminInterestCategoriesResponseSchema,
  adminInterestCategoryRequestSchema,
  adminInterestRequestSchema,
  adminInterestPatchRequestSchema,
  adminInterestsResponseSchema,
  adminSurveyOptionRequestSchema,
  adminSurveyOptionPatchRequestSchema,
  adminSurveyOptionWeightsRequestSchema,
  adminSurveyOptionsResponseSchema,
  adminSurveyQuestionRequestSchema,
  adminSurveyQuestionPatchRequestSchema,
  adminSurveyQuestionsResponseSchema,
  hideRecommendationRequestSchema,
  memberInterestsResponseSchema,
  recommendationsResponseSchema,
  surveyQuestionsResponseSchema,
  surveySubmitResponseSchema,
  updateMemberInterestsRequestSchema,
  type AdminInterestCategoryRequest,
  type AdminInterestRequest,
  type AdminInterestPatchRequest,
  type AdminSurveyOptionRequest,
  type AdminSurveyOptionPatchRequest,
  type AdminSurveyOptionWeightsRequest,
  type AdminSurveyQuestionRequest,
  type AdminSurveyQuestionPatchRequest,
  type RecommendationItem,
  type RecommendationSurface,
  type MemberInterest,
  type SubmitSurveyAnswersRequest,
  type SurveyQuestion,
} from '@sosyospark/contracts';

export class SurveyApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string = 'UNKNOWN',
  ) {
    super(message);
    this.name = 'SurveyApiError';
  }
}

async function parseError(response: Response) {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success)
      return new SurveyApiError(response.status, parsed.data.message, parsed.data.code);
  } catch {
    // fallback
  }
  return new SurveyApiError(response.status, 'Request failed');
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

export async function fetchSurveyQuestions(): Promise<{
  questions: SurveyQuestion[];
  completed: boolean;
}> {
  return surveyQuestionsResponseSchema.parse(await json('/api/v1/survey'));
}

export async function submitSurveyAnswers(input: SubmitSurveyAnswersRequest) {
  return surveySubmitResponseSchema.parse(
    await json('/api/v1/survey/answers', { method: 'POST', body: JSON.stringify(input) }),
  );
}

export async function fetchMemberInterests(): Promise<MemberInterest[]> {
  return memberInterestsResponseSchema.parse(await json('/api/v1/survey/interests')).interests;
}

export async function completeInterestSelection(
  interestPublicIds: string[],
): Promise<MemberInterest[]> {
  const input = updateMemberInterestsRequestSchema.parse({ interestPublicIds });
  return memberInterestsResponseSchema.parse(
    await json('/api/v1/survey/selection', { method: 'POST', body: JSON.stringify(input) }),
  ).interests;
}

export async function updateMemberInterests(
  interestPublicIds: string[],
): Promise<MemberInterest[]> {
  const input = updateMemberInterestsRequestSchema.parse({ interestPublicIds });
  return memberInterestsResponseSchema.parse(
    await json('/api/v1/survey/interests', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  ).interests;
}

export async function fetchRecommendations(surface: RecommendationSurface, limit = 8) {
  const target = new URL('/api/v1/recommendations', API_ORIGIN);
  target.searchParams.set('surface', surface);
  target.searchParams.set('limit', String(limit));
  return recommendationsResponseSchema.parse(await json(target.toString())).items;
}

export async function hideRecommendation(
  item: Pick<RecommendationItem, 'entityType' | 'publicId'>,
  reason?: string,
) {
  const body = hideRecommendationRequestSchema.parse({
    entityType: item.entityType,
    entityPublicId: item.publicId,
    ...(reason ? { reason } : {}),
  });
  await json('/api/v1/recommendations/hide', { method: 'POST', body: JSON.stringify(body) });
}

export async function fetchAdminSurveyCategories() {
  return adminInterestCategoriesResponseSchema.parse(await json('/api/v1/admin/survey/categories'));
}

export async function createAdminSurveyCategory(input: AdminInterestCategoryRequest) {
  return adminInterestCategoriesResponseSchema.parse(
    await json('/api/v1/admin/survey/categories', {
      method: 'POST',
      body: JSON.stringify(adminInterestCategoryRequestSchema.parse(input)),
    }),
  );
}

export async function patchAdminSurveyCategory(
  publicId: string,
  input: { name?: string; description?: string | null; active?: boolean; position?: number },
) {
  return adminInterestCategoriesResponseSchema.parse(
    await json(`/api/v1/admin/survey/categories/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  );
}

export async function fetchAdminInterests() {
  return adminInterestsResponseSchema.parse(await json('/api/v1/admin/survey/interests'));
}

export async function createAdminInterest(input: AdminInterestRequest) {
  return adminInterestsResponseSchema.parse(
    await json('/api/v1/admin/survey/interests', {
      method: 'POST',
      body: JSON.stringify(adminInterestRequestSchema.parse(input)),
    }),
  );
}

export async function patchAdminInterest(publicId: string, input: AdminInterestPatchRequest) {
  return adminInterestsResponseSchema.parse(
    await json(`/api/v1/admin/survey/interests/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(adminInterestPatchRequestSchema.parse(input)),
    }),
  );
}

export async function fetchAdminSurveyQuestions() {
  return adminSurveyQuestionsResponseSchema.parse(await json('/api/v1/admin/survey/questions'));
}

export async function deleteAdminInterest(publicId: string) {
  return adminInterestsResponseSchema.parse(
    await json(`/api/v1/admin/survey/interests/${publicId}`, { method: 'DELETE' }),
  );
}

export async function createAdminSurveyQuestion(input: AdminSurveyQuestionRequest) {
  return adminSurveyQuestionsResponseSchema.parse(
    await json('/api/v1/admin/survey/questions', {
      method: 'POST',
      body: JSON.stringify(adminSurveyQuestionRequestSchema.parse(input)),
    }),
  );
}

export async function patchAdminSurveyQuestion(
  publicId: string,
  input: AdminSurveyQuestionPatchRequest,
) {
  return adminSurveyQuestionsResponseSchema.parse(
    await json(`/api/v1/admin/survey/questions/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(adminSurveyQuestionPatchRequestSchema.parse(input)),
    }),
  );
}

export async function fetchAdminSurveyOptions() {
  return adminSurveyOptionsResponseSchema.parse(await json('/api/v1/admin/survey/options'));
}

export async function createAdminSurveyOption(input: AdminSurveyOptionRequest) {
  return adminSurveyOptionsResponseSchema.parse(
    await json('/api/v1/admin/survey/options', {
      method: 'POST',
      body: JSON.stringify(adminSurveyOptionRequestSchema.parse(input)),
    }),
  );
}

export async function patchAdminSurveyOption(
  publicId: string,
  input: AdminSurveyOptionPatchRequest,
) {
  return adminSurveyOptionsResponseSchema.parse(
    await json(`/api/v1/admin/survey/options/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(adminSurveyOptionPatchRequestSchema.parse(input)),
    }),
  );
}

export async function putAdminSurveyOptionWeights(
  publicId: string,
  input: AdminSurveyOptionWeightsRequest,
) {
  return adminSurveyOptionsResponseSchema.parse(
    await json(`/api/v1/admin/survey/options/${publicId}/weights`, {
      method: 'PUT',
      body: JSON.stringify(adminSurveyOptionWeightsRequestSchema.parse(input)),
    }),
  );
}
