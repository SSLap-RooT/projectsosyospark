import { z } from 'zod';

export const moderationTargetTypeSchema = z.enum([
  'user',
  'post',
  'comment',
  'review',
  'group',
  'event',
  'organization_profile',
  'ad_campaign',
  'story',
  'showcase_item',
  'dm_message',
  'group_chat_message',
]);

export const moderationReportStatusSchema = z.enum(['open', 'reviewing', 'resolved', 'dismissed']);
export const moderationReasonCodeSchema = z.enum([
  'spam',
  'harassment',
  'hate_speech',
  'violence',
  'sexual_content',
  'fraud',
  'privacy',
  'illegal',
  'other',
]);
export const moderationResolutionCodeSchema = z.enum([
  'no_violation',
  'action_taken',
  'duplicate',
  'insufficient_context',
  'other',
]);

export const moderationSanctionTypeSchema = z.enum([
  'warning',
  'temporary_restriction',
  'suspension',
  'permanent_closure',
]);
export const moderationRestrictionScopeSchema = z.enum([
  'posting',
  'commenting',
  'group_creation',
  'event_creation',
  'organization_actions',
  'messaging',
  'showcase',
]);
export const moderationSanctionStatusSchema = z.enum(['active', 'expired', 'revoked']);
export const moderationAppealStatusSchema = z.enum(['pending', 'approved', 'rejected']);

export const moderationReasonsResponseSchema = z.object({
  reasons: z.array(z.object({ code: moderationReasonCodeSchema, labelKey: z.string() })),
});

export const createModerationReportSchema = z
  .object({
    targetType: moderationTargetTypeSchema,
    targetPublicId: z.string().uuid(),
    reasonCode: moderationReasonCodeSchema,
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const createEventDmReportSchema = z
  .object({
    reasonCode: moderationReasonCodeSchema,
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const eventDmReportEvidenceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('event_dm_peer'),
    conversationId: z.string().uuid(),
    eventId: z.string().uuid(),
  }),
  z.object({
    type: z.literal('event_dm_message'),
    messageText: z.string(),
    messageAuthorId: z.string().uuid(),
    conversationId: z.string().uuid(),
    eventId: z.string().uuid(),
    messageCreatedAt: z.string().datetime(),
  }),
]);

const messageReportEvidenceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('dm_message'),
    messageText: z.string(),
    messageAuthorId: z.string().uuid(),
    conversationId: z.string().uuid(),
    messageCreatedAt: z.string().datetime(),
  }),
  z.object({
    type: z.literal('group_chat_message'),
    messageText: z.string(),
    messageAuthorId: z.string().uuid(),
    groupId: z.string().uuid(),
    channelId: z.string().uuid(),
    messageCreatedAt: z.string().datetime(),
  }),
]);

const contentReportEvidenceSchema = z.object({
  type: z.enum(['post', 'comment']),
  body: z.string(),
  authorName: z.string().nullable(),
  createdAt: z.string().datetime(),
  source: z.enum(['snapshot', 'current']).default('snapshot'),
  images: z.array(z.object({ id: z.string().uuid(), url: z.string() })).default([]),
});

export const removeReportedMessageSchema = z
  .object({ resolutionNote: z.string().trim().min(1).max(2000) })
  .strict();

export const moderationReportSchema = z.object({
  publicId: z.string().uuid(),
  reporterUserId: z.string().uuid().optional(),
  targetType: moderationTargetTypeSchema,
  targetPublicId: z.string().uuid(),
  reasonCode: moderationReasonCodeSchema,
  description: z.string().nullable(),
  status: moderationReportStatusSchema,
  assignedAdminUserId: z.string().uuid().nullable(),
  resolutionCode: moderationResolutionCodeSchema.nullable(),
  resolutionNote: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
  targetSummary: z.string().nullable().optional(),
  reporterSummary: z.string().nullable().optional(),
  evidence: z
    .union([
      eventDmReportEvidenceSchema,
      messageReportEvidenceSchema,
      contentReportEvidenceSchema,
      z.object({
        type: z.literal('review'),
        body: z.string(),
        rating: z.number(),
        eventTitle: z.string(),
        businessName: z.string().nullable(),
        createdAt: z.string().datetime(),
      }),
    ])
    .nullable()
    .optional(),
});

export const moderationReportsResponseSchema = z.object({
  reports: z.array(moderationReportSchema),
  nextCursor: z.string().nullable(),
});
export const moderationReportResponseSchema = z.object({ report: moderationReportSchema });

