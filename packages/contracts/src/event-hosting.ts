import { z } from 'zod';
import { partialObject } from './partial.js';
import { requiredParticipationCreditsSchema } from './participation.js';
import {
  auctionBidStatusSchema,
  auctionRequiredFacilitiesSchema,
  auctionStatusSchema,
  hostingApprovalStatusSchema,
} from './auctions.js';
import { eventHostingModeSchema } from './events.js';

const nonnegativeKurusSchema = z.string().regex(/^(0|[1-9][0-9]*)$/);

export const eventHostingRoundModeSchema = eventHostingModeSchema.extract([
  'hosting_offers',
  'sealed_hosting_bid',
]);

export const eventHostingRoundStatusSchema = auctionStatusSchema;
export const eventHostingOfferStatusSchema = auctionBidStatusSchema;

export const eventHostAssignmentStatusSchema = z.enum([
  'provisional',
  'active',
  'cancelled',
  'replaced',
]);

export const eventHostPaymentStateSchema = z.enum([
  'not_required',
  'payment_pending',
  'authorized',
  'paid',
  'refund_pending',
  'refunded',
  'failed',
]);

export const eventHostingSettingsSchema = z
  .object({
    smallMeetingMax: z.number().int().nonnegative(),
    hostingOffersMax: z.number().int().nonnegative(),
    sealedBidSuggestedMin: z.number().int().nonnegative(),
    sealedBidMinRegistrations: z.number().int().nonnegative(),
    updatedByUserId: z.string().uuid().nullable(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const eventHostingRecommendationSchema = z
  .object({
    registeredParticipantCount: z.number().int().nonnegative(),
    participantCountLabel: z.literal('Kayıtlı katılımcı'),
    recommendedMode: eventHostingModeSchema,
    selectableModes: z.array(eventHostingModeSchema),
  })
  .strict();

export const updateEventHostingSettingsRequestSchema = z
  .object({
    smallMeetingMax: z.number().int().nonnegative().optional(),
    hostingOffersMax: z.number().int().nonnegative().optional(),
    sealedBidSuggestedMin: z.number().int().nonnegative().optional(),
    sealedBidMinRegistrations: z.number().int().nonnegative().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'EVENT_HOSTING_SETTINGS_EMPTY');

export const createEventHostingRoundRequestSchema = z
  .object({
    requiredParticipationCredits: requiredParticipationCreditsSchema.optional(),
    eventPublicId: z.string().uuid(),
    mode: eventHostingRoundModeSchema,
    opensAt: z.string().datetime(),
    closesAt: z.string().datetime(),
    minimumRegistrationCount: z.number().int().nonnegative().optional(),
    minimumCapacity: z.number().int().positive().max(1_000_000),
    requiredFacilities: auctionRequiredFacilitiesSchema.default({}),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.mode === 'sealed_hosting_bid' && !value.requiredParticipationCredits) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requiredParticipationCredits'],
        message: 'REQUIRED_PARTICIPATION_CREDITS_REQUIRED',
      });
    }
    if (new Date(value.closesAt) <= new Date(value.opensAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['closesAt'],
        message: 'EVENT_HOSTING_ROUND_CLOSES_BEFORE_OPEN',
      });
    }
  });

export const updateEventHostingRoundRequestSchema = z
  .object({
    opensAt: z.string().datetime().optional(),
    closesAt: z.string().datetime().optional(),
    minimumRegistrationCount: z.number().int().nonnegative().optional(),
    minimumCapacity: z.number().int().positive().max(1_000_000).optional(),
    requiredFacilities: auctionRequiredFacilitiesSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'EVENT_HOSTING_ROUND_UPDATE_EMPTY')
  .superRefine((value, ctx) => {
    if (value.opensAt && value.closesAt && new Date(value.closesAt) <= new Date(value.opensAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['closesAt'],
        message: 'EVENT_HOSTING_ROUND_CLOSES_BEFORE_OPEN',
      });
    }
  });

