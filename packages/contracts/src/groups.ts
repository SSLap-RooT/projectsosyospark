import { z } from 'zod';
import { partialObject } from './partial.js';
import { eventStatusSchema } from './events.js';
import {
  POST_BODY_MAX_LENGTH,
  POST_MEDIA_MAX_ITEMS,
  feedResponseSchema,
  postScopeSchema,
} from './posts.js';

export const GROUP_NAME_MAX_LENGTH = 120;
export const GROUP_DESCRIPTION_MAX_LENGTH = 1000;

export const groupScopeSchema = z.enum(['province', 'district']);
export const groupStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'active',
  'rejected',
  'changes_requested',
  'suspended',
  'archived',
]);
export const groupMembershipRoleSchema = z.enum(['owner', 'admin', 'moderator', 'member']);
export const groupMembershipStatusSchema = z.enum(['active', 'removed', 'left', 'banned']);
export const groupMemberFilterSchema = z.enum(['all', 'admins', 'moderators', 'members', 'banned']);

export const groupCategorySchema = z.object({
  slug: z.string(),
  nameKey: z.string(),
});

export const groupSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  category: groupCategorySchema,
  interestCategoryPublicId: z.string().uuid().nullable().optional(),
  interestReviewRequired: z.boolean().optional(),
  interests: z
    .array(
      z.object({
        publicId: z.string().uuid(),
        slug: z.string(),
        name: z.string(),
        adminAssigned: z.boolean().optional(),
      }),
    )
    .optional(),
  scope: groupScopeSchema,
  status: groupStatusSchema,
  provinceId: z.string().uuid(),
  districtId: z.string().uuid().nullable(),
  memberCount: z.number().int().nonnegative(),
  postCount: z.number().int().nonnegative(),
  avatarUrl: z.string().nullable().default(null),
  coverUrl: z.string().nullable().default(null),
  rejectionReason: z.string().nullable(),
  submittedAt: z.string().datetime().nullable(),
  approvedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  viewerMembership: z
    .object({
      role: groupMembershipRoleSchema,
      status: groupMembershipStatusSchema,
    })
    .nullable(),
  viewerCanEdit: z.boolean(),
  viewerCanManage: z.boolean(),
  viewerCanManageMembers: z.boolean(),
  viewerCanModeratePosts: z.boolean(),
  viewerCanSubmit: z.boolean(),
  friendsInGroupCount: z.number().int().nonnegative().default(0),
  spokespersons: z
    .array(
      z.object({
        username: z.string(),
        displayName: z.string(),
        avatarKey: z.string().nullable(),
        role: z.literal('group_representative'),
      }),
    )
    .default([]),
});

export const groupMemberSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatarKey: z.string().nullable(),
  avatarUrl: z.string().nullable().default(null),
  role: groupMembershipRoleSchema,
  status: groupMembershipStatusSchema,
  joinedAt: z.string().datetime(),
});

export const groupsCursorQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
  category: z.string().min(1).max(80).optional(),
  recommended: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === true || value === 'true'))
    .optional(),
});

export const groupMembersQuerySchema = groupsCursorQuerySchema.extend({
  filter: groupMemberFilterSchema.optional(),
  q: z.string().trim().min(1).max(80).optional(),
});

export const createGroupRequestSchema = z
  .object({
    name: z.string().trim().min(3).max(GROUP_NAME_MAX_LENGTH),
    description: z.string().trim().min(10).max(GROUP_DESCRIPTION_MAX_LENGTH),
    categorySlug: z.string().min(1).max(80).optional(),
    interestCategoryPublicId: z.string().uuid(),
    interestPublicIds: z.array(z.string().uuid()).length(1),
    scope: groupScopeSchema,
  })
  .strict();

export const updateGroupRequestSchema = partialObject(createGroupRequestSchema).strict();

// Platform management must not move a resource or change its owner/roles.
export const adminGroupUpdateSchema = updateGroupRequestSchema
  .pick({
    name: true,
    description: true,
    categorySlug: true,
    interestCategoryPublicId: true,
    interestPublicIds: true,
  })
  .extend({ newsInterestPublicId: z.string().uuid().nullable().optional() })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'EMPTY_UPDATE');
export const adminGroupsQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
  status: groupStatusSchema.optional(),
  reviewRequired: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === true || value === 'true'))
    .optional(),
});
export const adminGroupRemoveSchema = z
  .object({ reason: z.string().trim().min(1).max(1000) })
  .strict();
export const adminGroupReactivateSchema = adminGroupRemoveSchema;
export type AdminGroupUpdate = z.infer<typeof adminGroupUpdateSchema>;
export type AdminGroupsQuery = z.infer<typeof adminGroupsQuerySchema>;

export const groupDecisionRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(GROUP_DESCRIPTION_MAX_LENGTH).optional(),
  })
  .strict();

export const updateGroupMemberRoleRequestSchema = z
  .object({
    role: groupMembershipRoleSchema.exclude(['owner']),
  })
  .strict();

export const banGroupMemberRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(GROUP_DESCRIPTION_MAX_LENGTH).optional(),
    expiresAt: z.string().datetime().optional(),
  })
  .strict();

export const groupModerationReasonRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(GROUP_DESCRIPTION_MAX_LENGTH).optional(),
  })
  .strict();

export const groupBanSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  reason: z.string().nullable(),
  bannedAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  bannedByUsername: z.string(),
});

