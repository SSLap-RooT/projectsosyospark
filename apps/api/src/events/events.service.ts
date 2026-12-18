import { PROFILE_IMAGE_MAX_BYTES } from '@sosyospark/contracts';
import type { GpsRequest } from '@sosyospark/contracts';
import { GpsVisits } from './event-gps.js';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { PassportAchievementService } from '../passport/passport-achievement.service.js';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import type {
  CalendarFilter,
  AdminEventsQuery,
  AdminEventUpdate,
  CreateEventCategoryRequest,
  CreateEventRequest,
  Event,
  EventAttendanceLevel,
  EventCheckInSession,
  EventDecisionRequest,
  EventParticipant,
  EventTicket,
  EventTicketQr,
  EventsCursorQuery,
  UpdateEventRequest,
  UpdateEventCategoryRequest,
} from '@sosyospark/contracts';
import {
  DEFAULT_EVENT_COVER,
  SMALL_EVENT_MAX_CAPACITY,
  isMemberEventStartAllowed,
} from '@sosyospark/contracts';
import { slugifyLocationName } from '@sosyospark/database';
import type { TransactionSql } from '@sosyospark/database';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventHostingService } from '../event-hosting/event-hosting.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { SocialRepository } from '../social/social.repository.js';
import { BadgesService } from '../badges/badges.service.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';
import {
  assertEventTransitionAllowed,
  canAdminModerateEvent,
  canRejectPendingEvent,
  canCancelOwnParticipation,
  canDirectPublishAsPlatformAdmin,
  canEditEvent,
  canJoinEvent,
  canManageEventParticipants,
  canMarkSelfPresent,
  canOpenCheckInSession,
  canSubmitEvent,
  eventJoinCta,
  hasEventEnded,
  isIndividualEventOwner,
  isSelfPresentWindowOpen,
  ATTENDANCE_WINDOW,
} from './event-policy.js';
import {
  EventsRepository,
  type EventParticipantRow,
  type EventRow,
  type EventTicketRow,
} from './events.repository.js';

export const EVENT_IMAGE_MAX_BYTES = PROFILE_IMAGE_MAX_BYTES;

function normalizeImageContentType(
  contentType: string | undefined,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!contentType) return null;
  const raw = contentType.split(';')[0]?.trim().toLowerCase();
  if (raw === 'image/jpeg' || raw === 'image/png' || raw === 'image/webp') return raw;
  return null;
}