export const officialVenueSnapshotSchema = z
  .object({
    businessProfilePublicId: z.string().uuid(),
    businessPublicId: z.string().uuid().nullable(),
    businessSlug: z.string().nullable().default(null),
    logoUrl: z.string().nullable().default(null),
    displayName: z.string().min(1),
    venueName: z.string().min(1),
    addressText: z.string().nullable(),
    mapsUrl: z.string().nullable(),
    provinceName: z.string().nullable(),
    districtName: z.string().nullable(),
    facilities: z
      .object({
        hasInternet: z.boolean(),
        serviceType: z.enum(['SELF_SERVICE', 'WAITER_SERVICE']).nullable(),
        smokingAllowed: z.boolean(),
        hasKidsArea: z.boolean(),
        hasAlcoholService: z.boolean(),
        hasAirConditioning: z.boolean(),
        hasMusic: z.boolean(),
      })
      .optional(),
  })
  .strict();

export const eventHostingAvailableFacilitiesSchema = z
  .object({
    hasInternet: z.boolean(),
    serviceType: z.enum(['SELF_SERVICE', 'WAITER_SERVICE']).nullable(),
    smokingAllowed: z.boolean(),
    hasKidsArea: z.boolean(),
    hasAlcoholService: z.boolean(),
    hasAirConditioning: z.boolean(),
    hasMusic: z.boolean(),
  })
  .strict();

