import { z } from 'zod';
import { partialObject } from './partial.js';
import { requiredParticipationCreditsSchema } from './participation.js';
import { businessServiceTypeSchema } from './business-profile.js';
import { eventAttendanceModeSchema, eventStatusSchema } from './events.js';

export const auctionStatusSchema = z.enum([
  'draft',
  'open',
  'closed',
  'winner_selected',
  'payment_pending',
  'awarded',
  'payment_defaulted',
  'cancelled',
  'failed',
]);
export const auctionScopeSchema = z.enum(['province', 'district']);
export const hostingApprovalStatusSchema = z.enum([
  'pending_approval',
  'approved',
  'changes_requested',
  'rejected',
]);
export const hostingReviewRequestSchema = z
  .object({
    decision: z.enum(['approve', 'request-changes', 'reject']),
    reason: z.string().trim().min(1).max(1000).optional(),
  })
  .strict()
  .refine((input) => input.decision === 'approve' || Boolean(input.reason), {
    path: ['reason'],
    message: 'REVIEW_REASON_REQUIRED',
  });
export const auctionBidStatusSchema = z.enum([
  'submitted',
  'withdrawn',
  'disqualified',
  'selected',
  'not_selected',
  'payment_defaulted',
]);
export const auctionPaymentStatusSchema = z.enum([
  'pending',
  'confirmed',
  'defaulted',
  'cancelled',
]);
export const auctionPenaltyStatusSchema = z.enum(['active', 'resolved', 'cancelled']);
export const auctionPenaltyTypeSchema = z.enum([
  'payment_default',
  'false_declaration',
  'administrative',
]);

export const auctionAmenitySchema = z.object({
  slug: z.string(),
  nameKey: z.string(),
});

export const AUCTION_FACILITY_BOOLEAN_KEYS = [
  'hasInternet',
  'smokingAllowed',
  'hasKidsArea',
  'hasAlcoholService',
  'hasAirConditioning',
  'hasMusic',
] as const;

export const auctionFacilityBooleanKeySchema = z.enum(AUCTION_FACILITY_BOOLEAN_KEYS);

export const auctionRequiredFacilitiesSchema = z
  .object({
    hasInternet: z.literal(true).optional(),
    serviceType: businessServiceTypeSchema.optional(),
    smokingAllowed: z.literal(true).optional(),
    hasKidsArea: z.literal(true).optional(),
    hasAlcoholService: z.literal(true).optional(),
    hasAirConditioning: z.literal(true).optional(),
    hasMusic: z.literal(true).optional(),
  })
  .strict();

export const auctionCodeHolderBenefitSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().min(1).max(1000),
  })
  .strict();

export const auctionOrganizationDetailsSchema = z.object({
  description: z.string().nullable(),
  eventStartsAt: z.string().datetime(),
  eventEndsAt: z.string().datetime(),
  venueName: z.string().nullable(),
  addressText: z.string().nullable(),
  provinceName: z.string(),
  districtName: z.string().nullable(),
  estimatedAttendees: z.number().int().positive(),
  categorySlug: z.string(),
  categoryNameKey: z.string(),
  eventAttendanceMode: eventAttendanceModeSchema,
});

export const auctionEligibilityCheckSchema = z.object({
  key: z.string(),
  met: z.boolean(),
  requiredValue: z.string().nullable(),
  actualValue: z.string().nullable(),
});

export const auctionCursorQuerySchema = z.object({
  openOnly: z.literal('1').optional(),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
  status: auctionStatusSchema.optional(),
});

export const adminAuctionQuerySchema = auctionCursorQuerySchema
  .extend({
    cursor: z.string().uuid().optional(),
    search: z.string().trim().max(160).optional(),
    location: z.string().trim().max(160).optional(),
    scope: auctionScopeSchema.optional(),
    financialModel: z.enum(['legacy_money', 'participation_credits']).optional(),
    startsFrom: z.string().datetime().optional(),
    startsTo: z.string().datetime().optional(),
    minCapacity: z.coerce.number().int().min(1).max(1_000_000).optional(),
    maxCapacity: z.coerce.number().int().min(1).max(1_000_000).optional(),
  })
  .refine(
    (q) => !q.startsFrom || !q.startsTo || Date.parse(q.startsFrom) <= Date.parse(q.startsTo),
    {
      path: ['startsTo'],
      message: 'Invalid date range',
    },
  )
  .refine((q) => !q.minCapacity || !q.maxCapacity || q.minCapacity <= q.maxCapacity, {
    path: ['maxCapacity'],
    message: 'Invalid capacity range',
  });
export type AdminAuctionQuery = z.infer<typeof adminAuctionQuerySchema>;

