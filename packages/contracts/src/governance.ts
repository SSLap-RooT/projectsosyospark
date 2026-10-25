import { z } from 'zod';

export const communityRoleSchema = z.enum([
  'group_representative',
  'district_representative',
  'province_representative',
]);

export const communityApplicationStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'withdrawn',
]);

export const communityApplicationSchema = z.object({
  publicId: z.string().uuid(),
  role: communityRoleSchema,
  status: communityApplicationStatusSchema,
  statement: z.string(),
  experience: z.string().nullable(),
  group: z
    .object({
      publicId: z.string().uuid(),
      slug: z.string(),
      name: z.string(),
    })
    .nullable(),
  province: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      slug: z.string(),
    })
    .nullable(),
  district: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      slug: z.string(),
    })
    .nullable(),
  reviewReason: z.string().nullable(),
  createdAt: z.string().datetime(),
  decidedAt: z.string().datetime().nullable(),
  applicant: z.object({
    userId: z.string().uuid(),
    username: z.string(),
    displayName: z.string(),
    avatarKey: z.string().nullable(),
    accountStatus: z.enum(['active', 'suspended', 'disabled']),
    provinceName: z.string().nullable(),
    districtName: z.string().nullable(),
  }),
});

export const communityAssignmentSchema = z.object({
  publicId: z.string().uuid(),
  role: communityRoleSchema,
  group: z
    .object({
      publicId: z.string().uuid(),
      slug: z.string(),
      name: z.string(),
    })
    .nullable(),
  province: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      slug: z.string(),
    })
    .nullable(),
  district: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      slug: z.string(),
    })
    .nullable(),
  createdAt: z.string().datetime(),
  source: z.enum(['community', 'platform']).optional(),
  active: z.boolean().optional(),
  revokedAt: z.string().datetime().nullable().optional(),
  groupRoleManaged: z.boolean().nullable().optional(),
  user: z
    .object({
      userId: z.string().uuid(),
      username: z.string(),
      displayName: z.string(),
      accountStatus: z.string(),
    })
    .optional(),
});

export const groupSpokespersonSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatarKey: z.string().nullable(),
  role: z.literal('group_representative'),
});

export const createCommunityApplicationRequestSchema = z
  .object({
    role: communityRoleSchema,
    groupSlug: z.string().min(1).max(140).optional(),
    provinceId: z.string().uuid().optional(),
    districtId: z.string().uuid().optional(),
    statement: z.string().trim().min(20).max(2000),
    experience: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.role === 'group_representative' && !value.groupSlug) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['groupSlug'],
        message: 'COMMUNITY_GROUP_REQUIRED',
      });
    }
    if (value.role === 'province_representative' && !value.provinceId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['provinceId'],
        message: 'COMMUNITY_PROVINCE_REQUIRED',
      });
    }
    if (value.role === 'district_representative' && (!value.provinceId || !value.districtId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['districtId'],
        message: 'COMMUNITY_DISTRICT_REQUIRED',
      });
    }
    if (value.role !== 'group_representative' && value.groupSlug) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['groupSlug'],
        message: 'COMMUNITY_GROUP_NOT_ALLOWED',
      });
    }
  });

export const communityApplicationDecisionRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();

export const adminAssignCommunityRoleRequestSchema = z
  .object({
    userId: z.string().uuid(),
    role: communityRoleSchema,
    groupSlug: z.string().min(1).max(140).optional(),
    provinceId: z.string().uuid().optional(),
    districtId: z.string().uuid().optional(),
    reason: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.role === 'group_representative' && !value.groupSlug) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['groupSlug'],
        message: 'COMMUNITY_GROUP_REQUIRED',
      });
    }
    if (value.role === 'province_representative' && !value.provinceId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['provinceId'],
        message: 'COMMUNITY_PROVINCE_REQUIRED',
      });
    }
    if (value.role === 'district_representative' && (!value.provinceId || !value.districtId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['districtId'],
        message: 'COMMUNITY_DISTRICT_REQUIRED',
      });
    }
  });

export const communityApplicationsQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  role: communityRoleSchema.optional(),
  status: communityApplicationStatusSchema.optional(),
});

export const communityApplicationResponseSchema = z.object({
  application: communityApplicationSchema,
});
export const communityApplicationsResponseSchema = z.object({
  applications: z.array(communityApplicationSchema),
  nextCursor: z.string().uuid().nullable(),
});
export const communityAssignmentsResponseSchema = z.object({
  assignments: z.array(communityAssignmentSchema),
  nextCursor: z.string().nullable().optional(),
});
export const communityAssignmentsQuerySchema = z.object({
  role: communityRoleSchema.optional(),
  q: z.string().trim().max(120).optional(),
  includeRevoked: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .optional()
    .transform((value) => value === true || value === 'true'),
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const revokeCommunityAssignmentSchema = z
  .object({
    reason: z.string().trim().min(3).max(1000),
    source: z.enum(['community', 'platform']).default('community'),
    removeGroupManagement: z.boolean().optional(),
  })
  .strict();
export const communityOkResponseSchema = z.object({ ok: z.literal(true) });

export type CommunityRole = z.infer<typeof communityRoleSchema>;
export type CommunityApplicationStatus = z.infer<typeof communityApplicationStatusSchema>;
export type CommunityApplication = z.infer<typeof communityApplicationSchema>;
export type CommunityAssignment = z.infer<typeof communityAssignmentSchema>;
export type GroupSpokesperson = z.infer<typeof groupSpokespersonSchema>;
export type CreateCommunityApplicationRequest = z.infer<
  typeof createCommunityApplicationRequestSchema
>;
export type CommunityApplicationDecisionRequest = z.infer<
  typeof communityApplicationDecisionRequestSchema
>;
export type AdminAssignCommunityRoleRequest = z.infer<typeof adminAssignCommunityRoleRequestSchema>;
export type CommunityApplicationsQuery = z.infer<typeof communityApplicationsQuerySchema>;
