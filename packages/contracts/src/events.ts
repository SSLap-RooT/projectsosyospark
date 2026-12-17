import { z } from 'zod';
import { eventGpsSchema } from './event-gps.js';
import { partialObject } from './partial.js';

export const EVENT_TITLE_MAX_LENGTH = 160;
export const EVENT_DESCRIPTION_MAX_LENGTH = 2000;
export const EVENT_SUMMARY_MAX_LENGTH = 280;
export const EVENT_AGENDA_MAX_LENGTH = 4000;
export const EVENT_NOTES_MAX_LENGTH = 2000;
export const DEFAULT_EVENT_COVER = '/default-event-cover.svg';
export const SMALL_EVENT_MAX_CAPACITY = 4;

/** Event calendar days follow the platform's Turkey time zone. */
export function eventLocalDay(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function isMemberEventStartAllowed(startsAt: Date, now = new Date()): boolean {
  const today = new Date(`${eventLocalDay(now)}T00:00:00+03:00`);
  return startsAt > now && startsAt.getTime() < today.getTime() + 3 * 24 * 60 * 60_000;
}

export const eventScopeSchema = z.enum(['province', 'district']);
export const eventTypeSchema = z.enum(['scheduled', 'instant']);
export const instantEventDurationMinutesSchema = z.union([
  z.literal(30),
  z.literal(60),
  z.literal(120),
  z.literal(180),
  z.literal(240),
]);
export const eventOrganizerTypeSchema = z.enum(['user', 'group', 'platform_admin']);
export const eventStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'published',
  'rejected',
  'changes_requested',
  'cancelled',
  'completed',
  'suspended',
]);
export const eventHostingModeSchema = z.enum([
  'no_venue',
  'direct_venue',
  'hosting_offers',
  'sealed_hosting_bid',
]);
export const eventParticipationStatusSchema = z.enum([
  'confirmed',
  'waitlisted',
  'cancelled_by_participant',
  'cancelled_by_organizer',
  'cancelled_by_admin',
  'checked_in',
]);

export const eventAttendanceLevelSchema = z.enum(['none', 'self_present', 'verified']);
export const eventAttendanceModeSchema = z.enum([
  'self_present',
  'event_code',
  'organizer',
  'ticket',
]);
export const eventVerificationSourceSchema = z.enum([
  'none',
  'event_qr',
  'event_code',
  'organizer',
  'ticket_scan',
  'gps',
]);

export const viewerAttendanceSchema = z.object({
  level: eventAttendanceLevelSchema,
  selfPresentAt: z.string().datetime().nullable(),
  verifiedAt: z.string().datetime().nullable(),
});

export const eventJoinCtaSchema = z.enum([
  'join',
  'joined',
  'join_waitlist',
  'waitlisted',
  'capacity_full',
  'registration_closed',
  'cancelled',
  'completed',
  'unavailable',
]);

export const eventCategorySchema = z.object({
  slug: z.string(),
  nameKey: z.string(),
});

export const adminEventCategorySchema = eventCategorySchema.extend({
  active: z.boolean(),
  position: z.number().int(),
});

export const createEventCategoryRequestSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    nameKey: z.string().trim().min(2).max(120),
    position: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