export const auctionEligibilitySchema = z.object({
  eligible: z.boolean(),
  reasons: z.array(z.string()),
  organizationProfilePublicId: z.string().uuid().nullable(),
  organizationDisplayName: z.string().nullable(),
  maxCapacity: z.number().int().positive().nullable(),
  missingAmenitySlugs: z.array(z.string()),
  missingFacilityKeys: z.array(z.string()).default([]),
  checks: z.array(auctionEligibilityCheckSchema).default([]),
  activePenalty: z.boolean(),
});

export const auctionBidRevisionSchema = z.object({
  revisionNumber: z.number().int().positive(),
  amountKurus: z.string().nullable(),
  capacitySnapshot: z.number().int().positive(),
  amenitySnapshot: z.array(auctionAmenitySchema),
  createdAt: z.string().datetime(),
});

export const myAuctionBidSchema = z.object({
  publicId: z.string().uuid(),
  amountKurus: z.string().nullable(),
  status: auctionBidStatusSchema,
  revisionNumber: z.number().int().positive(),
  capacitySnapshot: z.number().int().positive(),
  amenitySnapshot: z.array(auctionAmenitySchema),
  submittedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  withdrawnAt: z.string().datetime().nullable(),
  disqualificationReason: z.string().nullable(),
  revisions: z.array(auctionBidRevisionSchema).default([]),
});

export const auctionPaymentObligationSchema = z.object({
  publicId: z.string().uuid(),
  amountDueKurus: z.string(),
  dueAt: z.string().datetime(),
  status: auctionPaymentStatusSchema,
  confirmedAt: z.string().datetime().nullable(),
  defaultedAt: z.string().datetime().nullable(),
});

export const businessAuctionSchema = z.object({
  approvalStatus: hostingApprovalStatusSchema.default('pending_approval'),
  approvalReason: z.string().nullable().default(null),
  reviewedAt: z.string().datetime().nullable().default(null),
  financialModel: z.enum(['legacy_money', 'participation_credits']).optional(),
  requiredParticipationCredits: requiredParticipationCreditsSchema.nullable().optional(),
  participationLocked: z.boolean().optional(),
  publicId: z.string().uuid(),
  eventPublicId: z.string().uuid(),
  eventSlug: z.string(),
  eventTitle: z.string(),
  eventStatus: eventStatusSchema,
  status: auctionStatusSchema,
  scope: auctionScopeSchema,
  provinceId: z.string().uuid(),
  districtId: z.string().uuid().nullable(),
  minimumCapacity: z.number().int().positive(),
  opensAt: z.string().datetime(),
  closesAt: z.string().datetime(),
  paymentWindowHours: z.number().int().positive(),
  requiredAmenities: z.array(auctionAmenitySchema),
  requiredFacilities: auctionRequiredFacilitiesSchema,
  organization: auctionOrganizationDetailsSchema,
  codeHolderBenefits: z.array(auctionCodeHolderBenefitSchema),
  myEligibility: auctionEligibilitySchema.nullable(),
  myBid: myAuctionBidSchema.nullable(),
  winnerOrganizationName: z.string().nullable(),
  paymentObligation: auctionPaymentObligationSchema.nullable(),
  createdAt: z.string().datetime(),
});

export const adminAuctionBidSchema = z.object({
  publicId: z.string().uuid(),
  organizationProfilePublicId: z.string().uuid().nullable(),
  organizationDisplayName: z.string().nullable(),
  status: auctionBidStatusSchema,
  revisionNumber: z.number().int().positive(),
  amountKurus: z.string().nullable(),
  capacitySnapshot: z.number().int().positive().nullable(),
  amenitySnapshot: z.array(auctionAmenitySchema).nullable(),
  submittedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  disqualificationReason: z.string().nullable(),
});

export const adminAuctionSchema = businessAuctionSchema
  .omit({ myEligibility: true, myBid: true })
  .extend({
    requirementsLocked: z.boolean().optional(),
    selectedBidPublicId: z.string().uuid().nullable(),
    winnerSelectedAt: z.string().datetime().nullable(),
    paymentDueAt: z.string().datetime().nullable(),
    awardedAt: z.string().datetime().nullable(),
    cancelledAt: z.string().datetime().nullable(),
    cancellationReason: z.string().nullable(),
    createdByUserId: z.string().uuid(),
    bidSummaryVisible: z.boolean(),
    bidCount: z.number().int().nonnegative().nullable(),
    paymentObligation: auctionPaymentObligationSchema.nullable(),
  });

