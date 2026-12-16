import { describe, expect, it } from 'vitest';
import {
  canEditEvent,
  canCancelOwnParticipation,
  canJoinEvent,
  canManageEventParticipants,
  canMarkSelfPresent,
  canOpenCheckInSession,
  hasEventEnded,
  eventJoinCta,
  isSelfPresentWindowOpen,
  mergeAttendanceLevel,
  publishedCriticalFieldsChanged,
} from './event-policy.js';

const now = new Date('2026-08-13T12:00:00.000Z');

const base = {
  creatorUserId: 'u1',
  organizerType: 'user' as const,
  organizerUserId: 'u1',
  organizerGroupId: null,
  scope: 'district' as const,
  provinceId: 'p1',
  districtId: 'd1',
  status: 'published' as const,
  startsAt: '2026-09-01T10:00:00.000Z',
  endsAt: '2026-09-01T12:00:00.000Z',
  registrationDeadline: '2026-08-31T10:00:00.000Z',
  confirmedCount: 2,
  capacity: 10,
};

describe('event management authorization', () => {
  const memberScope = {
    userId: 'member-1',
    provinceId: 'p1',
    districtId: 'd1',
    provinceSlug: 'antalya',
    districtSlug: 'muratpasa',
    locationChangedAt: now,
    nextLocationChangeAt: now,
    platformRole: 'standard_user' as const,
    adminProvinceId: null,
    adminDistrictId: null,
  };

  it('allows only the owner to edit a user-organized event', () => {
    expect(canEditEvent({ ...memberScope, userId: 'u1' }, base, now)).toBe(true);
    expect(canEditEvent(memberScope, base, now)).toBe(false);
    expect(canManageEventParticipants(memberScope, base)).toBe(false);
  });

  it('allows group owner/admin but not a regular group member', () => {
    const groupEvent = { ...base, organizerType: 'group' as const, organizerUserId: null };
    expect(canEditEvent(memberScope, { ...groupEvent, viewerGroupRole: 'owner' }, now)).toBe(true);
    expect(canEditEvent(memberScope, { ...groupEvent, viewerGroupRole: 'admin' }, now)).toBe(true);
    expect(
      canManageEventParticipants(memberScope, { ...groupEvent, viewerGroupRole: 'member' }),
    ).toBe(false);
    expect(
      canManageEventParticipants(memberScope, { ...groupEvent, viewerGroupRole: 'moderator' }),
    ).toBe(false);
  });

  it('locks edits at the exact end but preserves participant authority', () => {
    const owner = { ...memberScope, userId: 'u1' };
    const end = new Date(base.endsAt);
    expect(canEditEvent(owner, base, new Date(end.getTime() - 1))).toBe(true);
    expect(canEditEvent(owner, base, end)).toBe(false);
    expect(canEditEvent(owner, base, new Date(end.getTime() + 1))).toBe(false);
    expect(hasEventEnded(base, end)).toBe(true);
    expect(canManageEventParticipants(owner, base)).toBe(true);
    expect(canOpenCheckInSession(owner, base)).toBe(true);
    expect(canEditEvent(owner, { ...base, status: 'completed' }, now)).toBe(false);
    expect(canManageEventParticipants(owner, { ...base, status: 'completed' })).toBe(true);
  });

  it('requires active group membership for representative authority', () => {
    const representative = {
      ...base,
      organizerType: 'group' as const,
      organizerUserId: null,
      viewerGroupRole: 'member' as const,
      viewerIsGroupRepresentative: true,
    };
    expect(canEditEvent(memberScope, representative, now)).toBe(true);
    expect(canEditEvent(memberScope, representative, new Date(base.endsAt))).toBe(false);
    expect(canManageEventParticipants(memberScope, representative)).toBe(true);
    expect(
      canManageEventParticipants(memberScope, {
        ...representative,
        viewerGroupRole: null,
      }),
    ).toBe(false);
    expect(
      canManageEventParticipants(memberScope, {
        ...representative,
        viewerIsGroupRepresentative: false,
      }),
    ).toBe(false);
  });

  it('keeps admin editing regional and subject to the same end lock', () => {
    const admin = {
      ...memberScope,
      platformRole: 'province_admin' as const,
      adminProvinceId: 'p1',
    };
    expect(canEditEvent(admin, base, now)).toBe(true);
    expect(canEditEvent(admin, base, new Date(base.endsAt))).toBe(false);
    expect(canManageEventParticipants(admin, base)).toBe(true);
    expect(canEditEvent({ ...admin, adminProvinceId: 'other' }, base, now)).toBe(false);
    expect(
      canEditEvent({ ...memberScope, platformRole: 'super_admin' }, base, new Date(base.endsAt)),
    ).toBe(false);
  });

  it('allows platform admins in scope and rejects unrelated admins', () => {
    expect(canManageEventParticipants({ ...memberScope, platformRole: 'super_admin' }, base)).toBe(
      true,
    );
    expect(
      canManageEventParticipants(
        {
          ...memberScope,
          platformRole: 'province_admin',
          adminProvinceId: 'p1',
        },
        base,
      ),
    ).toBe(true);
    expect(
      canManageEventParticipants(
        {
          ...memberScope,
          platformRole: 'district_admin',
          adminProvinceId: 'p1',
          adminDistrictId: 'other',
        },
        base,
      ),
    ).toBe(false);
  });
});

