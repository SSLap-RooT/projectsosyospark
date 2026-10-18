import type { NotificationsService } from '../notifications/notifications.service.js';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventHostingService } from '../event-hosting/event-hosting.service.js';
import { GroupsRepository } from '../groups/groups.repository.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventsRepository } from './events.repository.js';

const publicId = '00000000-0000-4000-8000-000000000001';
const assignmentId = '00000000-0000-4000-8000-000000000002';
const now = new Date('2026-10-01T10:00:00Z');
const scope: ViewerScope = {
  userId: 'admin',
  platformRole: 'district_admin',
  provinceId: 'residence-province',
  districtId: 'residence-district',
  provinceSlug: 'antalya',
  districtSlug: 'muratpasa',
  adminProvinceId: 'province',
  adminDistrictId: 'district',
  locationChangedAt: now,
  nextLocationChangeAt: now,
};

type Statement = { text: string; values: unknown[] };
function statement(parts: TemplateStringsArray, values: unknown[]): Statement {
  return {
    text: parts
      .reduce((text, part, index) => {
        const value = values[index];
        const fragment =
          value && typeof value === 'object' && 'text' in value ? String(value.text) : '?';
        return text + part + (index < values.length ? fragment : '');
      }, '')
      .replace(/\s+/g, ' ')
      .trim(),
    values,
  };
}

