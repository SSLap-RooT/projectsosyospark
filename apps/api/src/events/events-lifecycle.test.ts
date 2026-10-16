import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';
import { ATTENDANCE_WINDOW } from './event-policy.js';
import type { EventRow } from './events.repository.js';
import { EventsService } from './events.service.js';

vi.mock('../posts/image-derivatives.js', () => ({ createOptimizedPlatformImage: vi.fn() }));

const startsAt = new Date('2026-09-16T10:00:00.000Z');
const endsAt = new Date('2026-09-16T12:00:00.000Z');
const scope: ViewerScope = {
  userId: 'owner',
  provinceId: 'province',
  districtId: 'district',
  provinceSlug: 'antalya',
  districtSlug: 'muratpasa',
  locationChangedAt: startsAt,
  nextLocationChangeAt: startsAt,
  platformRole: 'standard_user',
  adminProvinceId: null,
  adminDistrictId: null,
};

function setup(overrides: Partial<EventRow> = {}) {
  // Only fields consumed by these service paths are needed; no database is created.
  const event = {
    id: 'event',
    publicId: 'event-public',
    slug: 'test-event',
    creatorUserId: scope.userId,
    organizerType: 'user',
    organizerUserId: scope.userId,
    organizerGroupId: null,
    scope: 'district',
    provinceId: scope.provinceId,
    districtId: scope.districtId,
    status: 'published',
    eventType: 'scheduled',
    startsAt,
    endsAt,
    registrationDeadline: startsAt,
    capacity: 10,
    confirmedCount: 1,
    officialHostAssignmentPublicId: null,
    coverKey: 'previous-cover',
    ...overrides,
  } as EventRow;
  const events = {
    findBySlugForViewer: vi.fn().mockResolvedValue(event),
    updateEvent: vi.fn(),
    updateCoverKey: vi.fn().mockResolvedValue(false),
    openCheckInSession: vi.fn().mockImplementation(async (input) => ({
      ...input,
      publicId: 'scan-session',
    })),
    openSharedCode: vi.fn().mockImplementation(async (input) => ({
      ...input,
      publicId: 'code-session',
    })),
    confirmAttendance: vi
      .fn()
      .mockResolvedValue({ ok: true, userId: 'participant', level: 'verified' }),
  };
  const storage = {
    createEventCoverImageKey: vi.fn().mockReturnValue('new-cover'),
    putObject: vi.fn().mockResolvedValue(undefined),
    deleteObject: vi.fn().mockResolvedValue(undefined),
  };
  const badges = { evaluateAfterCheckIn: vi.fn().mockResolvedValue(undefined) };
  const passport = { syncSafely: vi.fn().mockResolvedValue(undefined) };
  type Dependencies = ConstructorParameters<typeof EventsService>;
  const service = new EventsService(
    events as unknown as Dependencies[0],
    {} as Dependencies[1],
    {} as Dependencies[2],
    badges as unknown as Dependencies[3],
    storage as unknown as Dependencies[4],
    {} as Dependencies[5],
    passport as unknown as Dependencies[6],
  );
  return { service, events, storage, badges, passport };
}

