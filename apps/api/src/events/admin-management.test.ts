import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TransactionSql } from '@sosyospark/database';
import type { ViewerScope } from '../locations/viewer-scope.js';
import type { GroupRow } from '../groups/groups.repository.js';
import { GroupsService } from '../groups/groups.service.js';
import type { EventRow } from './events.repository.js';
import { EventsService } from './events.service.js';

const end = new Date('2026-10-01T12:00:00Z');
const scope: ViewerScope = {
  userId: 'admin',
  platformRole: 'district_admin',
  provinceId: 'home-province',
  districtId: 'home-district',
  provinceSlug: 'antalya',
  districtSlug: 'muratpasa',
  adminProvinceId: 'province',
  adminDistrictId: 'district',
  locationChangedAt: end,
  nextLocationChangeAt: end,
};

function setup() {
  // Deliberately separate residence from assigned administrative geography.
  const event = {
    id: 'event-id',
    publicId: 'event-public',
    slug: 'event-slug',
    creatorUserId: 'owner',
    organizerType: 'group',
    organizerGroupId: 'group-id',
    organizerUserId: null,
    scope: 'district',
    provinceId: 'province',
    districtId: 'district',
    status: 'published',
    startsAt: end,
    endsAt: end,
    registrationDeadline: end,
    createdAt: end,
    capacity: 10,
    confirmedCount: 0,
    waitlistCount: 0,
  } as EventRow;
  const group = {
    id: 'group-id',
    publicId: 'group-public',
    slug: 'group-slug',
    creatorUserId: 'owner',
    scope: 'district',
    provinceId: 'province',
    districtId: 'district',
    status: 'active',
    createdAt: end,
    memberCount: 1,
    postCount: 0,
  } as GroupRow;
  const events = {
    findBySlugForViewer: vi.fn().mockResolvedValue(event),
    listForAdmin: vi.fn().mockResolvedValue([event]),
    findByPublicIdForAdmin: vi.fn().mockResolvedValue(event),
    updateEvent: vi.fn().mockResolvedValue(event.publicId),
    transitionEvent: vi.fn().mockResolvedValue(true),
  };
  const groups = {
    findBySlugForViewer: vi.fn().mockResolvedValue(group),
    updateGroup: vi.fn().mockResolvedValue(group.publicId),
    recordModerationAction: vi.fn().mockResolvedValue(undefined),
    members: vi.fn(),
    setMemberRole: vi.fn(),
    removeMember: vi.fn(),
    listForAdmin: vi.fn().mockResolvedValue([group]),
    findByPublicIdForAdmin: vi.fn().mockResolvedValue(group),
    adminUpdate: vi.fn().mockResolvedValue(undefined),
    transitionGroup: vi.fn().mockResolvedValue(true),
  };
  const hosting = { cancelAssignmentsForEvent: vi.fn().mockResolvedValue(undefined) };
  const posts = { hideGroupPost: vi.fn().mockResolvedValue(true) };
  const passport = { syncSafely: vi.fn().mockResolvedValue(undefined) };
  type E = ConstructorParameters<typeof EventsService>;
  type G = ConstructorParameters<typeof GroupsService>;
  const eventService = new EventsService(
    events as unknown as E[0],
    {} as E[1],
    {} as E[2],
    {} as E[3],
    {} as E[4],
    hosting as unknown as E[5],
    passport as unknown as E[6],
  );
  const groupService = new GroupsService(
    groups as unknown as G[0],
    posts as unknown as G[1],
    {} as G[2],
    {} as G[3],
    {} as G[4],
    {} as G[5],
    {} as G[6],
    passport as unknown as G[7],
  );
  return { event, group, events, groups, posts, hosting, passport, eventService, groupService };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(end.getTime() - 1000);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('group roles at the service boundary', () => {
  const memberScope: ViewerScope = {
    ...scope,
    platformRole: 'standard_user',
    adminProvinceId: null,
    adminDistrictId: null,
  };

  it.each(['owner', 'admin', 'moderator', 'member', null] as const)(
    'allows only owner/admin content edits for group role %s',
    async (role) => {
      const { group, event, groups, events, groupService, eventService } = setup();
      group.viewerRole = role;
      group.viewerStatus = 'active';
      event.viewerGroupRole = role;
      event.viewerIsGroupRepresentative = false;
      const allowed = role === 'owner' || role === 'admin';
      const operations = [
        () => groupService.update(memberScope, group.slug, { name: 'Updated group' }),
        () => eventService.update(memberScope, event.slug, { title: 'Updated event' }),
      ];
      for (const operation of operations) {
        if (allowed) await expect(operation()).resolves.toHaveProperty('publicId');
        else await expect(operation()).rejects.toMatchObject({ status: 404 });
      }
      if (allowed) {
        expect(groups.updateGroup).toHaveBeenCalledExactlyOnceWith(
          group.slug,
          { name: 'Updated group' },
          memberScope,
          expect.any(Date),
        );
        expect(events.updateEvent).toHaveBeenCalledExactlyOnceWith(
          event.slug,
          { title: 'Updated event' },
          memberScope,
          expect.any(Date),
        );
        expect(groups.recordModerationAction).toHaveBeenCalledWith(
          expect.objectContaining({ action: 'update_group', actorUserId: memberScope.userId }),
        );
      } else {
        expect(groups.updateGroup).not.toHaveBeenCalled();
        expect(events.updateEvent).not.toHaveBeenCalled();
        expect(groups.recordModerationAction).not.toHaveBeenCalled();
      }
    },
  );

  it.each(['owner', 'admin', 'moderator', 'member', null] as const)(
    'preserves post moderation only for active managers with role %s',
    async (role) => {
      const { group, groups, posts, groupService } = setup();
      group.viewerRole = role;
      group.viewerStatus = 'active';
      const request = groupService.hidePost(memberScope, group.slug, 'post-public', {
        reason: 'Spam',
      });
      if (role === 'owner' || role === 'admin' || role === 'moderator') {
        await expect(request).resolves.toBeUndefined();
        expect(posts.hideGroupPost).toHaveBeenCalledExactlyOnceWith(group.id, 'post-public');
        expect(groups.recordModerationAction).toHaveBeenCalledExactlyOnceWith({
          groupId: group.id,
          actorUserId: memberScope.userId,
          action: 'hide_post',
          targetType: 'post',
          targetRef: 'post-public',
          reason: 'Spam',
        });
      } else {
        await expect(request).rejects.toMatchObject({ status: 404 });
        expect(posts.hideGroupPost).not.toHaveBeenCalled();
        expect(groups.recordModerationAction).not.toHaveBeenCalled();
      }
    },
  );

  it.each(['owner', 'admin', 'moderator'] as const)(
    'does not honor banned membership role %s',
    async (role) => {
      const { group, groups, posts, groupService } = setup();
      group.viewerRole = role;
      group.viewerStatus = 'banned';
      await expect(
        groupService.update(memberScope, group.slug, { name: 'Updated group' }),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        groupService.hidePost(memberScope, group.slug, 'post-public'),
      ).rejects.toMatchObject({ status: 404 });
      expect(groups.updateGroup).not.toHaveBeenCalled();
      expect(posts.hideGroupPost).not.toHaveBeenCalled();
      expect(groups.recordModerationAction).not.toHaveBeenCalled();
    },
  );

  it('does not allow moderators to change roles or remove members', async () => {
    const { group, groups, groupService } = setup();
    group.viewerRole = 'moderator';
    group.viewerStatus = 'active';
    await expect(
      groupService.changeRole(memberScope, group.slug, 'peer', { role: 'admin' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(groupService.removeMember(memberScope, group.slug, 'peer')).rejects.toMatchObject({
      status: 404,
    });
    expect(groups.members).not.toHaveBeenCalled();
    expect(groups.setMemberRole).not.toHaveBeenCalled();
    expect(groups.removeMember).not.toHaveBeenCalled();
    expect(groups.recordModerationAction).not.toHaveBeenCalled();
  });

  it.each(['owner', 'admin', 'moderator'] as const)(
    'does not grant platform administration to group role %s',
    async (role) => {
      const { group, event, groups, events, hosting, groupService, eventService } = setup();
      group.viewerRole = role;
      group.viewerStatus = 'active';
      event.viewerGroupRole = role;
      const operations = [
        () => groupService.adminList(memberScope, { limit: 20 }),
        () => groupService.adminGet(memberScope, group.publicId),
        () => groupService.adminUpdate(memberScope, group.publicId, { name: 'Updated group' }),
        () => groupService.adminRemove(memberScope, group.publicId, 'Duplicate'),
        () => groupService.adminDecision(memberScope, group.publicId, 'approve', {}),
        () => eventService.adminList(memberScope, { limit: 20 }),
        () => eventService.adminGet(memberScope, event.publicId),
        () => eventService.adminUpdate(memberScope, event.publicId, { title: 'Updated event' }),
        () =>
          eventService.adminDecision(memberScope, event.publicId, 'cancel', { reason: 'Weather' }),
        () => eventService.adminDecision(memberScope, event.publicId, 'approve', {}),
      ];
      for (const operation of operations) {
        await expect(operation()).rejects.toMatchObject({
          status: 403,
          response: { code: 'ADMIN_FORBIDDEN' },
        });
      }
      for (const repository of [groups, events]) {
        expect(repository.listForAdmin).not.toHaveBeenCalled();
        expect(repository.findByPublicIdForAdmin).not.toHaveBeenCalled();
      }
      expect(groups.adminUpdate).not.toHaveBeenCalled();
      expect(groups.transitionGroup).not.toHaveBeenCalled();
      expect(events.updateEvent).not.toHaveBeenCalled();
      expect(events.transitionEvent).not.toHaveBeenCalled();
      expect(hosting.cancelAssignmentsForEvent).not.toHaveBeenCalled();
    },
  );
});

describe('platform resource management scope', () => {
  it.each([
    ['super_admin', null, null, true],
    ['province_admin', 'province', null, true],
    ['province_admin', 'other', null, false],
    ['district_admin', 'province', 'district', true],
    ['district_admin', 'province', 'other', false],
    ['district_admin', 'other', 'district', false],
    ['standard_user', null, null, false],
  ] as const)(
    '%s with assigned scope %s/%s: allowed=%s',
    async (platformRole, adminProvinceId, adminDistrictId, allowed) => {
      const { eventService, groupService, events, groups } = setup();
      const actor = { ...scope, platformRole, adminProvinceId, adminDistrictId };
      const operations = [
        () => eventService.adminGet(actor, 'event-public'),
        () => eventService.adminUpdate(actor, 'event-public', { title: 'Changed title' }),
        () => eventService.adminDecision(actor, 'event-public', 'cancel', { reason: 'Weather' }),
        () => groupService.adminGet(actor, 'group-public'),
        () => groupService.adminUpdate(actor, 'group-public', { name: 'Changed name' }),
        () => groupService.adminRemove(actor, 'group-public', 'Duplicate'),
      ];
      for (const operation of operations) {
        if (allowed) await expect(operation()).resolves.toHaveProperty('publicId');
        else await expect(operation()).rejects.toMatchObject({ status: 403 });
      }
      if (!allowed) {
        expect(events.updateEvent).not.toHaveBeenCalled();
        expect(events.transitionEvent).not.toHaveBeenCalled();
        expect(groups.adminUpdate).not.toHaveBeenCalled();
        expect(groups.transitionGroup).not.toHaveBeenCalled();
      }
    },
  );

  it('does not give district admins authority over province-wide resources', async () => {
    const { event, group, eventService, groupService } = setup();
    Object.assign(event, { scope: 'province', districtId: null });
    Object.assign(group, { scope: 'province', districtId: null });
    await expect(eventService.adminGet(scope, event.publicId)).rejects.toMatchObject({
      status: 403,
    });
    await expect(groupService.adminGet(scope, group.publicId)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('passes ViewerScope and pagination to repositories and keeps the extra row private', async () => {
    const { eventService, groupService, events, groups, event, group } = setup();
    events.listForAdmin.mockResolvedValue([event, { ...event, publicId: 'next-event' }]);
    groups.listForAdmin.mockResolvedValue([group, { ...group, publicId: 'next-group' }]);
    const query = { limit: 1 };
    await expect(eventService.adminList(scope, query)).resolves.toMatchObject({
      events: [{ publicId: event.publicId }],
      nextCursor: event.publicId,
    });
    await expect(groupService.adminList(scope, query)).resolves.toMatchObject({
      groups: [{ publicId: group.publicId }],
      nextCursor: group.publicId,
    });
    expect(events.listForAdmin).toHaveBeenCalledWith(scope, query);
    expect(groups.listForAdmin).toHaveBeenCalledWith(scope, query);
    const member = { ...scope, platformRole: 'standard_user' as const };
    await expect(eventService.adminList(member, query)).rejects.toMatchObject({ status: 403 });
    await expect(groupService.adminList(member, query)).rejects.toMatchObject({ status: 403 });
    expect(events.listForAdmin).toHaveBeenCalledOnce();
    expect(groups.listForAdmin).toHaveBeenCalledOnce();
  });

  it.each(['approve', 'reject', 'request-changes'] as const)(
    'preserves group approval action %s and forwards audit scope',
    async (action) => {
      const { group, groupService, groups, passport } = setup();
      group.status = 'pending_approval';
      await groupService.adminDecision(scope, group.publicId, action, { reason: 'Reviewed' });
      expect(groups.transitionGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          adminScope: scope,
          actorUserId: scope.userId,
          reason: 'Reviewed',
          toStatus:
            action === 'approve'
              ? 'active'
              : action === 'reject'
                ? 'rejected'
                : 'changes_requested',
        }),
      );
      expect(passport.syncSafely).toHaveBeenCalledTimes(action === 'approve' ? 1 : 0);
    },
  );
});

describe('admin event cancellation', () => {
  it.each([undefined, '', ' \n\t '])(
    'rejects absent/blank reason %j before any transition',
    async (reason) => {
      const { eventService, events, hosting } = setup();
      await expect(
        eventService.adminDecision(
          scope,
          'event-public',
          'cancel',
          reason === undefined ? {} : { reason },
        ),
      ).rejects.toMatchObject({
        status: 400,
        response: { code: 'EVENT_CANCELLATION_REASON_REQUIRED' },
      });
      expect(events.transitionEvent).not.toHaveBeenCalled();
      expect(hosting.cancelAssignmentsForEvent).not.toHaveBeenCalled();
    },
  );

  it('trims the reason and uses the repository transaction for hosting cancellation', async () => {
    const { eventService, events, hosting } = setup();
    const transaction = vi.fn() as unknown as TransactionSql;
    events.transitionEvent.mockImplementation(async (input) => {
      await input.sideEffects(transaction);
      return true;
    });
    await eventService.adminDecision(scope, 'event-public', 'cancel', { reason: '  Weather  ' });
    expect(events.transitionEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'Weather',
        adminScope: scope,
        fromStatus: 'published',
        toStatus: 'cancelled',
      }),
    );
    expect(hosting.cancelAssignmentsForEvent).toHaveBeenCalledExactlyOnceWith(
      scope,
      'event-public',
      'Weather',
      transaction,
    );
  });

  it('does not invoke hosting for individual events', async () => {
    const { event, eventService, events, hosting } = setup();
    event.organizerType = 'user';
    await eventService.adminDecision(scope, event.publicId, 'cancel', { reason: 'Weather' });
    expect(events.transitionEvent.mock.calls[0]?.[0]).not.toHaveProperty('sideEffects');
    expect(hosting.cancelAssignmentsForEvent).not.toHaveBeenCalled();
  });

  it.each([-1, 0, 1])('enforces the exact end boundary at offset %i ms', async (offset) => {
    vi.setSystemTime(end.getTime() + offset);
    const { eventService, events } = setup();
    const request = eventService.adminDecision(scope, 'event-public', 'cancel', {
      reason: 'Weather',
    });
    if (offset < 0) await expect(request).resolves.toHaveProperty('publicId');
    else {
      await expect(request).rejects.toMatchObject({
        status: 409,
        response: { code: 'EVENT_ENDED_READ_ONLY' },
      });
      expect(events.transitionEvent).not.toHaveBeenCalled();
    }
  });

  it.each(['draft', 'pending_approval', 'cancelled', 'suspended'] as const)(
    'cannot cancel %s events',
    async (status) => {
      const { event, eventService, events } = setup();
      event.status = status;
      await expect(
        eventService.adminDecision(scope, event.publicId, 'cancel', { reason: 'Weather' }),
      ).rejects.toMatchObject({ status: 409, response: { code: 'EVENT_INVALID_TRANSITION' } });
      expect(events.transitionEvent).not.toHaveBeenCalled();
    },
  );

  it('propagates a refund failure without refetching or reporting success', async () => {
    const { eventService, events, hosting } = setup();
    const failure = new Error('Refund failed');
    hosting.cancelAssignmentsForEvent.mockRejectedValue(failure);
    events.transitionEvent.mockImplementation(async (input) => {
      await input.sideEffects(vi.fn());
      return true;
    });
    await expect(
      eventService.adminDecision(scope, 'event-public', 'cancel', { reason: 'Weather' }),
    ).rejects.toBe(failure);
    expect(events.findByPublicIdForAdmin).toHaveBeenCalledOnce();
  });
});

describe('expired pending event decisions', () => {
  it.each([-1, 0, 1])('allows authorized rejection at end offset %s ms', async (offset) => {
    const { event, eventService, events } = setup();
    event.status = 'pending_approval';
    vi.setSystemTime(end.getTime() + offset);
    await eventService.adminDecision(scope, event.publicId, 'reject', {
      reason: 'Expired application',
    });
    expect(events.transitionEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStatus: 'pending_approval',
        toStatus: 'rejected',
        adminScope: scope,
      }),
    );
  });

  it.each(['approve', 'request-changes'] as const)('blocks expired %s', async (action) => {
    const { event, eventService, events } = setup();
    event.status = 'pending_approval';
    vi.setSystemTime(end);
    await expect(
      eventService.adminDecision(scope, event.publicId, action, { reason: 'Reviewed' }),
    ).rejects.toMatchObject({ status: 409, response: { code: 'EVENT_ENDED_READ_ONLY' } });
    expect(events.transitionEvent).not.toHaveBeenCalled();
  });

  it('preserves geographic authority for rejection', async () => {
    const { event, eventService, events } = setup();
    event.status = 'pending_approval';
    vi.setSystemTime(end);
    await expect(
      eventService.adminDecision(
        { ...scope, adminDistrictId: 'elsewhere' },
        event.publicId,
        'reject',
        { reason: 'Expired' },
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(events.transitionEvent).not.toHaveBeenCalled();
  });
});
