import { businessPointSchema } from './live-map.js';
import { businessHandleSchema } from './username.js';
import { z } from 'zod';
import { partialObject } from './partial.js';
import { businessFacilitiesSchema } from './business-profile.js';

export const ORGANIZATION_NAME_MAX_LENGTH = 160;
export const ORGANIZATION_DESCRIPTION_MAX_LENGTH = 2000;
export const ORGANIZATION_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const organizationTypeSchema = z.enum([
  'business',
  'municipality',
  'university',
  'institution',
]);

export const organizationStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'active',
  'rejected',
  'changes_requested',
  'suspended',
  'closed',
]);

export const organizationDocumentTypeSchema = z.enum([
  'tax_certificate',
  'official_authorization',
  'registration_document',
  'other',
]);

export const organizationDocumentStatusSchema = z.enum([
  'pending',
  'accepted',
  'rejected',
  'superseded',
]);

export const organizationMembershipRoleSchema = z.enum(['owner', 'admin', 'staff']);

/** Optional target for existing cover/gallery endpoints; omission preserves the primary profile. */
export const organizationProfileTargetQuerySchema = z
  .object({
    profilePublicId: z.string().uuid().optional(),
  })
  .strict();

export const organizationMembershipStatusSchema = z.enum([
  'pending',
  'active',
  'rejected',
  'revoked',
]);

export const organizationsCursorQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
  type: organizationTypeSchema.optional(),
});

const publicContactSchema = z.object({
  addressText: z.string().trim().max(500).optional(),
  publicPhone: z.string().trim().max(40).optional(),
  publicEmail: z.string().trim().email().max(320).optional(),
  websiteUrl: z.string().trim().url().max(500).optional(),
});

export const createOrganizationRequestSchema = z
  .object({
    type: organizationTypeSchema,
    mapLocation: businessPointSchema.optional(),
    businessHandle: businessHandleSchema.optional(),
    legalName: z.string().trim().min(2).max(ORGANIZATION_NAME_MAX_LENGTH),
    registrationNumber: z.string().trim().min(2).max(80).optional(),
    taxNumber: z.string().trim().min(4).max(64).optional(),
    displayName: z.string().trim().min(2).max(ORGANIZATION_NAME_MAX_LENGTH),
    description: z.string().trim().max(ORGANIZATION_DESCRIPTION_MAX_LENGTH).optional(),
    provinceId: z.string().uuid(),
    districtId: z.string().uuid(),
    ...publicContactSchema.shape,
  })
  .strict()
  .refine((v) => (v.type === 'business') === !!v.mapLocation, {
    path: ['mapLocation'],
    message: 'MAP_LOCATION_REQUIRED',
  });

export const updateOrganizationRequestSchema = z
  .object({
    legalName: z.string().trim().min(2).max(ORGANIZATION_NAME_MAX_LENGTH).optional(),
    registrationNumber: z.string().trim().min(2).max(80).optional(),
    taxNumber: z.string().trim().min(4).max(64).optional(),
  })
  .strict();

const profileFields = z
  .object({
    displayName: z.string().trim().min(2).max(ORGANIZATION_NAME_MAX_LENGTH),
    description: z.string().trim().max(ORGANIZATION_DESCRIPTION_MAX_LENGTH).optional(),
    provinceId: z.string().uuid(),
    districtId: z.string().uuid(),
    ...publicContactSchema.shape,
  })
  .strict();

export const createOrganizationProfileRequestSchema = profileFields.extend({
  mapLocation: businessPointSchema.optional(),
});
export const updateOrganizationProfileRequestSchema = partialObject(profileFields)
  .extend({
    businessHandle: businessHandleSchema.optional(),
    description: z.string().trim().max(ORGANIZATION_DESCRIPTION_MAX_LENGTH).nullable().optional(),
    addressText: publicContactSchema.shape.addressText.unwrap().nullable().optional(),
    publicPhone: publicContactSchema.shape.publicPhone.unwrap().nullable().optional(),
    publicEmail: publicContactSchema.shape.publicEmail.unwrap().nullable().optional(),
    websiteUrl: publicContactSchema.shape.websiteUrl.unwrap().nullable().optional(),
  })
  .strict();