export const updateEventCategoryRequestSchema = z
  .object({
    nameKey: z.string().trim().min(2).max(120).optional(),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

export const eventOrganizerGroupAuthorizationSchema = z.enum([
  'owner',
  'admin',
  'group_representative',
]);

export const eventOrganizerGroupSchema = z.object({
  slug: z.string(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  authorization: eventOrganizerGroupAuthorizationSchema,
});

export const eventOrganizerSchema = z.object({
  type: eventOrganizerTypeSchema,
  displayName: z.string(),
  groupSlug: z.string().nullable(),
  username: z.string().nullable(),
});

export const eventOfficialHostSchema = z.object({
  assignmentPublicId: z.string().uuid(),
  businessProfilePublicId: z.string().uuid(),
  businessPublicId: z.string().uuid().nullable(),
  businessSlug: z.string().nullable(),
  logoUrl: z.string().nullable(),
  displayName: z.string().min(1),
  venueName: z.string().min(1),
  addressText: z.string().nullable(),
  mapsUrl: z.string().nullable(),
  provinceName: z.string().nullable(),
  districtName: z.string().nullable(),
  participantBenefit: z.string().nullable(),
  facilities: z.object({
    hasInternet: z.boolean(),
    serviceType: z.enum(['SELF_SERVICE', 'WAITER_SERVICE']).nullable(),
    smokingAllowed: z.boolean(),
    hasKidsArea: z.boolean(),
    hasAlcoholService: z.boolean(),
    hasAirConditioning: z.boolean(),
    hasMusic: z.boolean(),
  }),
});

export const eventSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  category: eventCategorySchema,
  organizer: eventOrganizerSchema,
  scope: eventScopeSchema,
  eventType: eventTypeSchema,
  status: eventStatusSchema,
  hostingMode: eventHostingModeSchema.default('direct_venue'),
  isFree: z.literal(true),
  provinceId: z.string().uuid(),
  districtId: z.string().uuid().nullable(),
  provinceName: z.string(),
  districtName: z.string().nullable(),
  provinceSlug: z.string(),
  districtSlug: z.string().nullable(),
  capacity: z.number().int().positive(),
  confirmedCount: z.number().int().nonnegative(),
  waitlistCount: z.number().int().nonnegative(),
  remainingCapacity: z.number().int().nonnegative(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  registrationDeadline: z.string().datetime(),
  venueName: z.string().nullable(),
  addressText: z.string().nullable(),
  mapsUrl: z.string().nullable(),
  officialHost: eventOfficialHostSchema.nullable(),
  summary: z.string().nullable(),
  agendaText: z.string().nullable(),
  participantNotes: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  contactUrl: z.string().nullable(),
  publicParticipantList: z.boolean(),
  coverUrl: z.string().nullable().default(null),
  gpsAttendance: eventGpsSchema.nullable().optional(),
  attendanceMode: eventAttendanceModeSchema.default('self_present'),
  attendanceWindowOpen: z.boolean().default(false),
  viewerCanMarkPresent: z.boolean().default(false),
  presentCount: z.number().int().nonnegative().nullable().default(null),
  verifiedCount: z.number().int().nonnegative().nullable().default(null),
  rejectionReason: z.string().nullable(),
  submittedAt: z.string().datetime().nullable(),
  publishedAt: z.string().datetime().nullable(),
  cancelledAt: z.string().datetime().nullable(),
  cancellationReason: z.string().nullable(),
  completedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  viewerParticipation: z
    .object({
      publicId: z.string().uuid(),
      status: eventParticipationStatusSchema,
      waitlistPosition: z.number().int().positive().nullable(),
      joinedAt: z.string().datetime(),
      checkedInAt: z.string().datetime().nullable(),
    })
    .nullable(),
  viewerAttendance: viewerAttendanceSchema.nullable().default(null),
  viewerCanEdit: z.boolean(),
  viewerCanEditSchedule: z.boolean().default(false),
  viewerCanEditCapacity: z.boolean().default(false),
  viewerCanUploadCover: z.boolean().default(false),
  viewerUsesSimpleSchedule: z.boolean().default(false),
  viewerCapacityLimit: z.number().int().positive().nullable().default(null),
  hasHostingCommitment: z.boolean().default(false),
  viewerCanSubmit: z.boolean(),
  viewerCanJoin: z.boolean(),
  viewerCanCancelParticipation: z.boolean(),
  viewerCanManageParticipants: z.boolean(),
  viewerCanCheckIn: z.boolean(),
  joinCta: eventJoinCtaSchema,
  friendsAttendingCount: z.number().int().nonnegative().default(0),
});

export const eventParticipantSchema = z.object({
  publicId: z.string().uuid(),
  username: z.string(),
  displayName: z.string(),
  avatarKey: z.string().nullable(),
  status: eventParticipationStatusSchema,
  waitlistPosition: z.number().int().positive().nullable(),
  joinedAt: z.string().datetime(),
  checkedInAt: z.string().datetime().nullable(),
  attendanceLevel: eventAttendanceLevelSchema.default('none'),
});

export const eventParticipationSchema = z.object({
  publicId: z.string().uuid(),
  eventSlug: z.string(),
  eventTitle: z.string(),
  status: eventParticipationStatusSchema,
  waitlistPosition: z.number().int().positive().nullable(),
  joinedAt: z.string().datetime(),
  checkedInAt: z.string().datetime().nullable(),
  attendanceLevel: eventAttendanceLevelSchema.default('none'),
});

export const eventTicketSchema = z.object({
  publicId: z.string().uuid(),
  eventSlug: z.string(),
  eventTitle: z.string(),
  startsAt: z.string().datetime(),
  venueName: z.string().nullable(),
  participationPublicId: z.string().uuid(),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  usedAt: z.string().datetime().nullable(),
  revokedAt: z.string().datetime().nullable(),
});

export const eventTicketQrSchema = z.object({
  ticketPublicId: z.string().uuid(),
  qrPayload: z.string().min(32),
  expiresAt: z.string().datetime(),
});

export const eventCheckInSessionSchema = z.object({
  publicId: z.string().uuid(),
  eventSlug: z.string(),
  officialHostAssignmentPublicId: z.string().uuid().nullable(),
  openedAt: z.string().datetime(),
  closesAt: z.string().datetime(),
  closedAt: z.string().datetime().nullable(),
});

export const eventsCursorQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  category: z.string().min(1).max(80).optional(),
  timing: z.enum(['upcoming', 'active']).optional(),
  recommended: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === true || value === 'true'))
    .optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  joined: z
    .union([z.literal('true'), z.literal('false'), z.boolean()])
    .optional()
    .transform((value): boolean | undefined =>
      value === undefined ? undefined : value === true || value === 'true',
    )
    .optional(),
});

