import {
  apiErrorResponseSchema,
  newsEligibilitySchema,
  newsHistorySchema,
  newsItemSchema,
  newsListSchema,
  reporterListSchema,
  type NewsDecision,
  type NewsItem,
  type NewsSubmission,
  type ReporterDecision,
} from '@sosyospark/contracts';
import { invalidateRequestCache } from '../auth/client-request-cache';
import { FeedApiError } from '../feed/feed-api';

async function request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
  const response = await fetch(`/api/v1/news${path}`, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    const error = apiErrorResponseSchema.pick({ code: true }).safeParse(data);
    throw new FeedApiError(
      error.success ? (error.data.code ?? 'NEWS_ERROR') : 'NEWS_ERROR',
      'News request failed',
      response.status,
    );
  }
  if (method !== 'GET') {
    invalidateRequestCache('feed:first:');
    window.dispatchEvent(new Event('sosyospark:notification-count-changed'));
  }
  return data;
}
export async function fetchNewsEligibility() {
  return newsEligibilitySchema.parse(await request('/eligibility'));
}
export async function fetchNews(review = false, cursor?: string, status?: NewsItem['status']) {
  const query = new URLSearchParams();
  if (cursor) query.set('cursor', cursor);
  if (status) query.set('status', status);
  return newsListSchema.parse(await request(`/${review ? 'review' : 'mine'}?${query}`));
}
export async function submitNews(input: NewsSubmission, publicId?: string) {
  return newsItemSchema.parse(
    await request(publicId ? `/${publicId}` : '', publicId ? 'PATCH' : 'POST', input),
  );
}
export async function decideNews(publicId: string, input: NewsDecision) {
  return newsItemSchema.parse(await request(`/${publicId}/decision`, 'POST', input));
}
export async function fetchNewsHistory(publicId: string) {
  return newsHistorySchema.parse(await request(`/${publicId}/history`));
}
export async function fetchReporters(search = '', offset = 0) {
  return reporterListSchema.parse(
    await request(`/reporters?${new URLSearchParams({ search, offset: String(offset) })}`),
  );
}
export async function decideReporter(userId: string, provinceId: string, input: ReporterDecision) {
  await request(`/reporters/${userId}/${provinceId}`, 'PATCH', input);
}
