// Generated from apps/web/src/features/reviews/reviews-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  businessReviewsResponseSchema,
  createReviewSchema,
  eventReviewsResponseSchema,
  reviewInputSchema,
  reviewResponseSchema,
  type CreateReview,
  type ReviewInput,
} from '@sosyospark/contracts';
async function json(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`/api/v1${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    const error = apiErrorResponseSchema.safeParse(data);
    throw new Error(error.success ? error.data.code : 'REVIEW_REQUEST_FAILED');
  }
  return data;
}
export async function fetchEventReviews(slug: string, cursor?: string) {
  return eventReviewsResponseSchema.parse(
    await json(
      `/events/${encodeURIComponent(slug)}/reviews?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  );
}
export async function fetchBusinessReviews(slug: string, limit = 20, cursor?: string) {
  return businessReviewsResponseSchema.parse(
    await json(
      `/organizations/${encodeURIComponent(slug)}/reviews?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  );
}
export async function createReview(slug: string, input: CreateReview) {
  return reviewResponseSchema.parse(
    await json(`/events/${encodeURIComponent(slug)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(createReviewSchema.parse(input)),
    }),
  ).review;
}
export async function updateReview(publicId: string, input: ReviewInput) {
  return reviewResponseSchema.parse(
    await json(`/reviews/${encodeURIComponent(publicId)}`, {
      method: 'PATCH',
      body: JSON.stringify(reviewInputSchema.parse(input)),
    }),
  ).review;
}
export async function deleteReview(publicId: string) {
  await json(`/reviews/${encodeURIComponent(publicId)}`, { method: 'DELETE' });
}
