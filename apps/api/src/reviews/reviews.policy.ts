export interface ReviewContext {
  eventId: string;
  slug: string;
  title: string;
  status: string;
  endsAt: Date | string;
  provinceId: string;
  districtId: string | null;
  scope: 'province' | 'district';
  participationId: string | null;
  participationStatus: string | null;
  attendanceLevel: string | null;
  verificationSource: string | null;
  businessProfileId: string | null;
  assignmentId: string | null;
  businessPublicId: string | null;
  businessSlug: string | null;
  businessName: string | null;
}
export function reviewEligibility(context: ReviewContext, now: Date) {
  const denied = (reason: 'event_unavailable' | 'event_not_ended' | 'attendance_not_verified') => ({
    canReviewEvent: false,
    canReviewBusiness: false,
    reason,
  });
  if (!['published', 'completed'].includes(context.status)) return denied('event_unavailable');
  const endsAt = new Date(context.endsAt).getTime();
  if (!Number.isFinite(endsAt)) return denied('event_unavailable');
  if (endsAt > now.getTime()) return denied('event_not_ended');
  if (
    !context.participationId ||
    !['confirmed', 'checked_in'].includes(context.participationStatus ?? '') ||
    context.attendanceLevel !== 'verified' ||
    !['event_qr', 'event_code', 'organizer', 'ticket_scan', 'gps'].includes(
      context.verificationSource ?? '',
    )
  )
    return denied('attendance_not_verified');
  return {
    canReviewEvent: true,
    canReviewBusiness: Boolean(context.businessProfileId),
    reason: 'eligible' as const,
  };
}
