import { createEventRequestSchema } from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventsRepository, type EventRow } from './events.repository.js';
import { EventsService } from './events.service.js';

const now = new Date('2026-10-07T09:00:00.000Z');
const scope: ViewerScope = {
  userId: 'member',
  platformRole: 'standard_user',
  provinceId: 'province',
  districtId: 'district',
  provinceSlug: 'antalya',
  districtSlug: 'muratpasa',
  adminProvinceId: null,
  adminDistrictId: null,
  locationChangedAt: now,
  nextLocationChangeAt: now,
};
function scheduledInput() {
  const parsed = createEventRequestSchema.parse({
    title: 'Evening walk',
    description: 'A short walk followed by a conversation.',
    categorySlug: 'community',
    organizerType: 'user',
    scope: 'district',
    capacity: 4,
    eventType: 'scheduled',
    startsAt: '2026-10-08T15:00:00.000Z',
    endsAt: '2026-10-08T16:00:00.000Z',
    registrationDeadline: '2026-10-08T14:00:00.000Z',
    hostingMode: 'no_venue',
  });
  if (parsed.eventType !== 'scheduled') throw new Error('Expected scheduled test fixture');
  return parsed;
}
const input = scheduledInput();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function creationSetup(hasGroup = false) {
  const captured = new Error('reached persistence');
  const events = {
    organizerGroups: vi.fn().mockResolvedValue(hasGroup ? [{ slug: 'managed-group' }] : []),
    createEvent: vi.fn().mockRejectedValue(captured),
  };
  const moderation = { assertMutationAllowed: vi.fn().mockResolvedValue(undefined) };
  type Dependencies = ConstructorParameters<typeof EventsService>;
  const service = new EventsService(
    events as unknown as Dependencies[0],
    moderation as unknown as Dependencies[1],
    {} as Dependencies[2],
    {} as Dependencies[3],
    {} as Dependencies[4],
    {} as Dependencies[5],
    {} as Dependencies[6],
  );
  return { service, events, captured };
}

describe('member event creation enforcement', () => {
  it('rejects capacity five before storing an ordinary member event', async () => {
    const { service, events } = creationSetup();
    await expect(service.create(scope, { ...input, capacity: 5 })).rejects.toMatchObject({
      response: { code: 'EVENT_CAPACITY_MAX_FOUR' },
    });
    expect(events.createEvent).not.toHaveBeenCalled();
  });

  it('allows a group manager to create a larger personal event', async () => {
    const { service, events, captured } = creationSetup(true);
    await expect(service.create(scope, { ...input, capacity: 30 })).rejects.toBe(captured);
    expect(events.createEvent).toHaveBeenCalledWith(expect.objectContaining({ capacity: 30 }));
  });

  it('sets registration to the start even if a member supplies a separate deadline', async () => {
    const { service, events, captured } = creationSetup();
    await expect(service.create(scope, input)).rejects.toBe(captured);
    expect(events.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        registrationDeadline: new Date(input.startsAt!),
        capacity: 4,
      }),
    );
  });

  it('rejects a member start beyond the third local day', async () => {
    const { service, events } = creationSetup();
    await expect(
      service.create(scope, {
        ...input,
        startsAt: '2026-10-09T21:00:00.000Z',
        endsAt: '2026-10-09T22:00:00.000Z',
      }),
    ).rejects.toMatchObject({ response: { code: 'EVENT_MEMBER_START_OUT_OF_RANGE' } });
    expect(events.createEvent).not.toHaveBeenCalled();
  });

  it('starts an instant meetup on the server at creation', async () => {
    const { service, events, captured } = creationSetup();
    await expect(
      service.create(scope, { ...input, eventType: 'instant', durationMinutes: 60 }),
    ).rejects.toBe(captured);
    expect(events.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        startsAt: now,
        endsAt: new Date(now.getTime() + 3_600_000),
        registrationDeadline: new Date(now.getTime() + 3_600_000),
      }),
    );
  });

  it.each(['standard_user', 'super_admin'] as const)(
    'limits instant meetups to four for %s',
    async (platformRole) => {
      const { service, events } = creationSetup(true);
      await expect(
        service.create(
          { ...scope, platformRole },
          { ...input, eventType: 'instant', durationMinutes: 60, capacity: 5 },
        ),
      ).rejects.toMatchObject({ response: { code: 'EVENT_CAPACITY_MAX_FOUR' } });
      expect(events.createEvent).not.toHaveBeenCalled();
    },
  );
});