export const eventDiscoverCalendarQuerySchema = z
  .object({
    from: z.string().datetime(),
    to: z.string().datetime(),
    limit: z.coerce.number().int().min(1).max(200).default(200),
    category: z.string().min(1).max(80).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Date(value.to) <= new Date(value.from)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: 'EVENT_CALENDAR_RANGE_INVALID',
      });
    }
  });

export const eventCalendarAgendaQuerySchema = eventsCursorQuerySchema
  .omit({ timing: true, recommended: true })
  .extend({
    cursor: z
      .string()
      .min(32)
      .max(512)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
  })
  .required({ from: true, to: true })
  .strict()
  .superRefine((value, ctx) => {
    if (new Date(value.to) <= new Date(value.from)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: 'EVENT_CALENDAR_RANGE_INVALID',
      });
    }
  });

export const eventDiscoverCalendarItemSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  category: eventCategorySchema,
  organizer: eventOrganizerSchema,
  status: eventStatusSchema,
  hostingMode: eventHostingModeSchema.default('direct_venue'),
  isFree: z.literal(true),
  provinceName: z.string(),
  districtName: z.string().nullable(),
  capacity: z.number().int().positive(),
  confirmedCount: z.number().int().nonnegative(),
  remainingCapacity: z.number().int().nonnegative(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  venueName: z.string().nullable(),
  coverUrl: z.string().nullable().default(null),
  joinCta: eventJoinCtaSchema,
  friendsAttendingCount: z.number().int().nonnegative().default(0),
});

export const eventDiscoverCalendarResponseSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  items: z.array(eventDiscoverCalendarItemSchema),
});

