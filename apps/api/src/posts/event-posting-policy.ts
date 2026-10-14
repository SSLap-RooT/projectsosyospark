import {
  EVENT_FEED_QUOTA,
  EVENT_POST_QUOTA,
  EVENT_POSTING_WINDOW_DAYS,
  INTEREST_POST_DAILY_LIMIT,
} from '@sosyospark/contracts';

export const EVENT_POST_QUOTA_LIMIT = EVENT_POST_QUOTA;
export const EVENT_FEED_QUOTA_LIMIT = EVENT_FEED_QUOTA;
export const EVENT_POSTING_WINDOW_MS = EVENT_POSTING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export { INTEREST_POST_DAILY_LIMIT };

export type EventPostingDenialCode =
  | 'POSTING_EVENT_NOT_FOUND'
  | 'POSTING_EVENT_ATTENDANCE_REQUIRED'
  | 'POSTING_EVENT_WINDOW_EXPIRED'
  | 'POSTING_EVENT_QUOTA_EXHAUSTED'
  | 'POSTING_EVENT_FEED_QUOTA_EXHAUSTED';

export function postingClosesAt(endsAt: Date): Date {
  return new Date(endsAt.getTime() + EVENT_POSTING_WINDOW_MS);
}

export function isPostingWindowOpen(endsAt: Date, now: Date): boolean {
  return now.getTime() <= postingClosesAt(endsAt).getTime();
}

export function remainingEventPosts(consumed: number): number {
  return Math.max(0, EVENT_POST_QUOTA_LIMIT - consumed);
}

export function remainingEventFeedPosts(consumed: number): number {
  return Math.max(0, EVENT_FEED_QUOTA_LIMIT - consumed);
}

export function evaluateEventPostCreation(params: {
  eventFound: boolean;
  attendanceEligible: boolean;
  endsAt: Date | null;
  now: Date;
  consumedPosts: number;
  consumedFeedPosts: number;
  showInFeed: boolean;
}): { ok: true } | { ok: false; code: EventPostingDenialCode } {
  if (!params.eventFound || !params.endsAt) {
    return { ok: false, code: 'POSTING_EVENT_NOT_FOUND' };
  }
  if (!params.attendanceEligible) {
    return { ok: false, code: 'POSTING_EVENT_ATTENDANCE_REQUIRED' };
  }
  if (!isPostingWindowOpen(params.endsAt, params.now)) {
    return { ok: false, code: 'POSTING_EVENT_WINDOW_EXPIRED' };
  }
  if (remainingEventPosts(params.consumedPosts) <= 0) {
    return { ok: false, code: 'POSTING_EVENT_QUOTA_EXHAUSTED' };
  }
  if (params.showInFeed && remainingEventFeedPosts(params.consumedFeedPosts) <= 0) {
    return { ok: false, code: 'POSTING_EVENT_FEED_QUOTA_EXHAUSTED' };
  }
  return { ok: true };
}