export const assignModerationReportSchema = z.object({}).strict();
export const dismissModerationReportSchema = z
  .object({
    resolutionCode: moderationResolutionCodeSchema.default('no_violation'),
    resolutionNote: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();
export const moderationActionSchema = z.enum([
  'no_violation',
  'warn_user',
  'remove_post',
  'remove_comment',
  'remove_review',
  'remove_message',
  'remove_story',
  'remove_showcase_item',
  'suspend_group',
  'suspend_event',
  'suspend_organization',
  'suspend_ad',
]);
export type ModerationAction = z.infer<typeof moderationActionSchema>;
export const moderationActionsByTarget: Record<
  z.infer<typeof moderationTargetTypeSchema>,
  ModerationAction[]
> = {
  user: ['no_violation', 'warn_user'],
  post: ['no_violation', 'remove_post', 'warn_user'],
  comment: ['no_violation', 'remove_comment', 'warn_user'],
  review: ['no_violation', 'remove_review', 'warn_user'],
  dm_message: ['no_violation', 'remove_message', 'warn_user'],
  group_chat_message: ['no_violation', 'remove_message', 'warn_user'],
  story: ['no_violation', 'remove_story', 'warn_user'],
  showcase_item: ['no_violation', 'remove_showcase_item', 'warn_user'],
  group: ['no_violation', 'suspend_group', 'warn_user'],
  event: ['no_violation', 'suspend_event', 'warn_user'],
  organization_profile: ['no_violation', 'suspend_organization', 'warn_user'],
  ad_campaign: ['no_violation', 'suspend_ad', 'warn_user'],
};
export const resolveModerationReportSchema = z
  .object({
    action: moderationActionSchema,
    resolutionNote: z.string().trim().min(1).max(2000),
  })
  .strict();

export const createModerationSanctionSchema = z
  .object({
    targetUserPublicId: z.string().uuid(),
    sanctionType: moderationSanctionTypeSchema,
    restrictionScope: moderationRestrictionScopeSchema.nullable().optional(),
    reasonCode: moderationReasonCodeSchema,
    adminNote: z.string().trim().min(1).max(2000),
    startsAt: z.string().datetime().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    relatedReportPublicId: z.string().uuid().nullable().optional(),
  })
  .strict();

export const moderationSanctionSchema = z.object({
  publicId: z.string().uuid(),
  targetUserId: z.string().uuid(),
  sanctionType: moderationSanctionTypeSchema,
  restrictionScope: moderationRestrictionScopeSchema.nullable(),
  reasonCode: moderationReasonCodeSchema,
  adminNote: z.string(),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  status: moderationSanctionStatusSchema,
  issuedByUserId: z.string().uuid(),
  relatedReportPublicId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
});

export const moderationSanctionsResponseSchema = z.object({
  sanctions: z.array(moderationSanctionSchema),
  nextCursor: z.string().nullable(),
});
export const moderationSanctionResponseSchema = z.object({ sanction: moderationSanctionSchema });
export const revokeModerationSanctionSchema = z
  .object({ reason: z.string().trim().min(1).max(1000) })
  .strict();

export const createModerationAppealSchema = z
  .object({
    sanctionPublicId: z.string().uuid(),
    message: z.string().trim().min(10).max(2000),
  })
  .strict();
export const reviewModerationAppealSchema = z
  .object({
    reviewNote: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const moderationAppealSchema = z.object({
  publicId: z.string().uuid(),
  sanctionPublicId: z.string().uuid(),
  userId: z.string().uuid(),
  message: z.string(),
  status: moderationAppealStatusSchema,
  reviewedByUserId: z.string().uuid().nullable(),
  reviewNote: z.string().nullable(),
  createdAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable(),
});

export const moderationAppealsResponseSchema = z.object({
  appeals: z.array(moderationAppealSchema),
  nextCursor: z.string().nullable(),
});
export const moderationAppealResponseSchema = z.object({ appeal: moderationAppealSchema });

export const adminDashboardResponseSchema = z.object({
  queue: z
    .object({
      area: z.string(),
      eventAt: z.string().datetime().nullable(),
      hours: z.record(z.string(), z.number().nullable()),
    })
    .optional(),
  management: z
    .object({
      groupsNeedingInterestReview: z.number().int().nonnegative(),
      activeProvinceAssignments: z.number().int().nonnegative(),
      activeDistrictAssignments: z.number().int().nonnegative(),
      activeGroupRepresentatives: z.number().int().nonnegative(),
      recentManagementRequests: z.number().int().nonnegative(),
      recentFailedRequests: z.number().int().nonnegative(),
    })
    .optional(),
  summary: z.object({
    totalUsers: z.number().int().nonnegative(),
    activeUsers: z.number().int().nonnegative(),
    pendingOrganizations: z.number().int().nonnegative(),
    pendingGroups: z.number().int().nonnegative(),
    pendingEvents: z.number().int().nonnegative(),
    pendingAds: z.number().int().nonnegative(),
    openAuctions: z.number().int().nonnegative(),
    pendingEft: z.number().int().nonnegative(),
    pendingBusinesses: z.number().int().nonnegative(),
    pendingInstitutions: z.number().int().nonnegative(),
    pendingCommunityApplications: z.number().int().nonnegative(),
    pendingCampaigns: z.number().int().nonnegative(),
    pendingAppeals: z.number().int().nonnegative(),
    openReports: z.number().int().nonnegative(),
    activeSanctions: z.number().int().nonnegative(),
  }),
  recentAudit: z.array(
    z.object({
      publicId: z.string(),
      actorUserId: z.string().uuid().nullable(),
      action: z.string(),
      targetType: z.string(),
      targetPublicId: z.string().nullable(),
      createdAt: z.string().datetime(),
    }),
  ),
});

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(['active', 'suspended', 'disabled']).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const adminUserSchema = z.object({
  publicId: z.string().uuid(),
  firstName: z.string(),
  lastName: z.string(),
  username: z.string(),
  provinceId: z.string().uuid().nullable(),
  districtId: z.string().uuid().nullable(),
  accountStatus: z.enum(['active', 'suspended', 'disabled']),
  premium: z.object({ isPremium: z.boolean(), premiumExpiresAt: z.string().datetime().nullable() }),
  createdAt: z.string().datetime(),
  activeSanctions: z.array(moderationSanctionSchema),
  reportSummary: z.object({
    open: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
});
export const adminUsersResponseSchema = z.object({
  users: z.array(adminUserSchema),
  nextCursor: z.string().uuid().nullable(),
});
export const adminUserResponseSchema = z.object({ user: adminUserSchema });

export const auditLogQuerySchema = z.object({
  actorUserId: z.string().uuid().optional(),
  action: z.string().trim().max(120).optional(),
  targetPublicId: z.string().trim().max(120).optional(),
  cursor: z.string().min(1).max(512).optional(),
  actorRole: z.enum(['super_admin', 'province_admin', 'district_admin']).optional(),
  regionalOnly: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === true || value === 'true'))
    .optional(),
  provinceId: z.string().uuid().optional(),
  districtId: z.string().uuid().optional(),
  q: z.string().trim().max(120).optional(),
  targetType: z.string().trim().max(80).optional(),
  outcome: z.enum(['success', 'denied', 'error', 'started']).optional(),
  source: z.enum(['audit', 'finance', 'request']).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  includeReads: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === true || value === 'true'))
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const adminAuditLogResponseSchema = z.object({
  events: z.array(
    z.object({
      publicId: z.string(),
      actorUserId: z.string().uuid().nullable(),
      actorUsername: z.string().nullable().optional(),
      actorDisplayName: z.string().nullable().optional(),
      actorRole: z.string().nullable().optional(),
      provinceName: z.string().nullable().optional(),
      districtName: z.string().nullable().optional(),
      source: z.enum(['audit', 'finance', 'request']).optional(),
      action: z.string(),
      targetType: z.string(),
      targetPublicId: z.string().nullable(),
      metadata: z.record(z.string(), z.unknown()),
      createdAt: z.string().datetime(),
    }),
  ),
  nextCursor: z.string().nullable(),
  summary: z
    .object({
      total: z.number().int().nonnegative(),
      success: z.number().int().nonnegative(),
      denied: z.number().int().nonnegative(),
      error: z.number().int().nonnegative(),
      started: z.number().int().nonnegative(),
    })
    .optional(),
});

export const suspiciousUploadsQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const suspiciousUploadsResponseSchema = z.object({
  events: z.array(
    z.object({
      publicId: z.string().uuid(),
      userId: z.string().uuid().nullable(),
      username: z.string().nullable(),
      displayName: z.string().nullable(),
      outcome: z.string(),
      filename: z.string().nullable(),
      declaredMimeType: z.string().nullable(),
      surface: z.string().nullable(),
      reason: z.string().nullable(),
      sizeBytes: z.number().int().nonnegative().nullable(),
      correlationId: z.string(),
      createdAt: z.string().datetime(),
    }),
  ),
  nextCursor: z.string().uuid().nullable(),
});

export type CreateModerationReport = z.infer<typeof createModerationReportSchema>;
export type CreateEventDmReport = z.infer<typeof createEventDmReportSchema>;
export type CreateModerationSanction = z.infer<typeof createModerationSanctionSchema>;
export type CreateModerationAppeal = z.infer<typeof createModerationAppealSchema>;
export type ModerationRestrictionScope = z.infer<typeof moderationRestrictionScopeSchema>;