const eventRequestBaseSchema = z.object({
  title: z.string().trim().min(3).max(EVENT_TITLE_MAX_LENGTH),
  description: z.string().trim().min(10).max(EVENT_DESCRIPTION_MAX_LENGTH),
  categorySlug: z.string().min(1).max(80),
  organizerType: eventOrganizerTypeSchema,
  groupSlug: z.string().min(1).max(140).optional(),
  scope: eventScopeSchema,
  capacity: z.number().int().positive().max(100000),
  hostingMode: eventHostingModeSchema.default('direct_venue'),
  venueName: z.string().trim().min(2).max(160).nullable().optional(),
  addressText: z.string().trim().max(500).nullable().optional(),
  mapsUrl: z.string().url().max(500).nullable().optional(),
  summary: z.string().trim().max(EVENT_SUMMARY_MAX_LENGTH).nullable().optional(),
  agendaText: z.string().trim().max(EVENT_AGENDA_MAX_LENGTH).nullable().optional(),
  participantNotes: z.string().trim().max(EVENT_NOTES_MAX_LENGTH).nullable().optional(),
  contactName: z.string().trim().max(120).nullable().optional(),
  contactPhone: z.string().trim().max(40).nullable().optional(),
  contactEmail: z.string().trim().email().max(320).nullable().optional(),
  contactUrl: z.string().url().max(500).nullable().optional(),
  publicParticipantList: z.boolean().default(false),
  gpsAttendance: eventGpsSchema.nullable().optional(),
  attendanceMode: eventAttendanceModeSchema.optional(),
});

function refineEventRequest(
  value: z.infer<typeof eventRequestBaseSchema> & {
    eventType: 'scheduled' | 'instant';
    startsAt?: string;
    endsAt?: string;
    registrationDeadline?: string;
    durationMinutes?: 30 | 60 | 120 | 180 | 240;
  },
  ctx: z.RefinementCtx,
) {
  if (
    value.gpsAttendance &&
    (value.hostingMode !== 'direct_venue' || value.attendanceMode !== 'event_code')
  )
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['gpsAttendance'],
      message: 'GPS_DIRECT_VENUE_REQUIRED',
    });
  if (value.eventType === 'instant' && value.capacity > SMALL_EVENT_MAX_CAPACITY) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['capacity'],
      message: 'EVENT_CAPACITY_MAX_FOUR',
    });
  }
  if (value.eventType === 'scheduled') {
    const startsAt = new Date(value.startsAt!);
    const endsAt = new Date(value.endsAt!);
    const registrationDeadline = new Date(value.registrationDeadline!);
    if (endsAt <= startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endsAt'],
        message: 'EVENT_ENDS_BEFORE_START',
      });
    }
    if (registrationDeadline > startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['registrationDeadline'],
        message: 'EVENT_REGISTRATION_AFTER_START',
      });
    }
  }
  if (value.organizerType === 'group' && !value.groupSlug) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['groupSlug'],
      message: 'EVENT_GROUP_REQUIRED',
    });
  }
  if (value.organizerType !== 'group' && value.groupSlug) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['groupSlug'],
      message: 'EVENT_GROUP_NOT_ALLOWED',
    });
  }
  if (value.hostingMode === 'direct_venue' && !value.venueName) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['venueName'],
      message: 'EVENT_DIRECT_VENUE_REQUIRED',
    });
  }
  if (value.hostingMode === 'no_venue' && value.venueName != null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['venueName'],
      message: 'EVENT_NO_VENUE_MUST_BE_EMPTY',
    });
  }
}

const scheduledEventRequestSchema = eventRequestBaseSchema.extend({
  eventType: z.literal('scheduled').default('scheduled'),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  registrationDeadline: z.string().datetime(),
});

const instantEventRequestSchema = eventRequestBaseSchema.extend({
  eventType: z.literal('instant'),
  durationMinutes: instantEventDurationMinutesSchema,
});

export const createEventRequestSchema = z
  .union([scheduledEventRequestSchema.strict(), instantEventRequestSchema.strict()])
  .superRefine((value, ctx) => {
    refineEventRequest(value, ctx);
  });

export const updateEventRequestSchema = partialObject(
  eventRequestBaseSchema.omit({ organizerType: true, groupSlug: true }).extend({
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    registrationDeadline: z.string().datetime(),
  }),
)
  .strict()
  .superRefine((value, ctx) => {
    if (value.startsAt && value.endsAt && new Date(value.endsAt) <= new Date(value.startsAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endsAt'],
        message: 'EVENT_ENDS_BEFORE_START',
      });
    }
    if (
      value.registrationDeadline &&
      value.startsAt &&
      new Date(value.registrationDeadline) > new Date(value.startsAt)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['registrationDeadline'],
        message: 'EVENT_REGISTRATION_AFTER_START',
      });
    }
    if (value.hostingMode === 'direct_venue' && !value.venueName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['venueName'],
        message: 'EVENT_DIRECT_VENUE_REQUIRED',
      });
    }
    if (value.hostingMode === 'no_venue' && value.venueName !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['venueName'],
        message: 'EVENT_NO_VENUE_MUST_BE_EMPTY',
      });
    }
  });