export const groupManagedCommentSchema = z.object({
  publicId: z.string().uuid(),
  postPublicId: z.string().uuid(),
  body: z.string().nullable(),
  authorUsername: z.string(),
  authorDisplayName: z.string(),
  createdAt: z.string().datetime(),
});

export const groupManagedEventSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  status: eventStatusSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export const groupModerationActionSchema = z.object({
  action: z.string(),
  actorUsername: z.string(),
  targetType: z.string(),
  targetRef: z.string().nullable(),
  reason: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const groupModerationReportSchema = z.object({
  publicId: z.string().uuid(),
  targetType: z.string(),
  targetPublicId: z.string(),
  reasonCode: z.string(),
  status: z.string(),
  createdAt: z.string().datetime(),
});

export const groupResponseSchema = z.object({ group: groupSchema });

/** Girişsiz ziyaretçiler için salt-okunur grup önizlemesi (SEO). */
export const publicGroupPreviewSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  categorySlug: z.string(),
  categoryNameKey: z.string(),
  scope: groupScopeSchema,
  provinceName: z.string(),
  districtName: z.string().nullable(),
  memberCount: z.number().int().nonnegative(),
  postCount: z.number().int().nonnegative(),
  avatarUrl: z.string().nullable(),
  coverUrl: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export const publicGroupPreviewResponseSchema = z.object({
  group: publicGroupPreviewSchema,
});
export type PublicGroupPreview = z.infer<typeof publicGroupPreviewSchema>;
export const groupsResponseSchema = z.object({
  groups: z.array(groupSchema),
  nextCursor: z.string().nullable(),
});
export const groupMembersResponseSchema = z.object({
  members: z.array(groupMemberSchema),
  nextCursor: z.string().nullable(),
});
export const groupBansResponseSchema = z.object({
  bans: z.array(groupBanSchema),
});
export const groupManagedCommentsResponseSchema = z.object({
  comments: z.array(groupManagedCommentSchema),
  nextCursor: z.string().nullable(),
});
export const groupManagedEventsResponseSchema = z.object({
  events: z.array(groupManagedEventSchema),
});
export const groupModerationResponseSchema = z.object({
  reports: z.array(groupModerationReportSchema),
  bans: z.array(groupBanSchema),
  actions: z.array(groupModerationActionSchema),
});
export const groupCategoriesResponseSchema = z.object({
  categories: z.array(groupCategorySchema),
});
export const adminGroupCategorySchema = groupCategorySchema.extend({
  active: z.boolean(),
  position: z.number().int(),
});
export const adminGroupCategoriesResponseSchema = z.object({
  categories: z.array(adminGroupCategorySchema),
});
export const createGroupCategoryRequestSchema = z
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
export const updateGroupCategoryRequestSchema = z
  .object({
    nameKey: z.string().trim().min(2).max(120).optional(),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(1000).optional(),
  })
  .strict();
export const groupOkResponseSchema = z.object({ ok: z.literal(true) });
export const groupPostsResponseSchema = feedResponseSchema;
export const createGroupPostRequestSchema = z
  .object({
    scope: postScopeSchema,
    body: z.string().trim().max(POST_BODY_MAX_LENGTH).nullable().optional(),
    mediaTokens: z.array(z.string().uuid()).max(POST_MEDIA_MAX_ITEMS).default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    const hasBody = typeof value.body === 'string' && value.body.trim().length > 0;
    if (!hasBody && value.mediaTokens.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: 'POST_CONTENT_REQUIRED',
      });
    }
  });

export type GroupScope = z.infer<typeof groupScopeSchema>;
export type GroupStatus = z.infer<typeof groupStatusSchema>;
export type GroupMembershipRole = z.infer<typeof groupMembershipRoleSchema>;
export type GroupMembershipStatus = z.infer<typeof groupMembershipStatusSchema>;
export type GroupCategory = z.infer<typeof groupCategorySchema>;
export type Group = z.infer<typeof groupSchema>;
export type GroupMember = z.infer<typeof groupMemberSchema>;
export type GroupMemberFilter = z.infer<typeof groupMemberFilterSchema>;
export type GroupsCursorQuery = z.infer<typeof groupsCursorQuerySchema>;
export type GroupMembersQuery = z.infer<typeof groupMembersQuerySchema>;
export type CreateGroupRequest = z.infer<typeof createGroupRequestSchema>;
export type UpdateGroupRequest = z.infer<typeof updateGroupRequestSchema>;
export type GroupDecisionRequest = z.infer<typeof groupDecisionRequestSchema>;
export type UpdateGroupMemberRoleRequest = z.infer<typeof updateGroupMemberRoleRequestSchema>;
export type BanGroupMemberRequest = z.infer<typeof banGroupMemberRequestSchema>;
export type GroupModerationReasonRequest = z.infer<typeof groupModerationReasonRequestSchema>;
export type GroupBan = z.infer<typeof groupBanSchema>;
export type GroupManagedComment = z.infer<typeof groupManagedCommentSchema>;
export type GroupManagedEvent = z.infer<typeof groupManagedEventSchema>;
export type GroupModerationAction = z.infer<typeof groupModerationActionSchema>;
export type CreateGroupPostRequest = z.infer<typeof createGroupPostRequestSchema>;
export type CreateGroupCategoryRequest = z.infer<typeof createGroupCategoryRequestSchema>;
export type UpdateGroupCategoryRequest = z.infer<typeof updateGroupCategoryRequestSchema>;
