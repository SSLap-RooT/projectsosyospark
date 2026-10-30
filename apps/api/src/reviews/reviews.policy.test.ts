import { describe, expect, it } from 'vitest';
import { reviewEligibility, type ReviewContext } from './reviews.policy.js';
const now = new Date('2026-10-30T12:00:00Z');
const context: ReviewContext = {
  eventId: 'event',
  slug: 'event',
  title: 'Event',
  status: 'completed',
  endsAt: new Date('2026-10-30T11:00:00Z'),
  provinceId: 'province',
  districtId: 'district',
  scope: 'district',
  participationId: 'participation',
  participationStatus: 'checked_in',
  attendanceLevel: 'verified',
  verificationSource: 'event_qr',
  businessProfileId: 'business',
  assignmentId: 'host',
  businessPublicId: 'public',
  businessSlug: 'business',
  businessName: 'Business',
};
describe('review eligibility uses actual time and verified attendance', () => {
  it.each(['event_qr', 'event_code', 'organizer', 'ticket_scan'])(
    'accepts verified %s after end',
    (verificationSource) => {
      expect(reviewEligibility({ ...context, verificationSource }, now)).toMatchObject({
        canReviewEvent: true,
        canReviewBusiness: true,
      });
    },
  );
  it('does not trust completed status before real end time', () => {
    expect(reviewEligibility({ ...context, endsAt: new Date(now.getTime() + 1) }, now).reason).toBe(
      'event_not_ended',
    );
    expect(reviewEligibility({ ...context, endsAt: now }, now).canReviewEvent).toBe(true);
  });
  it.each(['draft', 'cancelled', 'suspended', 'pending_approval'])('denies %s events', (status) => {
    expect(reviewEligibility({ ...context, status }, now).canReviewEvent).toBe(false);
  });
  it.each([
    { attendanceLevel: 'self_present' },
    { verificationSource: 'none' },
    { participationId: null },
    { participationStatus: 'waitlisted' },
    { participationStatus: 'cancelled_by_admin' },
  ])('denies unverified or inactive participation %j', (overrides) => {
    expect(reviewEligibility({ ...context, ...overrides }, now)).toMatchObject({
      canReviewEvent: false,
      canReviewBusiness: false,
      reason: 'attendance_not_verified',
    });
  });
  it('accepts the database driver timestamp representation', () => {
    expect(
      reviewEligibility({ ...context, endsAt: '2026-10-30 11:00:00+00' }, now).canReviewEvent,
    ).toBe(true);
  });
  it('allows an event-only review when there is no official business host', () => {
    expect(reviewEligibility({ ...context, businessProfileId: null }, now)).toMatchObject({
      canReviewEvent: true,
      canReviewBusiness: false,
    });
  });
});