export const eventDecisionRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();

// No ownership, geo, schedule, hosting, payment or verification changes here.
export const adminEventUpdateSchema = partialObject(
  eventRequestBaseSchema.pick({
    title: true,
    description: true,
    categorySlug: true,
    summary: true,
    agendaText: true,
    participantNotes: true,
  }),
)
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'EMPTY_UPDATE');
export const adminEventsQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
  status: eventStatusSchema.optional(),
});
export type AdminEventUpdate = z.infer<typeof adminEventUpdateSchema>;
export type AdminEventsQuery = z.infer<typeof adminEventsQuerySchema>;

export const eventCheckInRequestSchema = z
  .object({
    token: z.string().min(32).max(512),
    sessionPublicId: z.string().uuid().optional(),
    officialHostAssignmentPublicId: z.string().uuid().nullable().optional(),
  })
  .strict();

export const eventPresentResponseSchema = z.object({
  ok: z.literal(true),
  attendance: viewerAttendanceSchema,
});

export const eventAttendanceCodeRequestSchema = z
  .object({
    code: z.string().trim().min(4).max(80),
  })
  .strict();

export const eventAttendanceCodeResponseSchema = z.object({
  publicId: z.string().uuid(),
  eventSlug: z.string(),
  code: z.string(),
  qrPayload: z.string().min(8),
  openedAt: z.string().datetime(),
  closesAt: z.string().datetime(),
});

export const eventResponseSchema = z.object({ event: eventSchema });