export const uploadOrganizationDocumentRequestSchema = z
  .object({
    profilePublicId: z.string().uuid().optional(),
    documentType: organizationDocumentTypeSchema,
  })
  .strict();

export const organizationDecisionRequestSchema = z
  .object({
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export const createOrganizationInvitationRequestSchema = z
  .object({
    profilePublicId: z.string().uuid().optional(),
    email: z.string().trim().email().max(320),
    role: organizationMembershipRoleSchema.exclude(['owner']),
  })
  .strict();

export const acceptOrganizationInvitationRequestSchema = z
  .object({
    token: z.string().min(32).max(256),
  })
  .strict();

export const updateOrganizationMemberRoleRequestSchema = z
  .object({
    role: organizationMembershipRoleSchema.exclude(['owner']),
  })
  .strict();

export const publicOrganizationProfileSchema = z.object({
  publicId: z.string().uuid(),
  organizationPublicId: z.string().uuid(),
  slug: z.string(),
  type: organizationTypeSchema,
  displayName: z.string(),
  description: z.string().nullable(),
  addressText: z.string().nullable(),
  publicPhone: z.string().nullable(),
  publicEmail: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  logoUrl: z.string().nullable().default(null),
  coverUrl: z.string().nullable().default(null),
  verified: z.boolean().default(false),
  openingHours: z
    .object({
      days: z.array(
        z.object({
          weekday: z.number().int().min(1).max(7),
          closed: z.boolean(),
          open: z.string().nullable(),
          close: z.string().nullable(),
        }),
      ),
    })
    .nullable()
    .default(null),
  amenities: z
    .array(
      z.object({
        slug: z.string(),
        nameKey: z.string(),
      }),
    )
    .default([]),
  facilities: businessFacilitiesSchema.nullable().default(null),
  viewerCanManage: z.boolean().default(false),
  province: z.object({ id: z.string().uuid(), name: z.string(), slug: z.string() }),
  district: z.object({ id: z.string().uuid(), name: z.string(), slug: z.string() }),
  followerCount: z.number().int().nonnegative(),
  followedByViewer: z.boolean(),
  status: z.literal('active'),
});

export const organizationProfileManageSchema = publicOrganizationProfileSchema
  .omit({ status: true })
  .extend({
    status: organizationStatusSchema,
    rejectionReason: z.string().nullable(),
    submittedAt: z.string().datetime().nullable(),
    approvedAt: z.string().datetime().nullable(),
    viewerRole: organizationMembershipRoleSchema.nullable(),
  });

export const organizationManageSchema = z.object({
  publicId: z.string().uuid(),
  type: organizationTypeSchema,
  legalName: z.string(),
  registrationNumber: z.string().nullable(),
  status: organizationStatusSchema,
  rejectionReason: z.string().nullable(),
  submittedAt: z.string().datetime().nullable(),
  approvedAt: z.string().datetime().nullable(),
  decidedAt: z.string().datetime().nullable().optional(),
  profiles: z.array(organizationProfileManageSchema),
});

export const organizationDocumentSchema = z.object({
  publicId: z.string().uuid(),
  profilePublicId: z.string().uuid().nullable(),
  documentType: organizationDocumentTypeSchema,
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  sizeBytes: z.number().int().positive(),
  sha256: z.string(),
  status: organizationDocumentStatusSchema,
  reviewedAt: z.string().datetime().nullable(),
  rejectionReason: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const organizationMemberSchema = z.object({
  username: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  role: organizationMembershipRoleSchema,
  status: organizationMembershipStatusSchema,
  profilePublicId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
});

export const organizationInvitationSchema = z.object({
  publicId: z.string().uuid(),
  email: z.string(),
  role: organizationMembershipRoleSchema,
  profilePublicId: z.string().uuid().nullable(),
  expiresAt: z.string().datetime(),
  acceptedAt: z.string().datetime().nullable(),
  revokedAt: z.string().datetime().nullable(),
  developmentAcceptUrl: z.string().nullable(),
});

export const organizationsResponseSchema = z.object({
  organizations: z.array(publicOrganizationProfileSchema),
  nextCursor: z.string().uuid().nullable(),
});

export const organizationProfileResponseSchema = z.object({
  organization: publicOrganizationProfileSchema,
});

/** Girişsiz ziyaretçiler için salt-okunur işletme/kuruluş önizlemesi (SEO). */
export const publicOrganizationPreviewSchema = z.object({
  publicId: z.string().uuid(),
  organizationPublicId: z.string().uuid(),
  slug: z.string(),
  type: organizationTypeSchema,
  displayName: z.string(),
  description: z.string().nullable(),
  addressText: z.string().nullable(),
  publicPhone: z.string().nullable(),
  publicEmail: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  logoUrl: z.string().nullable(),
  coverUrl: z.string().nullable(),
  verified: z.boolean(),
  provinceName: z.string(),
  provinceSlug: z.string(),
  districtName: z.string(),
  districtSlug: z.string(),
  followerCount: z.number().int().nonnegative(),
});
export const publicOrganizationPreviewResponseSchema = z.object({
  organization: publicOrganizationPreviewSchema,
});
export type PublicOrganizationPreview = z.infer<typeof publicOrganizationPreviewSchema>;

export const organizationManageResponseSchema = z.object({
  organization: organizationManageSchema,
});
export const organizationMineResponseSchema = z.object({
  organizations: z.array(organizationManageSchema),
  nextCursor: z.string().uuid().nullable(),
});
export const organizationDocumentsResponseSchema = z.object({
  documents: z.array(organizationDocumentSchema),
});
export const organizationDocumentResponseSchema = z.object({
  document: organizationDocumentSchema,
});
export const organizationMembersResponseSchema = z.object({
  members: z.array(organizationMemberSchema),
});
export const organizationInvitationsResponseSchema = z.object({
  invitations: z.array(organizationInvitationSchema),
});
export const organizationOkResponseSchema = z.object({ ok: z.literal(true) });

export type OrganizationType = z.infer<typeof organizationTypeSchema>;
export type OrganizationStatus = z.infer<typeof organizationStatusSchema>;
export type OrganizationDocumentType = z.infer<typeof organizationDocumentTypeSchema>;
export type OrganizationDocumentStatus = z.infer<typeof organizationDocumentStatusSchema>;
export type OrganizationMembershipRole = z.infer<typeof organizationMembershipRoleSchema>;
export type CreateOrganizationRequest = z.infer<typeof createOrganizationRequestSchema>;
export type UpdateOrganizationRequest = z.infer<typeof updateOrganizationRequestSchema>;
export type CreateOrganizationProfileRequest = z.infer<
  typeof createOrganizationProfileRequestSchema
>;
export type UpdateOrganizationProfileRequest = z.infer<
  typeof updateOrganizationProfileRequestSchema
>;
export type UploadOrganizationDocumentRequest = z.infer<
  typeof uploadOrganizationDocumentRequestSchema
>;
export type OrganizationDecisionRequest = z.infer<typeof organizationDecisionRequestSchema>;
export type CreateOrganizationInvitationRequest = z.infer<
  typeof createOrganizationInvitationRequestSchema
>;
export type AcceptOrganizationInvitationRequest = z.infer<
  typeof acceptOrganizationInvitationRequestSchema
>;
export type UpdateOrganizationMemberRoleRequest = z.infer<
  typeof updateOrganizationMemberRoleRequestSchema
>;
export type PublicOrganizationProfile = z.infer<typeof publicOrganizationProfileSchema>;
export type OrganizationManage = z.infer<typeof organizationManageSchema>;
export type OrganizationDocument = z.infer<typeof organizationDocumentSchema>;
export type OrganizationMember = z.infer<typeof organizationMemberSchema>;
export type OrganizationInvitation = z.infer<typeof organizationInvitationSchema>;
export type OrganizationsCursorQuery = z.infer<typeof organizationsCursorQuerySchema>;