export const auctionPenaltySchema = z.object({
  publicId: z.string().uuid(),
  organizationProfilePublicId: z.string().uuid(),
  organizationDisplayName: z.string(),
  auctionPublicId: z.string().uuid(),
  type: auctionPenaltyTypeSchema,
  status: auctionPenaltyStatusSchema,
  reason: z.string(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().nullable(),
  resolvedAt: z.string().datetime().nullable(),
});

const createAuctionRequestBaseSchema = z
  .object({
    requiredParticipationCredits: requiredParticipationCreditsSchema,
    eventPublicId: z.string().uuid(),
    scope: auctionScopeSchema,
    minimumCapacity: z.number().int().positive().max(1000000),
    opensAt: z.string().datetime(),
    closesAt: z.string().datetime(),
    paymentWindowHours: z.number().int().positive().max(168).default(24),
    requiredAmenitySlugs: z.array(z.string().min(1).max(80)).max(30).default([]),
    organizationDescription: z.string().trim().min(1).max(8000).optional(),
    requiredFacilities: auctionRequiredFacilitiesSchema.default({}),
    codeHolderBenefits: z.array(auctionCodeHolderBenefitSchema).max(20).default([]),
  })
  .strict();

export const createAuctionRequestSchema = createAuctionRequestBaseSchema.superRefine(
  (value, ctx) => {
    if (new Date(value.closesAt) <= new Date(value.opensAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['closesAt'],
        message: 'AUCTION_CLOSES_BEFORE_OPEN',
      });
    }
  },
);

export const updateAuctionRequestSchema = partialObject(
  createAuctionRequestBaseSchema.omit({ eventPublicId: true }),
).strict();

export const auctionReasonRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const auctionBidRequestSchema = z
  .object({
    organizationProfilePublicId: z.string().uuid(),
    amountKurus: z
      .union([z.string().regex(/^[1-9][0-9]*$/), z.number().int().positive()])
      .optional(),
    participantBenefit: z.string().trim().min(1).max(4000),
    facilityCommitments: z.array(z.string().trim().min(1).max(500)).min(1).max(30),
    idempotencyKey: z.string().trim().min(8).max(160).optional(),
  })
  .strict();

export const selectAuctionWinnerRequestSchema = z
  .object({
    bidPublicId: z.string().uuid(),
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const disqualifyAuctionBidRequestSchema = auctionReasonRequestSchema.extend({
  penalty: z.boolean().default(false),
});

export const auctionsResponseSchema = z.object({
  openCount: z.number().int().optional(),
  auctions: z.array(businessAuctionSchema),
  nextCursor: z.string().nullable(),
});
export const auctionResponseSchema = z.object({ auction: businessAuctionSchema });
export const auctionEligibilityResponseSchema = z.object({ eligibility: auctionEligibilitySchema });
export const myAuctionBidResponseSchema = z.object({ bid: myAuctionBidSchema.nullable() });
export const myAuctionBidsResponseSchema = z.object({
  bids: z.array(
    myAuctionBidSchema.extend({
      auctionPublicId: z.string().uuid(),
      eventTitle: z.string(),
      auctionStatus: auctionStatusSchema,
      auctionClosesAt: z.string().datetime(),
    }),
  ),
  nextCursor: z.string().nullable(),
});
export const adminAuctionsResponseSchema = z.object({
  auctions: z.array(adminAuctionSchema),
  nextCursor: z.string().nullable(),
});
export const adminAuctionResponseSchema = z.object({ auction: adminAuctionSchema });
export const adminAuctionBidsResponseSchema = z.object({
  bids: z.array(adminAuctionBidSchema),
  nextCursor: z.string().nullable(),
});
export const auctionPenaltiesResponseSchema = z.object({
  penalties: z.array(auctionPenaltySchema),
  nextCursor: z.string().nullable(),
});
export const auctionOkResponseSchema = z.object({ ok: z.literal(true) });
export const auctionAccessResponseSchema = z.object({ allowed: z.boolean() });

export type AuctionStatus = z.infer<typeof auctionStatusSchema>;
export type AuctionScope = z.infer<typeof auctionScopeSchema>;
export type AuctionBidStatus = z.infer<typeof auctionBidStatusSchema>;
export type AuctionAmenity = z.infer<typeof auctionAmenitySchema>;
export type AuctionRequiredFacilities = z.infer<typeof auctionRequiredFacilitiesSchema>;
export type AuctionCodeHolderBenefit = z.infer<typeof auctionCodeHolderBenefitSchema>;
export type AuctionOrganizationDetails = z.infer<typeof auctionOrganizationDetailsSchema>;
export type AuctionEligibilityCheck = z.infer<typeof auctionEligibilityCheckSchema>;
export type AuctionEligibility = z.infer<typeof auctionEligibilitySchema>;
export type BusinessAuction = z.infer<typeof businessAuctionSchema>;
export type AdminAuction = z.infer<typeof adminAuctionSchema>;
export type MyAuctionBid = z.infer<typeof myAuctionBidSchema>;
export type AdminAuctionBid = z.infer<typeof adminAuctionBidSchema>;
export type CreateAuctionRequest = z.infer<typeof createAuctionRequestSchema>;
export type UpdateAuctionRequest = z.infer<typeof updateAuctionRequestSchema>;
export type AuctionBidRequest = z.infer<typeof auctionBidRequestSchema>;
export type SelectAuctionWinnerRequest = z.infer<typeof selectAuctionWinnerRequestSchema>;
export type DisqualifyAuctionBidRequest = z.infer<typeof disqualifyAuctionBidRequestSchema>;