/** Girişsiz ziyaretçiler için salt-okunur etkinlik önizlemesi (SEO). */
export const publicEventPreviewSchema = z.object({
  attendanceMode: eventAttendanceModeSchema.optional(),
  publicId: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  categorySlug: z.string(),
  categoryNameKey: z.string(),
  organizerType: eventOrganizerTypeSchema,
  organizerDisplayName: z.string(),
  organizerGroupSlug: z.string().nullable(),
  organizerUsername: z.string().nullable(),
  scope: eventScopeSchema,
  eventType: eventTypeSchema,
  status: eventStatusSchema,
  provinceId: z.string().uuid(),
  districtId: z.string().uuid().nullable(),
  provinceName: z.string(),
  districtName: z.string().nullable(),
  provinceSlug: z.string(),
  districtSlug: z.string().nullable(),
  capacity: z.number().int().positive(),
  confirmedCount: z.number().int().nonnegative(),
  waitlistCount: z.number().int().nonnegative(),
  remainingCapacity: z.number().int().nonnegative(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  registrationDeadline: z.string().datetime(),
  venueName: z.string().nullable(),
  addressText: z.string().nullable(),
  mapsUrl: z.string().nullable(),
  summary: z.string().nullable(),
  agendaText: z.string().nullable(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  contactUrl: z.string().nullable(),
  coverUrl: z.string().nullable(),
  publishedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export const publicEventPreviewResponseSchema = z.object({
  event: publicEventPreviewSchema,
});
export const publicSitemapEntrySchema = z.object({
  slug: z.string(),
  updatedAt: z.string().datetime(),
});
export const publicSitemapResponseSchema = z.object({
  events: z.array(publicSitemapEntrySchema),
  groups: z.array(publicSitemapEntrySchema),
  organizations: z.array(publicSitemapEntrySchema),
  campaigns: z.array(publicSitemapEntrySchema),
  profiles: z.array(publicSitemapEntrySchema).default([]),
  posts: z.array(publicSitemapEntrySchema).default([]),
});
export type PublicSitemapEntry = z.infer<typeof publicSitemapEntrySchema>;
export type PublicSitemapResponse = z.infer<typeof publicSitemapResponseSchema>;
export type PublicEventPreview = z.infer<typeof publicEventPreviewSchema>;
export const eventsResponseSchema = z.object({
  events: z.array(eventSchema),
  nextCursor: z.string().nullable(),
});
export const eventCategoriesResponseSchema = z.object({ categories: z.array(eventCategorySchema) });
export const adminEventCategoriesResponseSchema = z.object({
  categories: z.array(adminEventCategorySchema),
});
export const eventOrganizerGroupsResponseSchema = z.object({
  groups: z.array(eventOrganizerGroupSchema),
});
export const eventVenueSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(160),
});
export const eventVenueSchema = z.object({
  publicId: z.string().uuid(),
  displayName: z.string(),
  addressText: z.string().nullable(),
  districtName: z.string(),
});
export const eventVenuesResponseSchema = z.object({ venues: z.array(eventVenueSchema) });
export type EventVenue = z.infer<typeof eventVenueSchema>;
export const eventParticipantsResponseSchema = z.object({
  participants: z.array(eventParticipantSchema),
  nextCursor: z.string().nullable(),
});
export const eventParticipationResponseSchema = z.object({
  participation: eventParticipationSchema.nullable(),
});
export const eventTicketsResponseSchema = z.object({
  tickets: z.array(eventTicketSchema),
  nextCursor: z.string().nullable(),
});
export const eventTicketResponseSchema = z.object({ ticket: eventTicketSchema });
export const eventTicketQrResponseSchema = z.object({ qr: eventTicketQrSchema });
export const eventCheckInSessionResponseSchema = z.object({ session: eventCheckInSessionSchema });
export const eventCheckInResponseSchema = z.object({
  ok: z.literal(true),
  participation: eventParticipantSchema,
});
export const eventOkResponseSchema = z.object({ ok: z.literal(true) });

export type EventScope = z.infer<typeof eventScopeSchema>;
export type EventType = z.infer<typeof eventTypeSchema>;
export type InstantEventDurationMinutes = z.infer<typeof instantEventDurationMinutesSchema>;
export type EventOrganizerType = z.infer<typeof eventOrganizerTypeSchema>;
export type EventStatus = z.infer<typeof eventStatusSchema>;
export type EventHostingMode = z.infer<typeof eventHostingModeSchema>;
export type EventParticipationStatus = z.infer<typeof eventParticipationStatusSchema>;
export type EventAttendanceLevel = z.infer<typeof eventAttendanceLevelSchema>;
export type EventAttendanceMode = z.infer<typeof eventAttendanceModeSchema>;
export type EventJoinCta = z.infer<typeof eventJoinCtaSchema>;
export type EventCategory = z.infer<typeof eventCategorySchema>;
export type AdminEventCategory = z.infer<typeof adminEventCategorySchema>;
export type CreateEventCategoryRequest = z.infer<typeof createEventCategoryRequestSchema>;
export type UpdateEventCategoryRequest = z.infer<typeof updateEventCategoryRequestSchema>;
export type EventOrganizerGroup = z.infer<typeof eventOrganizerGroupSchema>;
export type Event = z.infer<typeof eventSchema>;
export type EventOfficialHost = z.infer<typeof eventOfficialHostSchema>;
export type EventDiscoverCalendarItem = z.infer<typeof eventDiscoverCalendarItemSchema>;
export type EventDiscoverCalendarQuery = z.infer<typeof eventDiscoverCalendarQuerySchema>;
export type EventParticipant = z.infer<typeof eventParticipantSchema>;
export type EventParticipation = z.infer<typeof eventParticipationSchema>;
export type EventTicket = z.infer<typeof eventTicketSchema>;
export type EventTicketQr = z.infer<typeof eventTicketQrSchema>;
export type EventCheckInSession = z.infer<typeof eventCheckInSessionSchema>;
export type EventsCursorQuery = z.infer<typeof eventsCursorQuerySchema>;
export type CreateEventRequest = z.infer<typeof createEventRequestSchema>;
export type UpdateEventRequest = z.infer<typeof updateEventRequestSchema>;
export type EventDecisionRequest = z.infer<typeof eventDecisionRequestSchema>;
export type EventCheckInRequest = z.infer<typeof eventCheckInRequestSchema>;
