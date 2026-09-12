import { describe, expect, it } from 'vitest';
import {
  evaluateEventPostCreation,
  isPostingWindowOpen,
  postingClosesAt,
  remainingEventFeedPosts,
  remainingEventPosts,
} from './event-posting-policy.js';

describe('event posting policy', () => {
  const endsAt = new Date('2026-08-15T17:00:00.000Z');

  it('closes posting exactly 3 days after the event ends', () => {
    expect(postingClosesAt(endsAt).toISOString()).toBe('2026-08-18T17:00:00.000Z');
    expect(isPostingWindowOpen(endsAt, new Date('2026-08-17T17:00:00.000Z'))).toBe(true);
    expect(isPostingWindowOpen(endsAt, new Date('2026-08-18T17:00:00.000Z'))).toBe(true);
    expect(isPostingWindowOpen(endsAt, new Date('2026-08-18T17:00:00.001Z'))).toBe(false);
  });

  it('keeps unused rights event-scoped and non-transferable', () => {
    expect(remainingEventPosts(0)).toBe(3);
    expect(remainingEventPosts(3)).toBe(0);
    expect(remainingEventFeedPosts(2)).toBe(0);
  });

  it('rejects registered-only attendance and expired windows', () => {
    expect(
      evaluateEventPostCreation({
        eventFound: true,
        attendanceEligible: false,
        endsAt,
        now: new Date('2026-08-16T17:00:00.000Z'),
        consumedPosts: 0,
        consumedFeedPosts: 0,
        showInFeed: false,
      }).ok,
    ).toBe(false);

    expect(
      evaluateEventPostCreation({
        eventFound: true,
        attendanceEligible: true,
        endsAt,
        now: new Date('2026-08-19T17:00:00.000Z'),
        consumedPosts: 0,
        consumedFeedPosts: 0,
        showInFeed: false,
      }),
    ).toEqual({ ok: false, code: 'POSTING_EVENT_WINDOW_EXPIRED' });
  });

  it('allows a third profile-only post after the feed quota is used', () => {
    expect(
      evaluateEventPostCreation({
        eventFound: true,
        attendanceEligible: true,
        endsAt,
        now: new Date('2026-08-16T17:00:00.000Z'),
        consumedPosts: 2,
        consumedFeedPosts: 2,
        showInFeed: true,
      }),
    ).toEqual({ ok: false, code: 'POSTING_EVENT_FEED_QUOTA_EXHAUSTED' });

    expect(
      evaluateEventPostCreation({
        eventFound: true,
        attendanceEligible: true,
        endsAt,
        now: new Date('2026-08-16T17:00:00.000Z'),
        consumedPosts: 2,
        consumedFeedPosts: 2,
        showInFeed: false,
      }).ok,
    ).toBe(true);
  });
});
