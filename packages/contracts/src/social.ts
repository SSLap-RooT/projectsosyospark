import { z } from 'zod';
import { userBadgeSchema } from './badges.js';

export const socialCursorQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const friendshipStatusSchema = z.enum([
  'self',
  'none',
  'friends',
  'incoming_request',
  'outgoing_request',
  'blocked_by_viewer',
  'blocked_viewer',
]);

export const friendRequestStatusSchema = z.enum(['pending', 'accepted', 'rejected', 'cancelled']);

export const friendListVisibilitySchema = z.enum(['public', 'friends', 'private']);

export const personSocialContextSchema = z.object({
  mutualFriendsCount: z.number().int().nonnegative(),
  sharedGroupsCount: z.number().int().nonnegative(),
  sharedEventsCount: z.number().int().nonnegative(),
  sharedEventTitle: z.string().nullable(),
});

export const publicUserProfileSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  bio: z.string().nullable(),
  coverUrl: z.string().nullable().optional(),
  avatar: z.object({
    kind: z.literal('placeholder'),
    initials: z.string().min(1).max(2),
    avatarKey: z.string().nullable(),
    avatarUrl: z.string().nullable(),
  }),
  memberSince: z.string().datetime(),
  location: z
    .object({
      provinceSlug: z.string(),
      provinceName: z.string(),
      districtSlug: z.string(),
      districtName: z.string(),
    })
    .nullable(),
  friendshipStatus: friendshipStatusSchema,
  outgoingRequestPublicId: z.string().uuid().nullable().default(null),
  incomingRequestPublicId: z.string().uuid().nullable().default(null),
  viewer: z.object({
    blockedByViewer: z.boolean(),
    blocksViewer: z.boolean(),
    mutedByViewer: z.boolean(),
  }),
  friendCount: z.number().int().nonnegative().nullable(),
  socialContext: personSocialContextSchema.nullable(),
  badges: z.array(userBadgeSchema),
  interests: z
    .array(
      z.object({
        publicId: z.string().uuid(),
        name: z.string(),
        slug: z.string(),
      }),
    )
    .default([]),
});

/**
 * Girişsiz ziyaretçiler için salt-okunur profil önizlemesi (SEO).
 * Viewer'a bağlı alanlar (arkadaşlık durumu, engel, sosyal bağlam) dışarıda kalır.
 */
export const publicProfilePreviewSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  bio: z.string().nullable(),
  coverUrl: z.string().nullable(),
  avatar: z.object({
    kind: z.literal('placeholder'),
    initials: z.string().min(1).max(2),
    avatarKey: z.string().nullable(),
    avatarUrl: z.string().nullable(),
  }),
  memberSince: z.string().datetime(),
  location: z
    .object({
      provinceSlug: z.string(),
      provinceName: z.string(),
      districtSlug: z.string(),
      districtName: z.string(),
    })
    .nullable(),
  friendCount: z.number().int().nonnegative().nullable(),
  badges: z.array(userBadgeSchema),
  interests: z.array(
    z.object({
      publicId: z.string().uuid(),
      name: z.string(),
      slug: z.string(),
    }),
  ),
});

export const publicProfilePreviewResponseSchema = z.object({
  profile: publicProfilePreviewSchema,
});

export type PublicProfilePreview = z.infer<typeof publicProfilePreviewSchema>;

export const userSummarySchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatar: z.object({
    kind: z.literal('placeholder'),
    initials: z.string().min(1).max(2),
    avatarKey: z.string().nullable(),
    avatarUrl: z.string().nullable(),
  }),
  location: z
    .object({
      provinceName: z.string(),
      districtName: z.string(),
    })
    .nullable(),
  socialContext: personSocialContextSchema.optional(),
});

export const friendRequestSchema = z.object({
  publicId: z.string().uuid(),
  status: friendRequestStatusSchema,
  createdAt: z.string().datetime(),
  respondedAt: z.string().datetime().nullable(),
  requester: userSummarySchema,
  recipient: userSummarySchema,
});

export const getPublicUserProfileResponseSchema = z.object({
  user: publicUserProfileSchema,
});

export const friendRequestResponseSchema = z.object({
  request: friendRequestSchema.nullable(),
});

export const friendRequestsResponseSchema = z.object({
  requests: z.array(friendRequestSchema),
  nextCursor: z.string().nullable(),
});

export const friendsResponseSchema = z.object({
  friends: z.array(userSummarySchema),
  nextCursor: z.string().nullable(),
});

export const socialOkResponseSchema = z.object({
  ok: z.literal(true),
});

export const peopleDiscoverFilterSchema = z.enum([
  'nearby',
  'same_district',
  'surrounding',
  'same_province',
  'event_coattendees',
]);

export const peopleDiscoverQuerySchema = socialCursorQuerySchema.extend({
  filter: peopleDiscoverFilterSchema.default('nearby'),
});

export const socialCompatibilityLevelSchema = z.enum([
  'very_compatible',
  'compatible',
  'some_common_points',
]);

export const socialCompatibilitySchema = z.object({
  level: socialCompatibilityLevelSchema,
  commonInterests: z.array(z.string().min(1).max(120)).max(3),
});

export const discoveredPersonSchema = userSummarySchema.extend({
  sharedEvent: z
    .object({
      slug: z.string(),
      title: z.string(),
    })
    .nullable()
    .optional(),
  friendshipStatus: friendshipStatusSchema.optional(),
  incomingRequestPublicId: z.string().uuid().nullable().optional(),
  outgoingRequestPublicId: z.string().uuid().nullable().optional(),
  compatibility: socialCompatibilitySchema.nullable().default(null),
});

export const peopleDiscoverResponseSchema = z.object({
  people: z.array(discoveredPersonSchema),
  nextCursor: z.string().nullable(),
});

export const profileGroupsResponseSchema = z.object({
  groups: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      memberCount: z.number().int().nonnegative(),
    }),
  ),
});

export const profileEventsResponseSchema = z.object({
  events: z.array(
    z.object({
      slug: z.string(),
      title: z.string(),
      startsAt: z.string().datetime(),
      attendanceLevel: z.enum(['none', 'self_present', 'verified']).default('none'),
    }),
  ),
});

export type SocialCursorQuery = z.infer<typeof socialCursorQuerySchema>;
export type FriendshipStatus = z.infer<typeof friendshipStatusSchema>;
export type FriendListVisibility = z.infer<typeof friendListVisibilitySchema>;
export type PublicUserProfile = z.infer<typeof publicUserProfileSchema>;
export type UserSummary = z.infer<typeof userSummarySchema>;
export type FriendRequest = z.infer<typeof friendRequestSchema>;
export type FriendRequestsResponse = z.infer<typeof friendRequestsResponseSchema>;
export type FriendsResponse = z.infer<typeof friendsResponseSchema>;
export type PeopleDiscoverFilter = z.infer<typeof peopleDiscoverFilterSchema>;
export type PeopleDiscoverQuery = z.infer<typeof peopleDiscoverQuerySchema>;
export type DiscoveredPerson = z.infer<typeof discoveredPersonSchema>;
export type PersonSocialContext = z.infer<typeof personSocialContextSchema>;
export type SocialCompatibility = z.infer<typeof socialCompatibilitySchema>;
export type SocialCompatibilityLevel = z.infer<typeof socialCompatibilityLevelSchema>;