const TOKEN_HMAC_KEY = 'sosyospark-local-event-ticket-hmac-key';
const ATTENDANCE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class EventsService {
  constructor(
    @Inject(EventsRepository) private readonly events: EventsRepository,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(SocialRepository) private readonly social: SocialRepository,
    @Inject(BadgesService) private readonly badges: BadgesService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(EventHostingService) private readonly eventHosting: EventHostingService,
    @Inject(PassportAchievementService) private readonly passport: PassportAchievementService,
  ) {}

  private visits = new GpsVisits();
  private cleanup = setInterval(() => this.visits.prune(Date.now()), 30000).unref();
  onModuleDestroy() {
    clearInterval(this.cleanup);
  }

  async gps(scope: ViewerScope, slug: string, session: string, request: GpsRequest) {
    const id = scope.userId;
    if (request.action === 'stop') {
      this.visits.stop(id, session, request.revision);
      return { state: 'stopped', seconds: 0, revision: request.revision };
    }
    const event = await this.requireEvent(scope, slug);
    const progress = this.visits.process(event, id, session, request, Date.now());
    if (progress.state === 'verified') {
      await this.events.verifyGps(event, id, () =>
        this.visits.ready(event, id, session, Date.now()),
      );
      this.visits.stop(id, session, progress.revision);
      await this.passport.syncSafely(id);
      await this.badges.evaluateAfterCheckIn(id);
    }
    return progress;
  }

  async categories() {
    return { categories: await this.events.categories() };
  }

  async venues(scope: ViewerScope, query: string) {
    return { venues: await this.events.searchVenues(scope, query) };
  }

  async organizerGroups(userId: string) {
    const groups = await this.events.organizerGroups(userId);
    return {
      groups: groups.map((group) => ({
        slug: group.slug,
        name: group.name,
        avatarUrl: group.avatarKey ? `/api/v1/groups/${group.slug}/avatar` : null,
        authorization: group.authorization,
      })),
    };
  }

  async adminCategories(scope: ViewerScope) {
    this.assertPlatformAdmin(scope);
    return { categories: await this.events.listAllCategories() };
  }

  async createCategory(scope: ViewerScope, input: CreateEventCategoryRequest) {
    this.assertPlatformAdmin(scope);
    const nameKey = input.nameKey.trim();
    if (await this.events.categoryNameExists(nameKey)) {
      throw eventError(
        'EVENT_CATEGORY_EXISTS',
        HttpStatus.CONFLICT,
        'Event category already exists',
      );
    }
    const position = input.position ?? (await this.events.nextCategoryPosition());
    const slug = await this.events.createCategory({
      slug: input.slug,
      nameKey,
      position,
      now: new Date(),
    });
    if (!slug) {
      throw eventError(
        'EVENT_CATEGORY_EXISTS',
        HttpStatus.CONFLICT,
        'Event category already exists',
      );
    }
    return this.adminCategories(scope);
  }

  async updateCategory(scope: ViewerScope, slug: string, input: UpdateEventCategoryRequest) {
    this.assertPlatformAdmin(scope);
    const nameKey = input.nameKey?.trim();
    if (nameKey && (await this.events.categoryNameExists(nameKey, slug))) {
      throw eventError(
        'EVENT_CATEGORY_EXISTS',
        HttpStatus.CONFLICT,
        'Event category already exists',
      );
    }
    const updated = await this.events.updateCategory(
      slug,
      { ...input, ...(nameKey ? { nameKey } : {}) },
      new Date(),
    );
    if (!updated) {
      throw eventError(
        'EVENT_CATEGORY_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Event category not found',
      );
    }
    return this.adminCategories(scope);
  }

  async create(scope: ViewerScope, input: CreateEventRequest): Promise<Event> {
    await this.moderation.assertMutationAllowed(scope.userId, 'event_creation');
    if (input.organizerType === 'platform_admin' && scope.platformRole === 'standard_user') {
      throw eventError('EVENT_FORBIDDEN', HttpStatus.NOT_FOUND, 'Event not found');
    }
    const now = new Date();
    const simpleMember =
      scope.platformRole === 'standard_user' &&
      input.organizerType === 'user' &&
      (await this.events.organizerGroups(scope.userId)).length === 0;
    if (
      (simpleMember || input.eventType === 'instant') &&
      input.capacity > SMALL_EVENT_MAX_CAPACITY
    ) {
      throw eventError(
        'EVENT_CAPACITY_MAX_FOUR',
        HttpStatus.BAD_REQUEST,
        'Capacity cannot exceed four',
      );
    }
    const startsAt = input.eventType === 'instant' ? now : new Date(input.startsAt);
    if (
      simpleMember &&
      input.eventType === 'scheduled' &&
      !isMemberEventStartAllowed(startsAt, now)
    ) {
      throw eventError(
        'EVENT_MEMBER_START_OUT_OF_RANGE',
        HttpStatus.BAD_REQUEST,
        'Choose a future time today, tomorrow or the day after',
      );
    }
    const endsAt =
      input.eventType === 'instant'
        ? new Date(startsAt.getTime() + input.durationMinutes * 60_000)
        : new Date(input.endsAt);
    const registrationDeadline =
      input.eventType === 'instant'
        ? endsAt
        : simpleMember
          ? startsAt
          : new Date(input.registrationDeadline);
    const eventForPolicy = {
      creatorUserId: scope.userId,
      organizerType: input.organizerType,
      organizerUserId: scope.userId,
      organizerGroupId: null,
      scope: input.scope,
      provinceId: scope.provinceId,
      districtId: input.scope === 'district' ? scope.districtId : null,
      status: 'draft' as const,
      eventType: input.eventType,
      startsAt,
      endsAt,
      registrationDeadline,
      confirmedCount: 0,
      capacity: input.capacity,
    };
    if (
      input.organizerType === 'platform_admin' &&
      !canDirectPublishAsPlatformAdmin(scope, eventForPolicy)
    ) {
      throw eventError('EVENT_FORBIDDEN', HttpStatus.NOT_FOUND, 'Event not found');
    }
    const result = await this.events.createEvent({
      scope,
      slug: `${slugifyLocationName(input.title)}-${randomUUID().slice(0, 8)}`,
      title: input.title.trim(),
      description: input.description.trim(),
      categorySlug: input.categorySlug,
      organizerType: input.organizerType,
      ...(input.groupSlug ? { groupSlug: input.groupSlug } : {}),
      eventScope: input.scope,
      eventType: input.eventType,
      capacity: input.capacity,
      startsAt,
      endsAt,
      registrationDeadline,
      hostingMode: input.hostingMode,
      venueName: input.venueName?.trim() || null,
      addressText: input.addressText?.trim() || null,
      attendanceMode: input.attendanceMode ?? 'self_present',
      gpsAttendance: input.gpsAttendance ?? null,
      mapsUrl: input.mapsUrl?.trim() || null,
      publicParticipantList: input.publicParticipantList,
      summary: input.summary?.trim() || null,
      agendaText: input.agendaText?.trim() || null,
      participantNotes: input.participantNotes?.trim() || null,
      contactName: input.contactName?.trim() || null,
      contactPhone: input.contactPhone?.trim() || null,
      contactEmail: input.contactEmail?.trim() || null,
      contactUrl: input.contactUrl?.trim() || null,
      now,
    });
    if ('error' in result) {
      if (result.error === 'category_not_found') {
        throw eventError(
          'EVENT_CATEGORY_NOT_FOUND',
          HttpStatus.BAD_REQUEST,
          'Event category not found',
        );
      }
      if (result.error === 'group_district_missing') {
        throw eventError(
          'EVENT_GROUP_DISTRICT_REQUIRED',
          HttpStatus.BAD_REQUEST,
          'A district event requires a group with a district',
        );
      }
      throw eventError(
        'EVENT_ORGANIZER_FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'You cannot organize events for this group',
      );
    }
    const event = await this.events.findByPublicIdForAdmin(result.publicId, scope.userId);
    if (!event) throw new Error('Created event not found');
    return toEvent(event, scope);
  }

  private assertPlatformAdmin(scope: ViewerScope) {
    if (scope.platformRole === 'standard_user') {
      throw eventError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Admin required');
    }
  }

  async list(
    scope: ViewerScope,
    limit: number,
    cursor?: string,
    category?: string,
    filters?: Pick<EventsCursorQuery, 'from' | 'to' | 'joined' | 'timing' | 'recommended'> & {
      q?: string;
      window?: string;
    },
  ) {
    const params: {
      limit: number;
      cursor?: string;
      category?: string;
      from?: string;
      to?: string;
      joined?: boolean;
    } = { limit: limit + 1 };
    if (cursor) params.cursor = cursor;
    if (category) params.category = category;
    if (filters?.from) params.from = filters.from;
    if (filters?.to) params.to = filters.to;
    if (filters?.joined) params.joined = true;
    const rows = await this.events.listVisible(scope, {
      limit: params.limit,
      ...(filters?.q ? { q: filters.q } : {}),
      ...(filters?.window ? { window: filters.window } : {}),
      ...(params.cursor ? { cursor: decodeCursor(params.cursor, 'startsAt') } : {}),
      ...(params.category ? { category: params.category } : {}),
      ...(params.from ? { from: params.from } : {}),
      ...(params.to ? { to: params.to } : {}),
      ...(params.joined ? { joined: true } : {}),
      ...(filters?.timing ? { timing: filters.timing } : {}),
      ...(filters?.recommended ? { recommended: true } : {}),
    });
    const page = rows.slice(0, limit);
    return {
      events: await this.withFriendsAttending(
        scope.userId,
        page.map((row) => toEvent(row, scope)),
      ),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1), 'startsAt') : null,
    };
  }

  async discoverCalendar(
    scope: ViewerScope,
    input: { from: string; to: string; limit: number; category?: string },
  ) {
    const rows = await this.events.listDiscoverCalendar(scope, {
      from: input.from,
      to: input.to,
      limit: input.limit,
      ...(input.category ? { category: input.category } : {}),
    });
    const events = await this.withFriendsAttending(
      scope.userId,
      rows.map((row) => toEvent(row, scope)),
    );
    return {
      from: input.from,
      to: input.to,
      items: events.map((event) => ({
        publicId: event.publicId,
        slug: event.slug,
        title: event.title,
        summary: event.summary,
        category: event.category,
        organizer: event.organizer,
        status: event.status,
        hostingMode: event.hostingMode,
        isFree: event.isFree,
        provinceName: event.provinceName,
        districtName: event.districtName,
        capacity: event.capacity,
        confirmedCount: event.confirmedCount,
        remainingCapacity: event.remainingCapacity,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        venueName: event.venueName,
        coverUrl: event.coverUrl,
        joinCta: event.joinCta,
        friendsAttendingCount: event.friendsAttendingCount,
      })),
    };
  }

  async calendarAgenda(
    scope: ViewerScope,
    input: {
      from: string;
      to: string;
      limit: number;
      category?: string;
      joined?: boolean;
      cursor?: string;
    },
  ) {
    const { cursor, ...filter } = input;
    const result = await this.events.listDiscoverCalendar(scope, {
      ...filter,
      limit: input.limit + 1,
      ...(cursor ? { cursor: decodeCursor(cursor, 'startsAt') } : {}),
    });
    const rows = result.slice(0, input.limit);
    return {
      events: await this.withFriendsAttending(
        scope.userId,
        rows.map((row) => toEvent(row, scope)),
      ),
      nextCursor: result.length > input.limit ? encodeCursor(rows.at(-1), 'startsAt') : null,
    };
  }
  async getVisibleByPublicIds(scope: ViewerScope, publicIds: readonly string[]): Promise<Event[]> {
    const rows = await this.events.findVisibleByPublicIds(scope, publicIds);
    return this.withFriendsAttending(
      scope.userId,
      rows.map((row) => toEvent(row, scope)),
    );
  }

  async mine(userId: string, limit: number, cursor?: string) {
    const rows = await this.events.listMine(
      userId,
      limit + 1,
      cursor ? decodeCursor(cursor, 'createdAt') : undefined,
    );
    const scope = viewerScopeStub(userId);
    const page = rows.slice(0, limit);
    return {
      events: await this.withFriendsAttending(
        userId,
        page.map((row) => toEvent(row, scope)),
      ),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1), 'createdAt') : null,
    };
  }

  async pending(scope: ViewerScope, limit: number, cursor?: string) {
    const rows = await this.events.listPendingForAdmin(
      scope,
      limit + 1,
      cursor ? decodeCursor(cursor, 'submittedAt') : undefined,
    );
    const page = rows.slice(0, limit);
    return {
      events: page.map((row) => toEvent(row, scope)),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1), 'submittedAt') : null,
    };
  }

  async get(scope: ViewerScope, slug: string): Promise<Event | null> {
    const row = await this.events.findBySlugForViewer(scope, slug, true);
    if (!row) return null;
    const [event] = await this.withFriendsAttending(scope.userId, [toEvent(row, scope)]);
    return event ?? null;
  }

  async calendar(
    userId: string,
    limit: number,
    query: { cursor?: string; from?: string; to?: string; filter: CalendarFilter },
  ) {
    const bounds = calendarBounds(query.filter, query.from, query.to);
    const rows = await this.events.listCalendar(userId, {
      limit: limit + 1,
      order: bounds.order,
      ...(query.cursor ? { cursor: decodeCursor(query.cursor, 'startsAt') } : {}),
      ...(bounds.from ? { from: bounds.from } : {}),
      ...(bounds.to ? { to: bounds.to } : {}),
    });
    const page = rows.slice(0, limit);
    const scope = viewerScopeStub(userId);
    return {
      events: await this.withFriendsAttending(
        userId,
        page.map((row) => toEvent(row, scope)),
      ),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1), 'startsAt') : null,
    };
  }

  async adminList(scope: ViewerScope, query: AdminEventsQuery) {
    this.assertPlatformAdmin(scope);
    const rows = await this.events.listForAdmin(scope, query);
    const page = rows.slice(0, query.limit);
    return {
      events: page.map((row) => toEvent(row, scope)),
      nextCursor: rows.length > query.limit ? page.at(-1)!.publicId : null,
    };
  }

  private async requireAdminEvent(scope: ViewerScope, publicId: string) {
    this.assertPlatformAdmin(scope);
    const event = await this.events.findByPublicIdForAdmin(publicId, scope.userId);
    if (!event) throw eventNotFound();
    if (!canAdminModerateEvent(scope, event))
      throw eventError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Outside admin scope');
    return event;
  }

  async adminGet(scope: ViewerScope, publicId: string) {
    return toEvent(await this.requireAdminEvent(scope, publicId), scope);
  }

  async adminUpdate(scope: ViewerScope, publicId: string, input: AdminEventUpdate) {
    const event = await this.requireAdminEvent(scope, publicId);
    this.assertEventEditable(event);
    if (['cancelled', 'suspended'].includes(event.status))
      throw eventError('EVENT_READ_ONLY', HttpStatus.CONFLICT, 'Event is read only');
    const values: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) values[key] = dateKeys.has(key) ? new Date(value as string) : value;
    }
    const result = await this.events.updateEvent(event.slug, values, scope, new Date(), true);
    if (result === 'event_ended') throw endedEventError();
    if (!result)
      throw eventError(
        'EVENT_CATEGORY_NOT_FOUND',
        HttpStatus.BAD_REQUEST,
        'Event category not found',
      );
    return this.adminGet(scope, publicId);
  }

  async update(scope: ViewerScope, slug: string, input: UpdateEventRequest): Promise<Event> {
    const current = await this.requireEvent(scope, slug);
    if (!canManageEventParticipants(scope, current)) throw eventNotFound();
    this.assertEventEditable(current);
    if (
      current.eventType === 'instant' &&
      (['startsAt', 'endsAt', 'registrationDeadline'] as const).some(
        (key) =>
          input[key] !== undefined &&
          new Date(input[key]).getTime() !== new Date(current[key]).getTime(),
      )
    ) {
      throw eventError(
        'EVENT_INSTANT_TIME_EDIT_REJECTED',
        HttpStatus.CONFLICT,
        'Instant event times cannot be edited',
      );
    }
    const values: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) values[key] = dateKeys.has(key) ? new Date(value as string) : value;
    }
    const publicId = await this.events.updateEvent(slug, values, scope, new Date());
    if (publicId === 'event_ended') throw endedEventError();
    if (!publicId)
      throw eventError(
        'EVENT_CATEGORY_NOT_FOUND',
        HttpStatus.BAD_REQUEST,
        'Event category not found',
      );
    const updated = await this.events.findByPublicIdForAdmin(publicId, scope.userId);
    if (!updated) throw eventNotFound();
    return toEvent(updated, scope);
  }

  async endInstant(scope: ViewerScope, slug: string): Promise<Event> {
    const event = await this.requireEvent(scope, slug);
    if (event.eventType !== 'instant' || !canManageEventParticipants(scope, event)) {
      throw eventNotFound();
    }
    const publicId = await this.events.endInstantEvent(event.id, new Date());
    if (!publicId) {
      throw eventError(
        'EVENT_INSTANT_NOT_ACTIVE',
        HttpStatus.CONFLICT,
        'Instant event is not active',
      );
    }
    const updated = await this.events.findByPublicIdForAdmin(publicId, scope.userId);
    if (!updated) throw eventNotFound();
    return toEvent(updated, scope);
  }

  async submit(scope: ViewerScope, slug: string): Promise<Event> {
    const event = await this.requireEvent(scope, slug);
    if (!canSubmitEvent(scope, event)) throw eventNotFound();
    const toStatus = canDirectPublishAsPlatformAdmin(scope, event)
      ? 'published'
      : 'pending_approval';
    await this.transition(scope, event, toStatus);
    const updated = await this.events.findByPublicIdForAdmin(event.publicId, scope.userId);
    if (!updated) throw eventNotFound();
    return toEvent(updated, scope);
  }

  async adminDecision(
    scope: ViewerScope,
    publicId: string,
    action: 'approve' | 'reject' | 'request-changes' | 'cancel' | 'complete',
    input: EventDecisionRequest,
  ): Promise<Event> {
    const event = await this.requireAdminEvent(scope, publicId);
    if (['cancel', 'reject', 'request-changes'].includes(action) && !input.reason?.trim()) {
      throw eventError(
        action === 'cancel'
          ? 'EVENT_CANCELLATION_REASON_REQUIRED'
          : 'EVENT_DECISION_REASON_REQUIRED',
        HttpStatus.BAD_REQUEST,
        'A cancellation reason is required',
      );
    }
    const toStatus =
      action === 'approve'
        ? 'published'
        : action === 'reject'
          ? 'rejected'
          : action === 'request-changes'
            ? 'changes_requested'
            : action === 'cancel'
              ? 'cancelled'
              : 'completed';
    await this.transition(scope, event, toStatus, input.reason?.trim());
    const updated = await this.events.findByPublicIdForAdmin(publicId, scope.userId);
    if (!updated) throw eventNotFound();
    return toEvent(updated, scope);
  }

  async join(scope: ViewerScope, slug: string): Promise<Event> {
    const event = await this.requireEvent(scope, slug);
    if (!canJoinEvent(event, new Date())) {
      throw eventError('EVENT_JOIN_CLOSED', HttpStatus.CONFLICT, 'Event cannot be joined');
    }
    const ticketPublicId = randomUUID();
    const token = ticketToken(ticketPublicId);
    const result = await this.events.joinEvent({
      eventSlug: slug,
      userId: scope.userId,
      ticketPublicId,
      tokenHash: hashToken(token),
      now: new Date(),
    });
    if (!result.ok)
      throw eventError('EVENT_JOIN_CLOSED', HttpStatus.CONFLICT, 'Event cannot be joined');
    const updated = await this.requireEvent(scope, slug);
    return toEvent(updated, scope);
  }

  async participation(scope: ViewerScope, slug: string) {
    await this.requireEvent(scope, slug);
    const row = await this.events.participationForUser(slug, scope.userId);
    return {
      participation: row
        ? {
            publicId: row.publicId,
            eventSlug: row.eventSlug,
            eventTitle: row.eventTitle,
            status: row.status,
            waitlistPosition: row.waitlistPosition,
            joinedAt: iso(row.joinedAt),
            checkedInAt: isoNullable(row.checkedInAt),
          }
        : null,
    };
  }

  async participants(
    scope: ViewerScope,
    slug: string,
    status: 'confirmed' | 'waitlisted',
    limit: number,
    cursor?: string,
  ) {
    const event = await this.requireEvent(scope, slug);
    if (status === 'waitlisted' && !canManageEventParticipants(scope, event)) {
      throw eventNotFound();
    }
    if (
      status === 'confirmed' &&
      !event.publicParticipantList &&
      !canManageEventParticipants(scope, event)
    ) {
      throw eventNotFound();
    }
    const rows = await this.events.listParticipants(
      slug,
      scope.userId,
      status,
      limit + 1,
      cursor ? decodeCursor(cursor, 'joinedAt') : undefined,
    );
    const manager = canManageEventParticipants(scope, event);
    const page = rows.slice(0, limit);
    return {
      participants: page.map((row) =>
        toParticipant({
          ...row,
          attendanceLevel: manager ? (row.attendanceLevel ?? 'none') : 'none',
        }),
      ),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1), 'joinedAt') : null,
    };
  }

  async cancelParticipation(
    scope: ViewerScope,
    slug: string,
    participationPublicId: string,
  ): Promise<void> {
    const event = await this.requireEvent(scope, slug);
    const manager = canManageEventParticipants(scope, event);
    const self =
      event.viewerParticipationPublicId === participationPublicId &&
      canCancelOwnParticipation({
        event,
        participationStatus: event.viewerParticipationStatus,
        now: new Date(),
      });
    if (!manager && !self) throw eventNotFound();
    const promotionTicketPublicId = randomUUID();
    const ok = await this.events.cancelParticipation({
      eventSlug: slug,
      participationPublicId,
      actorUserId: scope.userId,
      admin: canAdminModerateEvent(scope, event),
      self,
      promotionTicketPublicId,
      promotionTokenHash: hashToken(ticketToken(promotionTicketPublicId)),
      now: new Date(),
    });
    if (!ok) throw eventNotFound();
  }

  async tickets(userId: string, limit: number, cursor?: string) {
    const rows = await this.events.listTickets(
      userId,
      limit + 1,
      cursor ? decodeCursor(cursor, 'startsAt') : undefined,
    );
    const page = rows.slice(0, limit);
    return {
      tickets: page.map(toTicket),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1), 'startsAt') : null,
    };
  }

  async ticket(userId: string, publicId: string): Promise<EventTicket> {
    const row = await this.events.ticketByPublicId(publicId, userId);
    if (!row) throw eventNotFound();
    return toTicket(row);
  }

  async ticketQr(userId: string, publicId: string): Promise<EventTicketQr> {
    const row = await this.events.ticketByPublicId(publicId, userId, true);
    if (!row || row.revokedAt || row.usedAt || new Date(row.expiresAt) < new Date())
      throw eventNotFound();
    return {
      ticketPublicId: row.publicId,
      qrPayload: ticketToken(row.publicId),
      expiresAt: iso(row.expiresAt),
    };
  }

  async openCheckInSession(scope: ViewerScope, slug: string): Promise<EventCheckInSession> {
    const event = await this.requireEvent(scope, slug);
    if (!canOpenCheckInSession(scope, event)) throw eventNotFound();
    const now = new Date();
    const startsAt = new Date(event.startsAt);
    if (
      now.getTime() < startsAt.getTime() - ATTENDANCE_WINDOW.ticketScanOpenBeforeMs ||
      now >= new Date(event.endsAt)
    ) {
      throw eventError(
        'EVENT_CHECK_IN_WINDOW_CLOSED',
        HttpStatus.CONFLICT,
        'Check-in window is closed',
      );
    }
    const opened = await this.events.openCheckInSession({
      eventId: event.id,
      officialHostAssignmentPublicId: event.officialHostAssignmentPublicId,
      actorUserId: scope.userId,
      openedAt: now,
      closesAt: new Date(event.endsAt),
    });
    if (!opened) throw eventNotFound();
    return {
      publicId: opened.publicId,
      eventSlug: slug,
      officialHostAssignmentPublicId: opened.officialHostAssignmentPublicId,
      openedAt: iso(opened.openedAt),
      closesAt: iso(opened.closesAt),
      closedAt: null,
    };
  }

  async closeCheckInSession(scope: ViewerScope, slug: string, sessionPublicId: string) {
    const event = await this.requireEvent(scope, slug);
    if (!canOpenCheckInSession(scope, event)) throw eventNotFound();
    const ok = await this.events.closeCheckInSession(sessionPublicId, event.id, new Date());
    if (!ok) throw eventNotFound();
  }

  async checkIn(
    scope: ViewerScope,
    slug: string,
    token: string,
    sessionPublicId?: string,
    officialHostAssignmentPublicId?: string | null,
  ) {
    const event = await this.requireEvent(scope, slug);
    if (!canManageEventParticipants(scope, event)) throw eventNotFound();
    const params: {
      eventSlug: string;
      sessionPublicId?: string;
      tokenHash: string;
      actorUserId: string;
      now: Date;
      officialHostAssignmentPublicId?: string | null;
    } = {
      eventSlug: slug,
      tokenHash: parseQrPayload(token),
      actorUserId: scope.userId,
      now: new Date(),
    };
    if (sessionPublicId) params.sessionPublicId = sessionPublicId;
    if (officialHostAssignmentPublicId !== undefined) {
      params.officialHostAssignmentPublicId = officialHostAssignmentPublicId;
    }
    const result = await this.events.checkIn(params);
    if (!result.ok) {
      throw eventError(
        result.reason === 'used' ? 'EVENT_TICKET_USED' : 'EVENT_TICKET_INVALID',
        HttpStatus.CONFLICT,
        'Ticket cannot be checked in',
      );
    }
    if (result.participant.userId) {
      await this.passport.syncSafely(result.participant.userId);
      await this.badges.evaluateAfterCheckIn(result.participant.userId);
    }
    return { ok: true as const, participation: toParticipant(result.participant) };
  }

  async markPresent(scope: ViewerScope, slug: string) {
    const event = await this.requireEvent(scope, slug);
    if (isIndividualEventOwner(scope, event)) {
      throw eventError(
        'EVENT_ATTENDANCE_ORGANIZER_FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Event organizer cannot mark themselves present',
      );
    }
    const result = await this.events.markPresent({
      eventSlug: slug,
      userId: scope.userId,
      now: new Date(),
    });
    if (!result.ok) {
      const code =
        result.reason === 'not_registered'
          ? 'EVENT_ATTENDANCE_NOT_REGISTERED'
          : result.reason === 'window_closed'
            ? 'EVENT_ATTENDANCE_WINDOW_CLOSED'
            : result.reason === 'cancelled'
              ? 'EVENT_ATTENDANCE_CANCELLED'
              : 'EVENT_ATTENDANCE_INVALID';
      throw eventError(code, HttpStatus.FORBIDDEN, 'Attendance cannot be recorded');
    }
    await this.badges.evaluateAfterCheckIn(scope.userId);
    return {
      ok: true as const,
      attendance: {
        level: result.level as EventAttendanceLevel,
        selfPresentAt: isoNullable(result.selfPresentAt),
        verifiedAt: isoNullable(result.verifiedAt),
      },
    };
  }

  async startAttendanceCode(scope: ViewerScope, slug: string) {
    const event = await this.requireEvent(scope, slug);
    if (!canManageEventParticipants(scope, event)) {
      throw eventError('EVENT_FORBIDDEN', HttpStatus.FORBIDDEN, 'Not allowed');
    }
    const now = new Date();
    const closesAt = new Date(
      new Date(event.endsAt).getTime() + ATTENDANCE_WINDOW.selfPresentCloseAfterMs,
    );
    // Verification remains inclusive at the boundary, but a new session must
    // have a positive duration (event_check_in_sessions_close_order_chk).
    if (!isSelfPresentWindowOpen(event, now) || now >= closesAt) {
      throw eventError(
        'EVENT_ATTENDANCE_WINDOW_CLOSED',
        HttpStatus.CONFLICT,
        'Attendance window is closed',
      );
    }
    const code = randomAttendanceCode();
    const opened = await this.events.openSharedCode({
      eventId: event.id,
      officialHostAssignmentPublicId: event.officialHostAssignmentPublicId,
      actorUserId: scope.userId,
      codeHash: hashToken(code),
      openedAt: now,
      closesAt,
    });
    if (!opened) throw eventNotFound();
    return {
      publicId: opened.publicId,
      eventSlug: slug,
      code,
      qrPayload: `sosyospark-attend:${event.publicId}:${code}`,
      openedAt: iso(opened.openedAt),
      closesAt: iso(opened.closesAt),
    };
  }

  async verifyAttendanceCode(scope: ViewerScope, slug: string, rawCode: string, session: string) {
    const event = await this.requireEvent(scope, slug);
    const hybrid = event.gpsAttendance?.mode === 'gps_qr';
    const ready = () => this.visits.ready(event, scope.userId, session, Date.now());
    if (hybrid && (!rawCode.startsWith(`sosyospark-attend:${event.publicId}:`) || !ready()))
      throw eventError('EVENT_GPS_REQUIRED', 403, 'GPS and event QR required');
    const code = extractAttendanceCode(rawCode);
    const result = await this.events.verifyWithCode({
      ...(hybrid ? { proof: { event, ready } } : {}),
      eventSlug: slug,
      userId: scope.userId,
      codeHash: hashToken(code),
      now: new Date(),
      source: rawCode.includes('sosyospark-attend:') ? 'event_qr' : 'event_code',
    });
    if (!result.ok) {
      const codeName =
        result.reason === 'not_registered'
          ? 'EVENT_ATTENDANCE_NOT_REGISTERED'
          : result.reason === 'cancelled'
            ? 'EVENT_ATTENDANCE_CANCELLED'
            : 'EVENT_ATTENDANCE_CODE_INVALID';
      throw eventError(codeName, HttpStatus.FORBIDDEN, 'Attendance code is not valid');
    }
    await this.passport.syncSafely(scope.userId);
    await this.badges.evaluateAfterCheckIn(scope.userId);
    return {
      ok: true as const,
      attendance: {
        level: 'verified' as const,
        selfPresentAt: isoNullable(result.selfPresentAt),
        verifiedAt: isoNullable(result.verifiedAt),
      },
    };
  }

  async confirmAttendance(scope: ViewerScope, slug: string, participationPublicId: string) {
    const event = await this.requireEvent(scope, slug);
    if (!canManageEventParticipants(scope, event)) {
      throw eventError('EVENT_FORBIDDEN', HttpStatus.FORBIDDEN, 'Not allowed');
    }
    if (!isSelfPresentWindowOpen(event, new Date())) {
      throw eventError(
        'EVENT_ATTENDANCE_WINDOW_CLOSED',
        HttpStatus.CONFLICT,
        'Attendance window is closed',
      );
    }
    const result = await this.events.confirmAttendance({
      eventId: event.id,
      participationPublicId,
      actorUserId: scope.userId,
      now: new Date(),
    });
    if (!result.ok) {
      throw eventError(
        'EVENT_ATTENDANCE_INVALID',
        HttpStatus.FORBIDDEN,
        'Attendance cannot be confirmed',
      );
    }
    await this.passport.syncSafely(result.userId);
    await this.badges.evaluateAfterCheckIn(result.userId);
    const updated = await this.requireEvent(scope, slug);
    return toEvent(updated, scope);
  }

  async uploadCover(
    scope: ViewerScope,
    slug: string,
    body: Buffer,
    contentType: string | undefined,
  ): Promise<Event> {
    const row = await this.requireEvent(scope, slug);
    if (!canManageEventParticipants(scope, row)) {
      throw eventError('EVENT_FORBIDDEN', HttpStatus.FORBIDDEN, 'You cannot edit this event');
    }
    this.assertEventEditable(row);
    if (
      scope.platformRole === 'standard_user' &&
      row.organizerType === 'user' &&
      !row.viewerHasOrganizerGroup
    ) {
      throw eventError(
        'EVENT_DEFAULT_COVER_REQUIRED',
        HttpStatus.FORBIDDEN,
        'This event uses the default cover',
      );
    }
    const declared = normalizeImageContentType(contentType);
    if (!declared) {
      throw eventError(
        'EVENT_IMAGE_UNSUPPORTED_TYPE',
        HttpStatus.BAD_REQUEST,
        'Unsupported image type',
      );
    }
    if (body.length === 0) {
      throw eventError('EVENT_IMAGE_EMPTY', HttpStatus.BAD_REQUEST, 'Image is empty');
    }
    if (body.length > EVENT_IMAGE_MAX_BYTES) {
      throw eventError('EVENT_IMAGE_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, 'Image is too large');
    }
    let optimized: Awaited<ReturnType<typeof createOptimizedPlatformImage>>;
    try {
      optimized = await createOptimizedPlatformImage(body, { maxEdge: 1920 });
    } catch {
      throw eventError('EVENT_IMAGE_INVALID', HttpStatus.BAD_REQUEST, 'Invalid image');
    }
    if (optimized.source.mimeType !== declared) {
      throw eventError(
        'EVENT_IMAGE_CONTENT_TYPE_MISMATCH',
        HttpStatus.BAD_REQUEST,
        'Content type mismatch',
      );
    }
    const key = this.storage.createEventCoverImageKey(row.publicId, 'webp');
    const previous = row.coverKey;
    await this.storage.putObject({ key, body: optimized.webp, mimeType: 'image/webp' });
    if (!(await this.events.updateCoverKey(slug, key, new Date()))) {
      await this.storage.deleteObject(key).catch(() => undefined);
      throw endedEventError();
    }
    if (previous && previous !== key) {
      await this.storage.deleteObject(previous).catch(() => undefined);
    }
    const updated = await this.events.findBySlugForViewer(scope, slug, true);
    if (!updated) throw eventNotFound();
    const [event] = await this.withFriendsAttending(scope.userId, [toEvent(updated, scope)]);
    if (!event) throw eventNotFound();
    return event;
  }

  async clearCover(scope: ViewerScope, slug: string): Promise<Event> {
    const row = await this.requireEvent(scope, slug);
    if (!canManageEventParticipants(scope, row)) {
      throw eventError('EVENT_FORBIDDEN', HttpStatus.FORBIDDEN, 'You cannot edit this event');
    }
    this.assertEventEditable(row);
    const previous = row.coverKey;
    if (!(await this.events.updateCoverKey(slug, null, new Date()))) throw endedEventError();
    if (previous) {
      await this.storage.deleteObject(previous).catch(() => undefined);
    }
    const updated = await this.events.findBySlugForViewer(scope, slug, true);
    if (!updated) throw eventNotFound();
    const [event] = await this.withFriendsAttending(scope.userId, [toEvent(updated, scope)]);
    if (!event) throw eventNotFound();
    return event;
  }

  async coverContent(scope: ViewerScope, slug: string) {
    const row = await this.requireEvent(scope, slug);
    if (!row.coverKey) {
      throw eventError('EVENT_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND, 'Image not found');
    }
    return this.storage.getObject(row.coverKey);
  }

  private async withFriendsAttending(userId: string, events: Event[]): Promise<Event[]> {
    const counts = await this.social.friendsAttendingCounts(
      userId,
      events.map((event) => event.publicId),
    );
    const byId = new Map(counts.map((row) => [row.publicId, Number(row.count)]));
    return events.map((event) => ({
      ...event,
      friendsAttendingCount: byId.get(event.publicId) ?? 0,
    }));
  }

  private async requireEvent(scope: ViewerScope, slug: string): Promise<EventRow> {
    const event = await this.events.findBySlugForViewer(scope, slug, true);
    if (!event) throw eventNotFound();
    return event;
  }

  private assertEventEditable(event: EventRow) {
    if (hasEventEnded(event)) throw endedEventError();
  }

  private async transition(
    scope: ViewerScope,
    event: EventRow,
    toStatus: EventRow['status'],
    reason?: string,
  ) {
    if (toStatus !== 'completed' && !canRejectPendingEvent(scope, event, toStatus)) {
      this.assertEventEditable(event);
    }
    if (
      !assertEventTransitionAllowed({
        from: event.status,
        to: toStatus,
        isDirectPlatformAdminPublish: canDirectPublishAsPlatformAdmin(scope, event),
      })
    ) {
      throw eventError('EVENT_INVALID_TRANSITION', HttpStatus.CONFLICT, 'Invalid event transition');
    }
    const transitioned = await this.events.transitionEvent({
      eventId: event.id,
      actorUserId: scope.userId,
      toStatus,
      ...(reason ? { reason } : {}),
      now: new Date(),
      fromStatus: event.status,
      directPublish: canDirectPublishAsPlatformAdmin(scope, event),
      ...(canAdminModerateEvent(scope, event) ? { adminScope: scope } : {}),
      ...(toStatus === 'cancelled' && event.organizerType !== 'user'
        ? {
            sideEffects: (sql: TransactionSql) =>
              this.eventHosting.cancelAssignmentsForEvent(
                scope,
                event.publicId,
                reason ?? 'event_cancelled',
                sql,
              ),
          }
        : {}),
    });
    if (!transitioned) throw eventNotFound();
    if (toStatus === 'completed' && event.organizerUserId) {
      await this.passport.syncSafely(event.organizerUserId);
    }
  }
}

const dateKeys = new Set(['startsAt', 'endsAt', 'registrationDeadline']);

function endedEventError() {
  return eventError('EVENT_ENDED_READ_ONLY', HttpStatus.CONFLICT, 'Ended events cannot be edited');
}

function toEvent(row: EventRow, scope: ViewerScope): Event {
  const editable = canEditEvent(scope, row) && !['cancelled', 'suspended'].includes(row.status);
  const simpleMember =
    scope.platformRole === 'standard_user' &&
    row.organizerType === 'user' &&
    !row.viewerHasOrganizerGroup;
  const scheduleEditable =
    editable && (canAdminModerateEvent(scope, row) || !row.hasHostingCommitment);
  const joinCta = eventJoinCta(
    {
      status: row.status,
      eventType: row.eventType,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      registrationDeadline: row.registrationDeadline,
      confirmedCount: Number(row.confirmedCount),
      capacity: Number(row.capacity),
      participationStatus: row.viewerParticipationStatus,
    },
    new Date(),
  );
  return {
    publicId: row.publicId,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: { slug: row.categorySlug, nameKey: row.categoryNameKey },
    organizer: organizer(row),
    scope: row.scope,
    eventType: row.eventType,
    status: row.status,
    hostingMode: row.hostingMode,
    isFree: true,
    provinceId: row.provinceId,
    districtId: row.districtId,
    provinceName: row.provinceName,
    districtName: row.districtName,
    provinceSlug: row.provinceSlug,
    districtSlug: row.districtSlug,
    capacity: Number(row.capacity),
    confirmedCount: Number(row.confirmedCount),
    waitlistCount: Number(row.waitlistCount),
    remainingCapacity: Math.max(Number(row.capacity) - Number(row.confirmedCount), 0),
    startsAt: iso(row.startsAt),
    endsAt: iso(row.endsAt),
    registrationDeadline: iso(row.registrationDeadline),
    venueName: row.officialHostVenueName ?? row.venueName,
    addressText: row.officialHostAssignmentPublicId ? row.officialHostAddressText : row.addressText,
    mapsUrl: row.officialHostAssignmentPublicId ? row.officialHostMapsUrl : row.mapsUrl,
    officialHost:
      row.officialHostAssignmentPublicId &&
      row.officialHostBusinessProfilePublicId &&
      row.officialHostDisplayName &&
      row.officialHostVenueName
        ? {
            assignmentPublicId: row.officialHostAssignmentPublicId,
            businessProfilePublicId: row.officialHostBusinessProfilePublicId,
            businessPublicId: row.officialHostBusinessPublicId,
            businessSlug: row.officialHostBusinessSlug,
            logoUrl: row.officialHostLogoUrl,
            displayName: row.officialHostDisplayName,
            venueName: row.officialHostVenueName,
            addressText: row.officialHostAddressText,
            mapsUrl: row.officialHostMapsUrl,
            provinceName: row.officialHostProvinceName,
            districtName: row.officialHostDistrictName,
            participantBenefit: row.officialHostParticipantBenefit,
            facilities: officialHostFacilities(row.officialHostFacilities),
          }
        : null,
    summary: row.summary,
    agendaText: row.agendaText,
    participantNotes: row.participantNotes,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    contactUrl: row.contactUrl,
    publicParticipantList: row.publicParticipantList,
    coverUrl: row.coverKey ? `/api/v1/events/${row.slug}/cover` : DEFAULT_EVENT_COVER,
    rejectionReason: row.rejectionReason,
    submittedAt: isoNullable(row.submittedAt),
    publishedAt: isoNullable(row.publishedAt),
    cancelledAt: isoNullable(row.cancelledAt),
    cancellationReason: row.cancellationReason,
    completedAt: isoNullable(row.completedAt),
    createdAt: iso(row.createdAt),
    viewerParticipation: row.viewerParticipationPublicId
      ? {
          publicId: row.viewerParticipationPublicId,
          status: row.viewerParticipationStatus ?? 'confirmed',
          waitlistPosition: row.viewerWaitlistPosition,
          joinedAt: iso(row.viewerJoinedAt),
          checkedInAt: isoNullable(row.viewerCheckedInAt),
        }
      : null,
    viewerCanEdit: editable,
    viewerCanEditSchedule: scheduleEditable && row.eventType === 'scheduled',
    viewerCanEditCapacity: scheduleEditable,
    viewerCanUploadCover: editable && !simpleMember,
    viewerUsesSimpleSchedule: simpleMember,
    viewerCapacityLimit:
      simpleMember || row.eventType === 'instant' ? SMALL_EVENT_MAX_CAPACITY : null,
    hasHostingCommitment: row.hasHostingCommitment,
    viewerCanSubmit: canSubmitEvent(scope, row),
    viewerCanJoin: joinCta === 'join' || joinCta === 'join_waitlist',
    viewerCanCancelParticipation:
      !row.viewerVerifiedAt &&
      canCancelOwnParticipation({
        event: row,
        participationStatus: row.viewerParticipationStatus,
        now: new Date(),
      }),
    viewerCanManageParticipants: canManageEventParticipants(scope, row),
    viewerCanCheckIn: canOpenCheckInSession(scope, row),
    gpsAttendance: row.gpsAttendance ?? null,
    attendanceMode: row.attendanceMode ?? 'self_present',
    attendanceWindowOpen: isSelfPresentWindowOpen(row, new Date()),
    viewerCanMarkPresent: canMarkSelfPresent({
      scope,
      event: row,
      participationStatus: row.viewerParticipationStatus,
      now: new Date(),
    }),
    presentCount: canManageEventParticipants(scope, row) ? (row.presentCount ?? null) : null,
    verifiedCount: canManageEventParticipants(scope, row) ? (row.verifiedCount ?? null) : null,
    viewerAttendance: row.viewerParticipationPublicId
      ? {
          level: (row.viewerAttendanceLevel ?? 'none') as EventAttendanceLevel,
          selfPresentAt: isoNullable(row.viewerSelfPresentAt),
          verifiedAt: isoNullable(row.viewerVerifiedAt),
        }
      : null,
    joinCta,
    friendsAttendingCount: 0,
  };
}

function officialHostFacilities(value: unknown): {
  hasInternet: boolean;
  serviceType: 'SELF_SERVICE' | 'WAITER_SERVICE' | null;
  smokingAllowed: boolean;
  hasKidsArea: boolean;
  hasAlcoholService: boolean;
  hasAirConditioning: boolean;
  hasMusic: boolean;
} {
  const source =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    hasInternet: source.hasInternet === true,
    serviceType:
      source.serviceType === 'SELF_SERVICE' || source.serviceType === 'WAITER_SERVICE'
        ? source.serviceType
        : null,
    smokingAllowed: source.smokingAllowed === true,
    hasKidsArea: source.hasKidsArea === true,
    hasAlcoholService: source.hasAlcoholService === true,
    hasAirConditioning: source.hasAirConditioning === true,
    hasMusic: source.hasMusic === true,
  };
}