function setup() {
  const event = {
    id: 'event-id',
    publicId,
    slug: 'event',
    organizerType: 'group',
    scope: 'district',
    provinceId: 'province',
    districtId: 'district',
    status: 'published',
    endsAt: new Date(now.getTime() + 60_000),
    groupRole: null,
  };
  const group = {
    id: 'group-id',
    publicId,
    scope: 'district',
    provinceId: 'province',
    districtId: 'district',
    status: 'active',
  };
  const assignment = {
    id: 'assignment-id',
    publicId: assignmentId,
    financialBidAmountKurus: '10000',
    paymentState: 'paid',
    paymentTransactionType: 'auction_business_wallet_payment',
    paymentLedgerPublicId: 'payment-ledger',
  };
  const calls: Statement[] = [];
  const control = { failAt: '', failAuditAction: '', noEventUpdate: false, provisional: false };
  const failure = new Error('Transaction dependency failed');
  const tx = vi.fn(async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const query = statement(parts, values);
    calls.push(query);
    if (control.failAt && query.text.includes(control.failAt)) throw failure;
    if (
      control.failAuditAction &&
      query.text.startsWith('insert into admin_audit_events') &&
      query.values.includes(control.failAuditAction)
    )
      throw failure;
    if (query.text.includes('from events e')) return [event];
    if (query.text.includes('from groups g')) return [group];
    if (query.text.startsWith('select status from groups')) return [{ status: group.status }];
    if (query.text.startsWith('select public_id from event_host_assignments'))
      return [{ public_id: assignmentId }];
    if (query.text.includes('where eha.public_id')) return [assignment];
    if (query.text.includes('from event_host_provisional_winners'))
      return control.provisional
        ? [
            {
              id: 'provisional',
              public_id: assignmentId,
              hosting_round_id: 'round',
              source_bid_id: 'bid',
              obligation_id: 'obligation',
            },
          ]
        : [];
    if (query.text.startsWith('update event_auctions')) return [{ status: 'cancelled' }];
    if (query.text.startsWith('update events'))
      return control.noEventUpdate ? [] : [{ id: event.id, public_id: publicId }];
    return [];
  });
  // Root SQL only constructs fragments; all executed queries must use tx.
  const sql = Object.assign(
    vi.fn((parts: TemplateStringsArray, ...values: unknown[]) => statement(parts, values)),
    {
      begin: vi.fn(async (callback: (transaction: TransactionSql) => Promise<unknown>) =>
        callback(tx as unknown as TransactionSql),
      ),
    },
  );
  const database = { sql } as unknown as DatabaseClient;
  const ledger = { reverseInTransaction: vi.fn().mockResolvedValue({ id: 'reversal-id' }) };
  const notifications = {
    createDecisionInTransaction: vi.fn().mockResolvedValue([]),
    announceCommitted: vi.fn(),
  } as unknown as NotificationsService;
  const hosting = new EventHostingService(
    database,
    ledger as unknown as ConstructorParameters<typeof EventHostingService>[1],
    notifications,
  );
  const events = new EventsRepository(database, notifications);
  const groups = new GroupsRepository(database, notifications);
  const cancel = () =>
    events.transitionEvent({
      eventId: event.id,
      actorUserId: scope.userId,
      fromStatus: 'published',
      toStatus: 'cancelled',
      reason: 'Weather',
      now,
      directPublish: false,
      adminScope: scope,
      sideEffects: (transaction) =>
        hosting.cancelAssignmentsForEvent(scope, publicId, 'Weather', transaction),
    });
  return {
    event,
    group,
    assignment,
    calls,
    control,
    failure,
    tx,
    sql,
    ledger,
    notifications,
    hosting,
    events,
    groups,
    cancel,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('admin cancellation transaction propagation (SQL mocked, not a rollback integration test)', () => {
  it('shares one transaction across wallet reversal, hosting, tickets, notifications, history and audit', async () => {
    const { cancel, calls, ledger, tx, sql } = setup();
    await expect(cancel()).resolves.toBe(true);
    expect(sql.begin).toHaveBeenCalledOnce();
    expect(ledger.reverseInTransaction).toHaveBeenCalledExactlyOnceWith(tx, 'payment-ledger', {
      actorUserId: scope.userId,
      idempotencyKey: `event-host-refund:${assignmentId}`,
      reasonCode: 'event_host_assignment_cancelled',
    });
    const writes = calls.filter(({ text }) => /^(update|insert)/.test(text));
    expect(writes.map(({ text }) => text.split(' ').slice(0, 3).join(' '))).toEqual([
      'update event_host_assignments set',
      'insert into admin_audit_events',
      'update events set',
      'update event_tickets set',
      'insert into notifications',
      'insert into event_status_history',
      'insert into admin_audit_events',
    ]);
    expect(writes[0]?.values).toContain('reversal-id');
    expect(writes.at(-1)?.values).toContain('event.cancel');
    expect(writes.at(-1)?.values).toContain(
      JSON.stringify({
        reason: 'Weather',
        fromStatus: 'published',
        toStatus: 'cancelled',
        provinceId: 'province',
        districtId: 'district',
      }),
    );
    expect(calls.find(({ text }) => text.startsWith('update event_tickets'))?.text).toContain(
      'used_at is null and revoked_at is null',
    );
    const notification = calls.find(({ text }) => text.startsWith('insert into notifications'));
    expect(notification?.values).toEqual([scope.userId, 'event-id']);
    expect(notification?.text).toContain('on conflict (recipient_user_id, dedupe_key) do nothing');
  });

  it('propagates a ledger failure before any status, ticket, history or audit writes', async () => {
    const { cancel, ledger, failure, calls } = setup();
    ledger.reverseInTransaction.mockRejectedValue(failure);
    await expect(cancel()).rejects.toBe(failure);
    expect(calls.filter(({ text }) => /^(update|insert)/.test(text))).toEqual([]);
  });

  it.each([
    'update event_tickets',
    'insert into notifications',
    'insert into event_status_history',
  ])('does not swallow failure at %s', async (failAt) => {
    const { cancel, control, failure, sql } = setup();
    control.failAt = failAt;
    await expect(cancel()).rejects.toBe(failure);
    await expect(sql.begin.mock.results[0]?.value).rejects.toBe(failure);
  });

  it.each(['hosting.assignment.cancelled_with_event', 'event.cancel'])(
    'propagates failure at the specific %s audit',
    async (action) => {
      const { cancel, control, failure, sql, tx, ledger, calls } = setup();
      control.failAuditAction = action;
      await expect(cancel()).rejects.toBe(failure);
      expect(sql.begin).toHaveBeenCalledOnce();
      await expect(sql.begin.mock.results[0]?.value).rejects.toBe(failure);
      expect(ledger.reverseInTransaction).toHaveBeenCalledExactlyOnceWith(tx, 'payment-ledger', {
        actorUserId: scope.userId,
        idempotencyKey: `event-host-refund:${assignmentId}`,
        reasonCode: 'event_host_assignment_cancelled',
      });
      expect(calls.at(-1)?.text).toMatch(/^insert into admin_audit_events/);
      expect(calls.at(-1)?.values).toContain(action);
      const audits = calls.filter(({ text }) => text.startsWith('insert into admin_audit_events'));
      expect(audits).toHaveLength(action === 'event.cancel' ? 2 : 1);
      expect(audits[0]?.values).toContain('hosting.assignment.cancelled_with_event');
      for (const statement of [
        'update events',
        'update event_tickets',
        'insert into event_status_history',
      ]) {
        expect(calls.some(({ text }) => text.startsWith(statement))).toBe(
          action === 'event.cancel',
        );
      }
    },
  );

  it('rejects if the database end-time guard fails after a refund', async () => {
    const { cancel, control, ledger, calls } = setup();
    control.noEventUpdate = true;
    await expect(cancel()).rejects.toMatchObject({
      status: 409,
      response: { code: 'EVENT_ENDED_READ_ONLY' },
    });
    expect(ledger.reverseInTransaction).toHaveBeenCalledOnce();
    expect(calls.find(({ text }) => text.startsWith('update events'))?.text).toContain(
      'ends_at > clock_timestamp()',
    );
    expect(
      calls.some(
        ({ text }) =>
          text.includes('update event_tickets') ||
          text.includes('insert into event_status_history'),
      ),
    ).toBe(false);
  });

  it.each(['scope', 'ended', 'status'])(
    'rechecks %s on the locked row before a refund',
    async (change) => {
      const { cancel, event, ledger } = setup();
      if (change === 'scope') event.districtId = 'other';
      if (change === 'ended') event.endsAt = now;
      if (change === 'status') event.status = 'cancelled';
      await expect(cancel()).rejects.toMatchObject({ status: change === 'scope' ? 403 : 409 });
      expect(ledger.reverseInTransaction).not.toHaveBeenCalled();
    },
  );

  it('cancels pending provisional obligations, bids and rounds in the same transaction', async () => {
    const { cancel, control, calls, sql } = setup();
    control.provisional = true;
    await cancel();
    expect(sql.begin).toHaveBeenCalledOnce();
    for (const table of [
      'event_host_provisional_winners',
      'auction_payment_obligations',
      'auction_bids',
      'event_auctions',
    ]) {
      expect(calls.some(({ text }) => text.startsWith(`update ${table}`))).toBe(true);
    }
    expect(calls.some(({ text }) => text.startsWith('insert into auction_status_history'))).toBe(
      true,
    );
    expect(
      calls.some(({ values }) =>
        values.includes('hosting.provisional_winner.cancelled_with_event'),
      ),
    ).toBe(true);
  });

  it('preserves standalone hosting cancellation transaction ownership', async () => {
    const { hosting, sql } = setup();
    await hosting.cancelAssignmentsForEvent(scope, publicId, 'Weather');
    expect(sql.begin).toHaveBeenCalledOnce();
  });
});

describe('admin event edit locks and audit', () => {
  it.each(['cancelled', 'suspended'])('rejects edits to a locked %s event', async (status) => {
    const { events, event, calls, sql } = setup();
    event.status = status;
    await expect(
      events.updateEvent(event.slug, { title: 'Updated title' }, scope, now, true),
    ).rejects.toMatchObject({ status: 409, response: { code: 'EVENT_READ_ONLY' } });
    expect(sql.begin).toHaveBeenCalledOnce();
    expect(calls[0]?.text).toContain('for update of e');
    expect(calls.filter(({ text }) => /^(update|insert)/.test(text))).toEqual([]);
  });

  it.each(['completed', 'ended'])('rejects %s events before writing', async (state) => {
    const { events, event, calls } = setup();
    if (state === 'completed') event.status = 'completed';
    else event.endsAt = now;
    await expect(
      events.updateEvent(event.slug, { title: 'Updated title' }, scope, now, true),
    ).resolves.toBe('event_ended');
    expect(calls[0]?.text).toContain('for update of e');
    expect(calls.filter(({ text }) => /^(update|insert)/.test(text))).toEqual([]);
  });

  it('rechecks assigned administrative geography on the locked row', async () => {
    const { events, event, calls } = setup();
    event.districtId = 'other';
    await expect(
      events.updateEvent(event.slug, { title: 'Updated title' }, scope, now, true),
    ).rejects.toMatchObject({ status: 403, response: { code: 'ADMIN_FORBIDDEN' } });
    expect(calls[0]?.text).toContain('for update of e');
    expect(calls.filter(({ text }) => /^(update|insert)/.test(text))).toEqual([]);
  });

  it('records the edited fields and scope after updating in the same transaction', async () => {
    const { events, event, calls, sql } = setup();
    await expect(
      events.updateEvent(event.slug, { title: 'Updated title' }, scope, now, true),
    ).resolves.toBe(publicId);
    expect(sql.begin).toHaveBeenCalledOnce();
    expect(calls[0]?.text).toContain('for update of e');
    const writes = calls.filter(({ text }) => /^(update|insert)/.test(text));
    expect(writes).toHaveLength(2);
    expect(writes[0]?.text).toMatch(/^update events/);
    expect(writes[1]?.text).toMatch(/^insert into admin_audit_events/);
    expect(writes[1]?.text).toContain("'event.update'");
    expect(writes[1]?.values).toContain(
      JSON.stringify({ fields: ['title'], provinceId: 'province', districtId: 'district' }),
    );
  });

  it('propagates edit audit failure through the transaction', async () => {
    const { events, event, calls, sql, control, failure } = setup();
    control.failAt = 'insert into admin_audit_events';
    await expect(
      events.updateEvent(event.slug, { title: 'Updated title' }, scope, now, true),
    ).rejects.toBe(failure);
    await expect(sql.begin.mock.results[0]?.value).rejects.toBe(failure);
    expect(calls.some(({ text }) => text.startsWith('update events'))).toBe(true);
    expect(calls.at(-1)?.text).toContain("'event.update'");
  });

  it('does not audit success when the database end-time guard rejects the edit', async () => {
    const { events, event, calls, control } = setup();
    control.noEventUpdate = true;
    await expect(
      events.updateEvent(event.slug, { title: 'Updated title' }, scope, now, true),
    ).resolves.toBe('event_ended');
    expect(calls.find(({ text }) => text.startsWith('update events'))?.text).toContain(
      'ends_at > clock_timestamp()',
    );
    expect(calls.some(({ text }) => text.startsWith('insert into admin_audit_events'))).toBe(false);
  });
});

describe('admin group persistence and audit', () => {
  it.each(['insert into admin_audit_events', 'update groups', 'insert into group_status_history'])(
    'propagates archival failure at %s through the transaction',
    async (failAt) => {
      const { groups, group, calls, sql, control, failure } = setup();
      control.failAt = failAt;
      await expect(
        groups.transitionGroup({
          groupId: group.id,
          actorUserId: scope.userId,
          toStatus: 'archived',
          reason: 'Duplicate',
          now,
          adminScope: scope,
        }),
      ).rejects.toBe(failure);
      expect(sql.begin).toHaveBeenCalledOnce();
      await expect(sql.begin.mock.results[0]?.value).rejects.toBe(failure);
      expect(calls[0]?.text).toContain('for update of g');
      const writes = calls.filter(({ text }) => /^(update|insert)/.test(text));
      expect(
        writes.map(({ text }) =>
          text
            .split(' ')
            .slice(0, text.startsWith('insert') ? 3 : 2)
            .join(' '),
        ),
      ).toEqual(
        [
          'insert into admin_audit_events',
          'update groups',
          'insert into group_status_history',
        ].slice(
          0,
          [
            'insert into admin_audit_events',
            'update groups',
            'insert into group_status_history',
          ].indexOf(failAt) + 1,
        ),
      );
      expect(writes[0]?.values).toContain('group.remove');
    },
  );

  it('rejects a second archival before any audit or status write', async () => {
    const { groups, group, calls } = setup();
    group.status = 'archived';
    await expect(
      groups.transitionGroup({
        groupId: group.id,
        actorUserId: scope.userId,
        toStatus: 'archived',
        reason: 'Duplicate',
        now,
        adminScope: scope,
      }),
    ).rejects.toMatchObject({ status: 409, response: { code: 'GROUP_READ_ONLY' } });
    expect(calls[0]?.text).toContain('for update of g');
    expect(calls.filter(({ text }) => /^(update|insert)/.test(text))).toEqual([]);
  });

  it.each(['active', 'rejected', 'changes_requested', 'archived'] as const)(
    'records transition to %s and its audit in one transaction',
    async (toStatus) => {
      const { groups, group, calls, sql } = setup();
      group.status = toStatus === 'archived' ? 'active' : 'pending_approval';
      await expect(
        groups.transitionGroup({
          groupId: group.id,
          actorUserId: scope.userId,
          toStatus,
          reason: 'Reviewed',
          now,
          adminScope: scope,
        }),
      ).resolves.toBe(true);
      expect(sql.begin).toHaveBeenCalledOnce();
      expect(calls.some(({ text }) => text.includes('for update of g'))).toBe(true);
      const audit = calls.find(({ text }) => text.startsWith('insert into admin_audit_events'));
      expect(audit?.values).toContain(toStatus === 'archived' ? 'group.remove' : 'group.moderate');
      expect(audit?.values).toContain(
        JSON.stringify({
          reason: 'Reviewed',
          fromStatus: group.status,
          toStatus,
          provinceId: 'province',
          districtId: 'district',
        }),
      );
      expect(calls.some(({ text }) => text.startsWith('insert into group_status_history'))).toBe(
        true,
      );
    },
  );

  it.each(['archived', 'suspended'])('locks %s groups against editing', async (status) => {
    const { groups, group, calls } = setup();
    group.status = status;
    await expect(groups.adminUpdate(scope, publicId, { name: 'New name' })).rejects.toMatchObject({
      status: 409,
      response: { code: 'GROUP_READ_ONLY' },
    });
    expect(calls.filter(({ text }) => /^(update|insert)/.test(text))).toEqual([]);
  });

  it('audits editable fields and fails the transaction if audit fails', async () => {
    const { groups, calls, control, failure } = setup();
    await groups.adminUpdate(scope, publicId, { name: 'New name' });
    expect(
      calls.find(({ text }) => text.startsWith('insert into admin_audit_events'))?.values,
    ).toContain(
      JSON.stringify({ fields: ['name'], provinceId: 'province', districtId: 'district' }),
    );
    control.failAt = 'insert into admin_audit_events';
    await expect(groups.adminUpdate(scope, publicId, { name: 'Another name' })).rejects.toBe(
      failure,
    );
  });

  it('rechecks geographic scope for edits and removal under lock', async () => {
    const { groups, group, calls } = setup();
    group.provinceId = 'other';
    await expect(groups.adminUpdate(scope, publicId, { name: 'New name' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      groups.transitionGroup({
        groupId: group.id,
        actorUserId: scope.userId,
        toStatus: 'archived',
        now,
        adminScope: scope,
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(calls.filter(({ text }) => /^(update|insert)/.test(text))).toEqual([]);
  });
});

describe('locked expired event decisions', () => {
  it.each([true, false])('requires admin scope for expired rejection: %s', async (authorized) => {
    const { event, events, calls } = setup();
    event.status = 'pending_approval';
    event.endsAt = now;
    const result = events.transitionEvent({
      eventId: event.id,
      actorUserId: scope.userId,
      fromStatus: 'pending_approval',
      toStatus: 'rejected',
      reason: 'Expired',
      now,
      directPublish: false,
      ...(authorized ? { adminScope: scope } : {}),
    });
    if (authorized) {
      await expect(result).resolves.toBe(true);
      expect(calls.some(({ text }) => text.startsWith('insert into event_status_history'))).toBe(
        true,
      );
      expect(calls.some(({ text }) => text.startsWith('insert into admin_audit_events'))).toBe(
        true,
      );
    } else {
      await expect(result).rejects.toMatchObject({
        status: 409,
        response: { code: 'EVENT_ENDED_READ_ONLY' },
      });
      expect(calls.some(({ text }) => /^(update|insert)/.test(text))).toBe(false);
    }
  });
});