export const eventHostingOfferSchema = z
  .object({
    publicId: z.string().uuid(),
    eventPublicId: z.string().uuid(),
    businessProfilePublicId: z.string().uuid(),
    hostingRoundPublicId: z.string().uuid(),
    participantBenefit: z.string().nullable(),
    reservedCapacity: z.number().int().positive(),
    availableFacilities: eventHostingAvailableFacilitiesSchema,
    venueIdentity: officialVenueSnapshotSchema,
    message: z.string().nullable(),
    relevantOfferTerms: z.record(z.string(), z.unknown()),
    status: eventHostingOfferStatusSchema,
    submittedAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const submitEventHostingOfferRequestSchema = z
  .object({
    businessProfilePublicId: z.string().uuid(),
    participantBenefit: z.string().trim().min(1).max(4000),
    reservedCapacity: z.number().int().positive().max(1_000_000),
    message: z.string().trim().max(2000).nullable().optional(),
    relevantOfferTerms: z.record(z.string(), z.unknown()).default({}),
    idempotencyKey: z.string().trim().min(8).max(160).optional(),
  })
  .strict();

export const updateEventHostingOfferRequestSchema = partialObject(
  submitEventHostingOfferRequestSchema.omit({ businessProfilePublicId: true }),
)
  .strict()
  .refine(
    (value) => Object.keys(value).some((key) => key !== 'idempotencyKey'),
    'EVENT_HOSTING_OFFER_UPDATE_EMPTY',
  );

export const withdrawEventHostingOfferRequestSchema = z.object({}).strict();

export const eventHostingFacilityCommitmentsSchema = z
  .array(z.string().trim().min(1).max(500))
  .min(1)
  .max(30);

export const submitSealedHostingBidRequestSchema = z
  .object({
    businessProfilePublicId: z.string().uuid(),
    hostingFeeOfferKurus: z
      .union([z.string().regex(/^[1-9][0-9]*$/), z.number().int().positive()])
      .optional(),
    committedCapacity: z.number().int().positive().max(1_000_000),
    participantBenefit: z.string().trim().min(1).max(4000),
    facilityCommitments: eventHostingFacilityCommitmentsSchema,
    message: z.string().trim().max(2000).nullable().optional(),
    idempotencyKey: z.string().trim().min(8).max(160).optional(),
  })
  .strict();

export const updateSealedHostingBidRequestSchema = partialObject(
  submitSealedHostingBidRequestSchema.omit({ businessProfilePublicId: true }),
)
  .strict()
  .refine(
    (value) => Object.keys(value).some((key) => key !== 'idempotencyKey'),
    'EVENT_HOSTING_BID_UPDATE_EMPTY',
  );

export const sealedHostingBidSchema = z
  .object({
    publicId: z.string().uuid(),
    eventPublicId: z.string().uuid(),
    businessProfilePublicId: z.string().uuid(),
    hostingRoundPublicId: z.string().uuid(),
    hostingFeeOfferKurus: nonnegativeKurusSchema.refine((value) => BigInt(value) > 0n).nullable(),
    participantBenefit: z.string().min(1),
    committedCapacity: z.number().int().positive(),
    facilityCommitments: eventHostingFacilityCommitmentsSchema,
    availableFacilities: eventHostingAvailableFacilitiesSchema,
    venueIdentity: officialVenueSnapshotSchema,
    message: z.string().nullable(),
    status: eventHostingOfferStatusSchema,
    submittedAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const sealedHostingBidEligibilitySchema = z
  .object({
    eligible: z.boolean(),
    reasons: z.array(z.string()),
    requiredCapacity: z.number().int().positive(),
    currentMaxCapacity: z.number().int().positive().nullable(),
    missingFacilityKeys: z.array(z.string()),
    hasScheduleConflict: z.boolean(),
  })
  .strict();

export const sealedHostingHistorySchema = z
  .object({
    completedHostingCount: z.number().int().nonnegative(),
    paymentDefaultCount: z.number().int().nonnegative(),
  })
  .strict();

export const adminSealedHostingBidSchema = sealedHostingBidSchema
  .extend({
    facilityMatch: z.boolean(),
    businessVerification: z
      .object({
        verified: z.boolean(),
        organizationStatus: z.string(),
        profileStatus: z.string(),
      })
      .strict(),
    eligibility: sealedHostingBidEligibilitySchema,
    hostingHistory: sealedHostingHistorySchema,
  })
  .strict();

export const eventHostingPublicEventSchema = z
  .object({
    publicId: z.string().uuid(),
    slug: z.string().min(1),
    title: z.string().min(1),
    summary: z.string().nullable(),
    description: z.string().min(1),
    categorySlug: z.string().min(1),
    scope: z.enum(['province', 'district']),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    expectedDurationMinutes: z.number().int().positive(),
    province: z.object({ name: z.string().min(1), slug: z.string().min(1) }).strict(),
    district: z
      .object({ name: z.string().min(1), slug: z.string().min(1) })
      .strict()
      .nullable(),
    registeredParticipantCount: z.number().int().nonnegative(),
    capacityRequirement: z.number().int().positive(),
    requiredFacilities: auctionRequiredFacilitiesSchema,
  })
  .strict();

export const eventHostingRoundSchema = z
  .object({
    requirementsLocked: z.boolean().optional(),
    approvalStatus: hostingApprovalStatusSchema.default('pending_approval'),
    approvalReason: z.string().nullable().default(null),
    reviewedAt: z.string().datetime().nullable().default(null),
    eventStatus: z.string().default('pending_approval'),
    financialModel: z.enum(['legacy_money', 'participation_credits']).optional(),
    participationRound: z.number().int().positive().optional(),
    requiredParticipationCredits: requiredParticipationCreditsSchema.nullable().optional(),
    participationLocked: z.boolean().optional(),
    publicId: z.string().uuid(),
    eventPublicId: z.string().uuid(),
    mode: eventHostingRoundModeSchema,
    status: eventHostingRoundStatusSchema,
    opensAt: z.string().datetime(),
    closesAt: z.string().datetime(),
    minimumRegistrationCount: z.number().int().nonnegative(),
    minimumCapacity: z.number().int().positive(),
    requiredFacilities: auctionRequiredFacilitiesSchema,
    event: eventHostingPublicEventSchema,
    createdByUserId: z.string().uuid(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

// Business responses deliberately contain only the caller's own offer. Competitor
// offers, counts, ranking and amounts have no place in this contract.
export const businessEventHostingRoundSchema = eventHostingRoundSchema
  .extend({
    myOffer: eventHostingOfferSchema.nullable().optional(),
    myBid: sealedHostingBidSchema.nullable().optional(),
  })
  .strict();

export const adminEventHostingRoundSchema = eventHostingRoundSchema
  .extend({
    offers: z.array(eventHostingOfferSchema).optional(),
    bids: z.array(adminSealedHostingBidSchema).optional(),
    /**
     * Kapalı teklif turu henüz kapanmadığı için `bids` bilinçli olarak
     * verilmedi. Tur bilgileri gizli değildir; yalnız teklifler gizlidir.
     */
    sealedBidsHidden: z.boolean().optional(),
  })
  .strict();

export const eventHostAssignmentSchema = z
  .object({
    publicId: z.string().uuid(),
    eventPublicId: z.string().uuid(),
    businessProfilePublicId: z.string().uuid(),
    hostingRoundPublicId: z.string().uuid().nullable(),
    sourceOfferPublicId: z.string().uuid().nullable(),
    status: eventHostAssignmentStatusSchema,
    financialBidAmountKurus: nonnegativeKurusSchema.nullable(),
    participantBenefit: z.string().nullable(),
    reservedCapacity: z.number().int().positive(),
    requiredFacilities: z.record(z.string(), z.unknown()),
    officialVenue: officialVenueSnapshotSchema,
    relevantOfferTerms: z.record(z.string(), z.unknown()),
    paymentState: eventHostPaymentStateSchema,
    assignedAt: z.string().datetime(),
    assignedByUserId: z.string().uuid(),
    cancellationReason: z.string().nullable(),
    cancelledAt: z.string().datetime().nullable(),
    cancelledByUserId: z.string().uuid().nullable(),
    auditMetadata: z.record(z.string(), z.unknown()),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const managedEventHostingRoundSchema = adminEventHostingRoundSchema
  .extend({ assignment: eventHostAssignmentSchema.nullable() })
  .strict();

export const eventHostParticipantAggregateSchema = z
  .object({
    assignmentPublicId: z.string().uuid(),
    eventPublicId: z.string().uuid(),
    eventSlug: z.string(),
    eventTitle: z.string(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    registeredParticipantCount: z.number().int().nonnegative(),
    selfPresentCount: z.number().int().nonnegative(),
    verifiedAttendanceCount: z.number().int().nonnegative(),
    benefitUsedCount: z.number().int().nonnegative().nullable(),
    newFollowersAfterEventCount: z.number().int().nonnegative(),
  })
  .strict();

export const selectEventHostRequestSchema = z
  .object({
    sourceOfferPublicId: z.string().uuid(),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const assignDirectEventHostRequestSchema = z
  .object({
    businessProfilePublicId: z.string().uuid(),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const cancelEventHostAssignmentRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(1000) })
  .strict();

export const eventHostingRoundActionRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(1000).optional(),
    adminOverride: z.boolean().default(false),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.adminOverride && !value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'EVENT_HOSTING_OVERRIDE_REASON_REQUIRED',
      });
    }
  });

export const requestEventHostingRoundReopenSchema = z
  .object({
    closesAt: z.string().datetime(),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const eventHostingEligibilitySchema = z
  .object({
    eligible: z.boolean(),
    reasons: z.array(z.string()),
    businessProfilePublicId: z.string().uuid().nullable(),
    registeredParticipantCount: z.number().int().nonnegative(),
    participantCountLabel: z.literal('Kayıtlı katılımcı'),
    requiredCapacity: z.number().int().positive(),
    maxCapacity: z.number().int().positive().nullable(),
    missingFacilityKeys: z.array(z.string()),
    hasOverlappingOfficialHosting: z.boolean(),
  })
  .strict();

export const businessEventHostingOpportunitySchema = businessEventHostingRoundSchema
  .extend({ eligibility: eventHostingEligibilitySchema })
  .strict();

export const eventHostingEligibilityQuerySchema = z
  .object({ businessProfilePublicId: z.string().uuid() })
  .strict();

export const managedEventHostingRoundsQuerySchema = z
  .object({ groupSlug: z.string().trim().min(1).max(140).optional() })
  .strict();

export const eventHostingSettingsResponseSchema = z.object({
  settings: eventHostingSettingsSchema,
});
export const eventHostingRecommendationResponseSchema = z.object({
  recommendation: eventHostingRecommendationSchema,
});
export const eventHostingEligibilityResponseSchema = z.object({
  eligibility: eventHostingEligibilitySchema,
});
export const eventHostingRoundResponseSchema = z.object({ round: eventHostingRoundSchema });
export const businessEventHostingRoundResponseSchema = z.object({
  round: businessEventHostingRoundSchema,
});
export const adminEventHostingRoundResponseSchema = z.object({
  round: adminEventHostingRoundSchema,
});
export const eventHostingOfferResponseSchema = z.object({ offer: eventHostingOfferSchema });
export const sealedHostingBidResponseSchema = z.object({ bid: sealedHostingBidSchema });
export const businessEventHostingOpportunitiesResponseSchema = z.object({
  opportunities: z.array(businessEventHostingOpportunitySchema),
});
export const managedEventHostingRoundsResponseSchema = z.object({
  rounds: z.array(managedEventHostingRoundSchema),
});
export const managedEventHostingRoundResponseSchema = z.object({
  round: managedEventHostingRoundSchema,
});
export const eventHostAssignmentResponseSchema = z.object({
  assignment: eventHostAssignmentSchema,
});
export const eventHostParticipantAggregateResponseSchema = z.object({
  aggregate: eventHostParticipantAggregateSchema,
});

export type EventHostingRoundMode = z.infer<typeof eventHostingRoundModeSchema>;
export type EventHostingRoundStatus = z.infer<typeof eventHostingRoundStatusSchema>;
export type EventHostingOfferStatus = z.infer<typeof eventHostingOfferStatusSchema>;
export type EventHostAssignmentStatus = z.infer<typeof eventHostAssignmentStatusSchema>;
export type EventHostPaymentState = z.infer<typeof eventHostPaymentStateSchema>;
export type EventHostParticipantAggregate = z.infer<typeof eventHostParticipantAggregateSchema>;
export type EventHostingAvailableFacilities = z.infer<typeof eventHostingAvailableFacilitiesSchema>;
export type EventHostingSettings = z.infer<typeof eventHostingSettingsSchema>;
export type EventHostingRecommendation = z.infer<typeof eventHostingRecommendationSchema>;
export type EventHostingEligibility = z.infer<typeof eventHostingEligibilitySchema>;
export type EventHostingPublicEvent = z.infer<typeof eventHostingPublicEventSchema>;
export type UpdateEventHostingSettingsRequest = z.infer<
  typeof updateEventHostingSettingsRequestSchema
>;
export type CreateEventHostingRoundRequest = z.infer<typeof createEventHostingRoundRequestSchema>;
export type UpdateEventHostingRoundRequest = z.infer<typeof updateEventHostingRoundRequestSchema>;
export type EventHostingOffer = z.infer<typeof eventHostingOfferSchema>;
export type SubmitEventHostingOfferRequest = z.infer<typeof submitEventHostingOfferRequestSchema>;
export type UpdateEventHostingOfferRequest = z.infer<typeof updateEventHostingOfferRequestSchema>;
export type SealedHostingBid = z.infer<typeof sealedHostingBidSchema>;
export type AdminSealedHostingBid = z.infer<typeof adminSealedHostingBidSchema>;
export type SubmitSealedHostingBidRequest = z.infer<typeof submitSealedHostingBidRequestSchema>;
export type UpdateSealedHostingBidRequest = z.infer<typeof updateSealedHostingBidRequestSchema>;
export type WithdrawEventHostingOfferRequest = z.infer<
  typeof withdrawEventHostingOfferRequestSchema
>;
export type EventHostingRound = z.infer<typeof eventHostingRoundSchema>;
export type BusinessEventHostingRound = z.infer<typeof businessEventHostingRoundSchema>;
export type AdminEventHostingRound = z.infer<typeof adminEventHostingRoundSchema>;
export type ManagedEventHostingRound = z.infer<typeof managedEventHostingRoundSchema>;
export type BusinessEventHostingOpportunity = z.infer<typeof businessEventHostingOpportunitySchema>;
export type OfficialVenueSnapshot = z.infer<typeof officialVenueSnapshotSchema>;
export type EventHostAssignment = z.infer<typeof eventHostAssignmentSchema>;
export type SelectEventHostRequest = z.infer<typeof selectEventHostRequestSchema>;
export type AssignDirectEventHostRequest = z.infer<typeof assignDirectEventHostRequestSchema>;
export type CancelEventHostAssignmentRequest = z.infer<
  typeof cancelEventHostAssignmentRequestSchema
>;
export type EventHostingRoundActionRequest = z.infer<typeof eventHostingRoundActionRequestSchema>;