describe('event hosting policy', () => {
  it('treats an explicit hosting-mode change as a published critical edit', () => {
    expect(publishedCriticalFieldsChanged({ hostingMode: 'no_venue' })).toBe(true);
  });

  it('does not infer a hosting-mode change from participant capacity', () => {
    expect(publishedCriticalFieldsChanged({ confirmedCount: 30 })).toBe(false);
  });
});

describe('eventJoinCta', () => {
  it('returns join when published, open, and capacity remains', () => {
    expect(eventJoinCta(base, now)).toBe('join');
    expect(canJoinEvent(base, now)).toBe(true);
  });

  it('returns join_waitlist when capacity is full but registration is open', () => {
    expect(eventJoinCta({ ...base, confirmedCount: 10 }, now)).toBe('join_waitlist');
  });

  it('returns joined or waitlisted from participation', () => {
    expect(eventJoinCta({ ...base, participationStatus: 'confirmed' }, now)).toBe('joined');
    expect(eventJoinCta({ ...base, participationStatus: 'checked_in' }, now)).toBe('joined');
    expect(eventJoinCta({ ...base, participationStatus: 'waitlisted' }, now)).toBe('waitlisted');
  });

  it('returns registration_closed after deadline or start', () => {
    expect(eventJoinCta({ ...base, registrationDeadline: '2026-08-01T10:00:00.000Z' }, now)).toBe(
      'registration_closed',
    );
    expect(eventJoinCta({ ...base, startsAt: '2026-08-01T10:00:00.000Z' }, now)).toBe(
      'registration_closed',
    );
  });

  it('returns cancelled and completed from status', () => {
    expect(eventJoinCta({ ...base, status: 'cancelled' }, now)).toBe('cancelled');
    expect(eventJoinCta({ ...base, status: 'completed' }, now)).toBe('completed');
    expect(eventJoinCta({ ...base, status: 'draft' }, now)).toBe('unavailable');
  });
});

describe('participant cancellation', () => {
  it('allows a registered or waitlisted participant before start only', () => {
    expect(canCancelOwnParticipation({ event: base, participationStatus: 'confirmed', now })).toBe(
      true,
    );
    expect(canCancelOwnParticipation({ event: base, participationStatus: 'waitlisted', now })).toBe(
      true,
    );
    expect(canCancelOwnParticipation({ event: base, participationStatus: 'checked_in', now })).toBe(
      false,
    );
    expect(
      canCancelOwnParticipation({
        event: { ...base, startsAt: '2026-08-01T10:00:00.000Z' },
        participationStatus: 'confirmed',
        now,
      }),
    ).toBe(false);
  });
});

it('lets people leave a live instant event only before verification and end', () => {
  const event = {
    ...base,
    eventType: 'instant' as const,
    startsAt: '2026-08-13T11:59:00.000Z',
    endsAt: '2026-08-13T12:30:00.000Z',
  };
  for (const participationStatus of ['waitlisted', 'confirmed'] as const) {
    expect(canCancelOwnParticipation({ event, participationStatus, now })).toBe(true);
    expect(
      canCancelOwnParticipation({ event, participationStatus, now: new Date(event.endsAt) }),
    ).toBe(false);
  }
  expect(canCancelOwnParticipation({ event, participationStatus: 'checked_in', now })).toBe(false);
});
describe('self-present attendance window', () => {
  const live = {
    ...base,
    startsAt: '2026-08-13T12:30:00.000Z',
    endsAt: '2026-08-13T14:00:00.000Z',
  };

  it('opens 60 minutes before start and closes 60 minutes after end', () => {
    expect(isSelfPresentWindowOpen(live, new Date('2026-08-13T11:29:00.000Z'))).toBe(false);
    expect(isSelfPresentWindowOpen(live, new Date('2026-08-13T11:30:00.000Z'))).toBe(true);
    expect(isSelfPresentWindowOpen(live, new Date('2026-08-13T12:00:00.000Z'))).toBe(true);
    expect(isSelfPresentWindowOpen(live, new Date('2026-08-13T15:00:00.000Z'))).toBe(true);
    expect(isSelfPresentWindowOpen(live, new Date('2026-08-13T15:01:00.000Z'))).toBe(false);
  });

  it('rejects cancelled events and unregistered viewers', () => {
    expect(isSelfPresentWindowOpen({ ...live, status: 'cancelled' }, now)).toBe(false);
    expect(
      canMarkSelfPresent({
        scope: { userId: 'member-1' },
        event: live,
        participationStatus: 'waitlisted',
        now,
      }),
    ).toBe(false);
    expect(
      canMarkSelfPresent({
        scope: { userId: 'member-1' },
        event: live,
        participationStatus: 'confirmed',
        now,
      }),
    ).toBe(true);
  });

  it('never downgrades verified attendance', () => {
    expect(mergeAttendanceLevel('verified', 'self_present')).toBe('verified');
    expect(mergeAttendanceLevel('none', 'self_present')).toBe('self_present');
    expect(mergeAttendanceLevel('self_present', 'verified')).toBe('verified');
    expect(mergeAttendanceLevel('none', 'verified')).toBe('verified');
  });
});