type Query = { text: string; values: unknown[] };
function query(parts: TemplateStringsArray, values: unknown[]): Query {
  return {
    text: parts
      .reduce(
        (text, part, i) =>
          text +
          part +
          (i < values.length
            ? values[i] && typeof values[i] === 'object' && 'text' in values[i]
              ? String(values[i].text)
              : '?'
            : ''),
        '',
      )
      .replace(/\s+/g, ' ')
      .trim(),
    values,
  };
}
function editingSetup(overrides: Partial<EventRow> = {}, commitment = false) {
  const row = {
    id: 'event',
    publicId: 'event-public',
    slug: 'event',
    title: 'Event',
    creatorUserId: scope.userId,
    organizerUserId: scope.userId,
    organizerType: 'user',
    organizerGroupId: null,
    scope: 'district',
    provinceId: scope.provinceId,
    districtId: scope.districtId,
    status: 'published',
    eventType: 'scheduled',
    startsAt: new Date(input.startsAt!),
    endsAt: new Date(input.endsAt!),
    registrationDeadline: new Date(input.startsAt!),
    capacity: 4,
    confirmedCount: 2,
    hostingMode: 'no_venue',
    viewerHasOrganizerGroup: false,
    hasHostingCommitment: false,
    ...overrides,
  } as EventRow;
  const calls: Query[] = [];
  const tx = vi.fn(async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const statement = query(parts, values);
    calls.push(statement);
    if (statement.text.includes('from events e')) return [row];
    if (statement.text.startsWith('select exists')) return [{ exists: commitment }];
    if (statement.text.startsWith('update events')) return [{ public_id: row.publicId }];
    return [];
  });
  const sql = Object.assign(
    (parts: TemplateStringsArray, ...values: unknown[]) => query(parts, values),
    {
      begin: async (callback: (transaction: TransactionSql) => Promise<unknown>) =>
        callback(tx as unknown as TransactionSql),
    },
  );
  const repository = new EventsRepository(
    { sql } as unknown as DatabaseClient,
    {} as ConstructorParameters<typeof EventsRepository>[1],
  );
  return { repository, calls };
}

describe('organizer edits under the event lock', () => {
  it('allows schedule and capacity edits before any business commitment', async () => {
    const { repository, calls } = editingSetup();
    await repository.updateEvent(
      'event',
      {
        startsAt: new Date('2026-10-08T16:00:00.000Z'),
        endsAt: new Date('2026-10-08T17:00:00.000Z'),
        capacity: 3,
      },
      scope,
      now,
    );
    expect(calls.findIndex((call) => call.text.includes('for update of e'))).toBeLessThan(
      calls.findIndex((call) => call.text.startsWith('select exists')),
    );
    expect(calls.find((call) => call.text.startsWith('update events'))?.values).toContain(
      '2026-10-08T16:00:00.000Z',
    );
  });

  it.each([{ capacity: 3 }, { startsAt: new Date('2026-10-08T15:30:00.000Z') }])(
    'rejects an edit after a commitment appears, even when the earlier row snapshot says none',
    async (patch) => {
      const { repository, calls } = editingSetup({}, true);
      await expect(repository.updateEvent('event', patch, scope, now)).rejects.toMatchObject({
        response: { code: 'EVENT_HOSTING_EDIT_LOCKED' },
      });
      expect(calls.some((call) => call.text.startsWith('update events'))).toBe(false);
    },
  );

  it.each([
    [5, 'EVENT_CAPACITY_MAX_FOUR'],
    [1, 'EVENT_CAPACITY_BELOW_PARTICIPANTS'],
  ] as const)('rejects capacity %i with %s', async (capacity, code) => {
    const { repository } = editingSetup();
    await expect(repository.updateEvent('event', { capacity }, scope, now)).rejects.toMatchObject({
      response: { code },
    });
  });

  it('keeps agenda corrections available after a hosting commitment', async () => {
    const { repository, calls } = editingSetup({ status: 'changes_requested' }, true);
    await repository.updateEvent('event', { agendaText: 'Walk, then introductions.' }, scope, now);
    expect(calls.find((call) => call.text.startsWith('update events'))?.values).toContain(
      'Walk, then introductions.',
    );
  });

  it('prevents changing the instant meetup timer', async () => {
    const { repository } = editingSetup({ eventType: 'instant' });
    await expect(
      repository.updateEvent('event', { startsAt: new Date(now) }, scope, now),
    ).rejects.toMatchObject({ response: { code: 'EVENT_INSTANT_TIME_EDIT_REJECTED' } });
  });
});