function organizer(row: EventRow) {
  if (row.organizerType === 'group') {
    return {
      type: row.organizerType,
      displayName: row.organizerGroupName ?? 'Grup',
      groupSlug: row.organizerGroupSlug,
      username: null,
    };
  }
  const last = row.organizerHideLastName ? '' : ` ${row.organizerLastName ?? ''}`;
  return {
    type: row.organizerType,
    displayName: `${row.organizerFirstName ?? 'SosyoSpark'}${last}`.trim(),
    groupSlug: null,
    username: row.organizerUsername,
  };
}

function toParticipant(row: EventParticipantRow): EventParticipant {
  return {
    publicId: row.publicId,
    username: row.username,
    displayName: row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`,
    avatarKey: null,
    status: row.status,
    waitlistPosition: row.waitlistPosition,
    joinedAt: iso(row.joinedAt),
    checkedInAt: isoNullable(row.checkedInAt),
    attendanceLevel: (row.attendanceLevel ?? 'none') as EventAttendanceLevel,
  };
}

function toTicket(row: EventTicketRow): EventTicket {
  return {
    publicId: row.publicId,
    eventSlug: row.eventSlug,
    eventTitle: row.eventTitle,
    startsAt: iso(row.startsAt),
    venueName: row.venueName,
    participationPublicId: row.participationPublicId,
    issuedAt: iso(row.issuedAt),
    expiresAt: iso(row.expiresAt),
    usedAt: isoNullable(row.usedAt),
    revokedAt: isoNullable(row.revokedAt),
  };
}

function encodeCursor(
  row:
    | Pick<EventRow, 'publicId' | 'startsAt' | 'createdAt' | 'submittedAt'>
    | Pick<EventParticipantRow, 'publicId' | 'joinedAt'>
    | Pick<EventTicketRow, 'publicId' | 'startsAt'>
    | undefined,
  field: 'startsAt' | 'createdAt' | 'submittedAt' | 'joinedAt',
): string | null {
  if (!row) return null;
  const value = row[field as keyof typeof row];
  if (!value) return null;
  return Buffer.from(
    JSON.stringify({ v: 1, [field]: iso(value as Date | string), publicId: row.publicId }),
  ).toString('base64url');
}

function decodeCursor(
  cursor: string,
  field: 'startsAt' | 'createdAt' | 'submittedAt' | 'joinedAt',
): { publicId: string } & Record<typeof field, string> {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    const publicId = parsed.publicId;
    const value = parsed[field];
    if (
      parsed.v !== 1 ||
      typeof publicId !== 'string' ||
      typeof value !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publicId)
    ) {
      throw new Error('invalid cursor');
    }
    return { publicId, [field]: value } as { publicId: string } & Record<typeof field, string>;
  } catch {
    throw eventError('EVENT_CURSOR_INVALID', HttpStatus.BAD_REQUEST, 'Invalid cursor');
  }
}

function ticketToken(ticketPublicId: string) {
  const signature = createHmac('sha256', TOKEN_HMAC_KEY)
    .update(`ticket:${ticketPublicId}`)
    .digest('base64url');
  return `sosyospark-ticket:${ticketPublicId}:${signature}`;
}

function hashToken(token: string) {
  return createHmac('sha256', TOKEN_HMAC_KEY).update(token).digest('hex');
}

function parseQrPayload(tokenOrPayload: string) {
  return hashToken(tokenOrPayload);
}

function randomAttendanceCode() {
  const bytes = randomBytes(6);
  let code = '';
  for (const byte of bytes) {
    code += ATTENDANCE_CODE_ALPHABET[byte % ATTENDANCE_CODE_ALPHABET.length];
  }
  return code;
}

function extractAttendanceCode(raw: string) {
  const trimmed = raw.trim().toUpperCase();
  const parts = trimmed.split(':');
  return parts[parts.length - 1] ?? trimmed;
}

function iso(value: Date | string | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function isoNullable(value: Date | string | null | undefined): string | null {
  return value ? iso(value) : null;
}

function eventNotFound(): HttpException {
  return eventError('EVENT_NOT_FOUND', HttpStatus.NOT_FOUND, 'Event not found');
}

function eventError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}

function viewerScopeStub(userId: string): ViewerScope {
  return {
    userId,
    provinceId: '',
    districtId: '',
    provinceSlug: '',
    districtSlug: '',
    locationChangedAt: new Date(0),
    nextLocationChangeAt: new Date(0),
    platformRole: 'standard_user',
    adminProvinceId: null,
    adminDistrictId: null,
  };
}

function calendarBounds(
  filter: CalendarFilter,
  from?: string,
  to?: string,
): { from?: string; to?: string; order: 'asc' | 'desc' } {
  const order: 'asc' | 'desc' = filter === 'past' ? 'desc' : 'asc';
  if (from || to) {
    return { ...(from ? { from } : {}), ...(to ? { to } : {}), order };
  }
  const now = new Date();
  if (filter === 'today') {
    const start = istanbulDayStart(now);
    return { from: start.toISOString(), to: addHours(start, 24).toISOString(), order };
  }
  if (filter === 'week') {
    const start = istanbulWeekStart(now);
    return { from: start.toISOString(), to: addHours(start, 24 * 7).toISOString(), order };
  }
  if (filter === 'upcoming') return { from: now.toISOString(), order: 'asc' };
  if (filter === 'past') return { to: now.toISOString(), order: 'desc' };
  return { order: 'asc' };
}

function istanbulDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  const [year, month, day] = parts.split('-').map(Number);
  return { year: year!, month: month!, day: day! };
}

function istanbulDayStart(date: Date): Date {
  const { year, month, day } = istanbulDateParts(date);
  return new Date(
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00+03:00`,
  );
}

function istanbulWeekStart(date: Date): Date {
  const { year, month, day } = istanbulDateParts(date);
  // Istanbul takvim gününden haftanın gününü hesapla; `istanbulDayStart` UTC'de bir
  // gün geriye kaydığı için Date.getUTCDay() doğrudan kullanılamaz (off-by-one).
  const weekday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return addHours(istanbulDayStart(date), -24 * weekday);
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}
