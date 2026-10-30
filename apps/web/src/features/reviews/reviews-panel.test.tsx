import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventReviewsResponse, Review } from '@sosyospark/contracts';
import { BusinessReviewsPanel, EventReviewsPanel } from './reviews-panel';
import {
  createReview,
  deleteReview,
  fetchBusinessReviews,
  fetchEventReviews,
  updateReview,
} from './reviews-api';
vi.mock('./reviews-api', () => ({
  createReview: vi.fn(),
  deleteReview: vi.fn(),
  fetchBusinessReviews: vi.fn(),
  fetchEventReviews: vi.fn(),
  updateReview: vi.fn(),
}));
const review: Review = {
  publicId: '00000000-0000-4000-8000-000000000001',
  target: 'event',
  rating: 4,
  body: 'My verified review',
  author: { username: 'ada', displayName: 'Ada' },
  event: { slug: 'local-event', title: 'Local Event' },
  business: null,
  createdAt: '2026-10-01T10:00:00Z',
  updatedAt: '2026-10-01T10:00:00Z',
  viewerCanEdit: true,
  viewerCanDelete: true,
  viewerCanReport: false,
};
function data(): EventReviewsResponse {
  return {
    reviews: [],
    summary: { count: 0, average: 0 },
    nextCursor: null,
    eligibility: { canReviewEvent: true, canReviewBusiness: true, reason: 'eligible' },
    ownReviews: { event: null, business: null },
    business: { publicId: '00000000-0000-4000-8000-000000000002', slug: 'venue', name: 'Venue' },
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchEventReviews).mockResolvedValue(data());
  vi.mocked(createReview).mockResolvedValue(review);
  vi.mocked(updateReview).mockResolvedValue(review);
  vi.mocked(deleteReview).mockResolvedValue(undefined);
  vi.mocked(fetchBusinessReviews).mockResolvedValue({
    reviews: [],
    summary: { count: 0, average: 0 },
    nextCursor: null,
    eligibleEvents: [],
  });
});
describe('review forms and business preview', () => {
  it('keeps both forms unavailable for unverified attendance', async () => {
    vi.mocked(fetchEventReviews).mockResolvedValue({
      ...data(),
      eligibility: {
        canReviewEvent: false,
        canReviewBusiness: false,
        reason: 'attendance_not_verified',
      },
    });
    render(<EventReviewsPanel locale="en" slug="local-event" />);
    expect(
      await screen.findByText('A verified QR/check-in record is required to review.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  });
  it('publishes the selected event rating without forcing or sending a business review', async () => {
    render(<EventReviewsPanel locale="en" slug="local-event" />);
    const form = (await screen.findByRole('heading', { name: 'Review the event' })).closest(
      'form',
    )!;
    await userEvent.click(within(form).getByRole('radio', { name: '5 stars' }));
    await userEvent.type(
      within(form).getByRole('textbox', { name: 'Your review' }),
      'A lovely event',
    );
    await userEvent.click(within(form).getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(createReview).toHaveBeenCalledExactlyOnceWith('local-event', {
        target: 'event',
        rating: 5,
        body: 'A lovely event',
      }),
    );
    expect(
      screen.getByRole('heading', { name: 'Review the business · Venue' }),
    ).toBeInTheDocument();
  });
  it('lets an author update and delete only through the confirmation dialog', async () => {
    vi.mocked(fetchEventReviews).mockResolvedValue({
      ...data(),
      reviews: [review],
      summary: { count: 1, average: 4 },
      ownReviews: { event: review, business: null },
    });
    render(<EventReviewsPanel locale="en" slug="local-event" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const editor = screen.getByRole('dialog');
    await userEvent.clear(within(editor).getByRole('textbox', { name: 'Your review' }));
    await userEvent.type(
      within(editor).getByRole('textbox', { name: 'Your review' }),
      'Edited after publishing',
    );
    await userEvent.click(within(editor).getByRole('button', { name: 'Update' }));
    await waitFor(() =>
      expect(updateReview).toHaveBeenCalledWith(review.publicId, {
        rating: 4,
        body: 'Edited after publishing',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(deleteReview).not.toHaveBeenCalled();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );
    await waitFor(() => expect(deleteReview).toHaveBeenCalledExactlyOnceWith(review.publicId));
  });
  it('loads exactly the latest three business reviews on the home tab and opens all reviews on request', async () => {
    const all = vi.fn();
    render(<BusinessReviewsPanel locale="en" slug="venue" preview onShowAll={all} />);
    await screen.findByText('No reviews yet.');
    expect(fetchBusinessReviews).toHaveBeenCalledWith('venue', 3);
    await userEvent.click(screen.getByRole('button', { name: 'All reviews' }));
    expect(all).toHaveBeenCalledOnce();
  });
  it('links a business review to the verified event instead of offering an unrestricted form', async () => {
    vi.mocked(fetchBusinessReviews).mockResolvedValue({
      reviews: [],
      summary: { count: 0, average: 0 },
      nextCursor: null,
      eligibleEvents: [{ slug: 'local-event', title: 'Local Event', reviewPublicId: null }],
    });
    render(<BusinessReviewsPanel locale="en" slug="venue" />);
    expect(await screen.findByRole('link', { name: 'Local Event' })).toHaveAttribute(
      'href',
      '/en/events/local-event#reviews',
    );
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  });
});
