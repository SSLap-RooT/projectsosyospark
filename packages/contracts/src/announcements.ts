import { z } from 'zod';

export const ANNOUNCEMENT_TITLE_MAX_LENGTH = 120;
export const ANNOUNCEMENT_BODY_MAX_LENGTH = 4000;

export const organizationAnnouncementStatusSchema = z.enum(['draft', 'published', 'archived']);

export const organizationAnnouncementSchema = z.object({
  publicId: z.string().uuid(),
  organizationPublicId: z.string().uuid(),
  organizationSlug: z.string(),
  organizationName: z.string(),
  organizationType: z.enum(['business', 'municipality', 'university', 'institution']),
  title: z.string(),
  body: z.string(),
  status: organizationAnnouncementStatusSchema,
  publishedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const createOrganizationAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3).max(ANNOUNCEMENT_TITLE_MAX_LENGTH),
    body: z.string().trim().min(3).max(ANNOUNCEMENT_BODY_MAX_LENGTH),
  })
  .strict();

export const updateOrganizationAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3).max(ANNOUNCEMENT_TITLE_MAX_LENGTH).optional(),
    body: z.string().trim().min(3).max(ANNOUNCEMENT_BODY_MAX_LENGTH).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'EMPTY_UPDATE' });

export const organizationAnnouncementsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
});

export const organizationAnnouncementResponseSchema = z.object({
  announcement: organizationAnnouncementSchema,
});

export const organizationAnnouncementsResponseSchema = z.object({
  announcements: z.array(organizationAnnouncementSchema),
  nextCursor: z.string().uuid().nullable(),
});

export type OrganizationAnnouncementStatus = z.infer<typeof organizationAnnouncementStatusSchema>;
export type OrganizationAnnouncement = z.infer<typeof organizationAnnouncementSchema>;
export type CreateOrganizationAnnouncement = z.infer<typeof createOrganizationAnnouncementSchema>;
export type UpdateOrganizationAnnouncement = z.infer<typeof updateOrganizationAnnouncementSchema>;
export type OrganizationAnnouncementsQuery = z.infer<typeof organizationAnnouncementsQuerySchema>;