const readOnlyError = { response: { code: 'EVENT_ENDED_READ_ONLY' }, status: 409 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(endsAt);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('event lifecycle service enforcement', () => {
  it.each([-1, 0, 1])(
    'enforces ticket-session closing boundary at offset %i ms',
    async (offset) => {
      vi.setSystemTime(endsAt.getTime() + offset);
      const { service, events } = setup();
      const request = service.openCheckInSession(scope, 'test-event');
      if (offset < 0) {
        await expect(request).resolves.toMatchObject({ closesAt: endsAt.toISOString() });
        expect(events.openCheckInSession).toHaveBeenCalledWith(
          expect.objectContaining({
            openedAt: new Date(endsAt.getTime() - 1),
            closesAt: endsAt,
          }),
        );
      } else {
        await expect(request).rejects.toMatchObject({
          response: { code: 'EVENT_CHECK_IN_WINDOW_CLOSED' },
          status: 409,
        });
        expect(events.openCheckInSession).not.toHaveBeenCalled();
      }
    },
  );

  it.each([-1, 0])('enforces the ticket opening boundary at offset %i ms', async (offset) => {
    vi.setSystemTime(startsAt.getTime() - ATTENDANCE_WINDOW.ticketScanOpenBeforeMs + offset);
    const { service, events } = setup();
    const request = service.openCheckInSession(scope, 'test-event');
    if (offset < 0) {
      await expect(request).rejects.toMatchObject({
        response: { code: 'EVENT_CHECK_IN_WINDOW_CLOSED' },
      });
      expect(events.openCheckInSession).not.toHaveBeenCalled();
    } else {
      await expect(request).resolves.toMatchObject({ closesAt: endsAt.toISOString() });
    }
  });

  it.each([-1, 0, 1])(
    'never creates a zero-duration shared code at offset %i ms',
    async (offset) => {
      const close = new Date(endsAt.getTime() + ATTENDANCE_WINDOW.selfPresentCloseAfterMs);
      vi.setSystemTime(close.getTime() + offset);
      const { service, events } = setup({ status: 'completed' });
      const request = service.startAttendanceCode(scope, 'test-event');
      if (offset < 0) {
        await expect(request).resolves.toMatchObject({ closesAt: close.toISOString() });
        expect(events.openSharedCode).toHaveBeenCalledWith(
          expect.objectContaining({ closesAt: close }),
        );
      } else {
        await expect(request).rejects.toMatchObject({
          response: { code: 'EVENT_ATTENDANCE_WINDOW_CLOSED' },
          status: 409,
        });
        expect(events.openSharedCode).not.toHaveBeenCalled();
      }
    },
  );

  it.each(['published', 'completed'] as const)(
    'rejects all information/cover writes for ended %s events',
    async (status) => {
      const { service, events, storage } = setup({ status });
      await expect(service.update(scope, 'test-event', { title: 'Changed' })).rejects.toMatchObject(
        readOnlyError,
      );
      await expect(
        service.uploadCover(scope, 'test-event', Buffer.from('image'), 'image/png'),
      ).rejects.toMatchObject(readOnlyError);
      await expect(service.clearCover(scope, 'test-event')).rejects.toMatchObject(readOnlyError);
      expect(events.updateEvent).not.toHaveBeenCalled();
      expect(events.updateCoverKey).not.toHaveBeenCalled();
      expect(storage.putObject).not.toHaveBeenCalled();
      expect(storage.deleteObject).not.toHaveBeenCalled();
    },
  );

  it('does not let an administrator bypass the end lock', async () => {
    const { service, events } = setup();
    await expect(
      service.update({ ...scope, userId: 'admin', platformRole: 'super_admin' }, 'test-event', {
        title: 'Changed',
      }),
    ).rejects.toMatchObject(readOnlyError);
    expect(events.updateEvent).not.toHaveBeenCalled();
  });

  it('maps a repository end-of-event race to a read-only conflict', async () => {
    vi.setSystemTime(endsAt.getTime() - 1);
    const { service, events } = setup();
    events.updateEvent.mockResolvedValue('event_ended');
    await expect(service.update(scope, 'test-event', { title: 'Changed' })).rejects.toMatchObject(
      readOnlyError,
    );
    expect(events.updateEvent).toHaveBeenCalledOnce();
  });

  it('removes only the new object when the event ends during cover upload', async () => {
    vi.setSystemTime(endsAt.getTime() - 1);
    const { service, events, storage } = setup({ viewerHasOrganizerGroup: true });
    vi.mocked(createOptimizedPlatformImage).mockResolvedValue({
      source: {
        buffer: Buffer.from('safe'),
        mimeType: 'image/png',
        width: 320,
        height: 180,
      },
      webp: Buffer.from('optimized'),
      width: 320,
      height: 180,
    });
    storage.putObject.mockImplementation(async () => {
      vi.setSystemTime(endsAt);
    });
    await expect(
      service.uploadCover(scope, 'test-event', Buffer.from('image'), 'image/png'),
    ).rejects.toMatchObject(readOnlyError);
    expect(events.updateCoverKey).toHaveBeenCalledWith('test-event', 'new-cover', endsAt);
    expect(storage.deleteObject).toHaveBeenCalledExactlyOnceWith('new-cover');
  });

  it('does not delete the previous cover when the guarded clear loses a race', async () => {
    vi.setSystemTime(endsAt.getTime() - 1);
    const { service, storage } = setup();
    await expect(service.clearCover(scope, 'test-event')).rejects.toMatchObject(readOnlyError);
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it('preserves organizer confirmation until the existing inclusive attendance deadline', async () => {
    const close = endsAt.getTime() + ATTENDANCE_WINDOW.selfPresentCloseAfterMs;
    vi.setSystemTime(close);
    const { service, events, passport } = setup({ status: 'completed' });
    await service.confirmAttendance(scope, 'test-event', 'participant-public');
    expect(events.confirmAttendance).toHaveBeenCalledOnce();
    expect(passport.syncSafely).toHaveBeenCalledWith('participant');
    vi.setSystemTime(close + 1);
    await expect(
      service.confirmAttendance(scope, 'test-event', 'participant-public'),
    ).rejects.toMatchObject({ response: { code: 'EVENT_ATTENDANCE_WINDOW_CLOSED' } });
    expect(events.confirmAttendance).toHaveBeenCalledOnce();
  });
});
