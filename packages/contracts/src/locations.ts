import { z } from 'zod';

export const locationErrorCodes = [
  'LOCATION_REQUIRED',
  'LOCATION_ALREADY_SET',
  'LOCATION_NOT_FOUND',
  'LOCATION_RELATION_INVALID',
  'LOCATION_CHANGE_WAIT_REQUIRED',
  'LOCATION_CHANGE_REQUEST_PENDING',
  'LOCATION_CHANGE_REQUEST_NOT_FOUND',
  'LOCATION_CHANGE_REQUEST_NOT_PENDING',
  'LOCATION_CHANGE_REQUEST_SAME_LOCATION',
  'ADMIN_FORBIDDEN',
  'UNAUTHORIZED',
] as const;

export const locationIdSchema = z.string().uuid();

export const provinceSchema = z.object({
  id: locationIdSchema,
  code: z.number().int().positive(),
  name: z.string(),
  slug: z.string(),
});

export const districtSchema = z.object({
  id: locationIdSchema,
  provinceId: locationIdSchema,
  code: z.number().int().positive(),
  name: z.string(),
  slug: z.string(),
});

export const locationSelectionRequestSchema = z.object({
  provinceId: locationIdSchema,
  districtId: locationIdSchema,
});

export const userLocationSchema = z.object({
  userId: z.string().uuid(),
  provinceId: locationIdSchema,
  districtId: locationIdSchema,
  provinceSlug: z.string(),
  districtSlug: z.string(),
  provinceName: z.string(),
  districtName: z.string(),
  locationChangedAt: z.string().datetime(),
  nextLocationChangeAt: z.string().datetime(),
  canChangeLocation: z.boolean(),
  remainingWaitSeconds: z.number().int().nonnegative(),
});

export const viewerScopeSchema = z.object({
  userId: z.string().uuid(),
  provinceId: locationIdSchema,
  districtId: locationIdSchema,
  provinceSlug: z.string(),
  districtSlug: z.string(),
  locationChangedAt: z.string().datetime(),
  nextLocationChangeAt: z.string().datetime(),
  platformRole: z.enum(['standard_user', 'super_admin', 'province_admin', 'district_admin']),
  adminProvinceId: locationIdSchema.nullable(),
  adminDistrictId: locationIdSchema.nullable(),
});

export const provincesResponseSchema = z.object({
  provinces: z.array(provinceSchema),
});

export const districtsResponseSchema = z.object({
  districts: z.array(districtSchema),
});

export const profileLocationResponseSchema = z.object({
  hasLocation: z.boolean(),
  location: userLocationSchema.nullable(),
});

export const saveLocationResponseSchema = z.object({
  ok: z.literal(true),
  location: userLocationSchema,
});

export const locationChangeRequestStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'cancelled',
]);

export const locationSnapshotSchema = z.object({
  provinceId: locationIdSchema,
  districtId: locationIdSchema,
  provinceName: z.string(),
  districtName: z.string(),
});

export const locationChangeRequestSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  current: locationSnapshotSchema,
  requested: locationSnapshotSchema,
  status: locationChangeRequestStatusSchema,
  createdAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable(),
  reviewedBy: z.string().uuid().nullable(),
  rejectionReason: z.string().nullable(),
});

export const adminLocationChangeRequestSchema = locationChangeRequestSchema.extend({
  username: z.string(),
  displayName: z.string(),
});

export const locationChangeRequestResponseSchema = z.object({
  request: locationChangeRequestSchema,
});

export const pendingLocationChangeRequestResponseSchema = z.object({
  request: locationChangeRequestSchema.nullable(),
});

export const adminLocationChangeRequestsQuerySchema = z.object({
  status: locationChangeRequestStatusSchema.optional(),
});

export const adminLocationChangeRequestsResponseSchema = z.object({
  requests: z.array(adminLocationChangeRequestSchema),
});

export const rejectLocationChangeRequestSchema = z.object({
  rejectionReason: z.string().trim().max(500).optional(),
});

export type LocationErrorCode = (typeof locationErrorCodes)[number];
export type Province = z.infer<typeof provinceSchema>;
export type District = z.infer<typeof districtSchema>;
export type LocationSelectionRequest = z.infer<typeof locationSelectionRequestSchema>;
export type UserLocation = z.infer<typeof userLocationSchema>;
export type ViewerScope = z.infer<typeof viewerScopeSchema>;
export type ProvincesResponse = z.infer<typeof provincesResponseSchema>;
export type DistrictsResponse = z.infer<typeof districtsResponseSchema>;
export type ProfileLocationResponse = z.infer<typeof profileLocationResponseSchema>;
export type SaveLocationResponse = z.infer<typeof saveLocationResponseSchema>;
export type LocationChangeRequestStatus = z.infer<typeof locationChangeRequestStatusSchema>;
export type LocationSnapshot = z.infer<typeof locationSnapshotSchema>;
export type LocationChangeRequest = z.infer<typeof locationChangeRequestSchema>;
export type AdminLocationChangeRequest = z.infer<typeof adminLocationChangeRequestSchema>;
export type LocationChangeRequestResponse = z.infer<typeof locationChangeRequestResponseSchema>;
export type PendingLocationChangeRequestResponse = z.infer<
  typeof pendingLocationChangeRequestResponseSchema
>;
export type AdminLocationChangeRequestsResponse = z.infer<
  typeof adminLocationChangeRequestsResponseSchema
>;
export type RejectLocationChangeRequest = z.infer<typeof rejectLocationChangeRequestSchema>;
