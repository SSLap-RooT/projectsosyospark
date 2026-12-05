import { z } from 'zod';
import { partialObject } from './partial.js';

export const WEEKDAY_MIN = 1;
export const WEEKDAY_MAX = 7;
export const MENU_NAME_MAX_LENGTH = 120;
export const MENU_CATEGORY_NAME_MAX_LENGTH = 80;
export const MENU_DESCRIPTION_MAX_LENGTH = 400;
export const GALLERY_ALT_MAX_LENGTH = 160;

export const weekdaySchema = z.number().int().min(WEEKDAY_MIN).max(WEEKDAY_MAX);

export const BUSINESS_MAX_CAPACITY_MAX = 100_000;

export const businessServiceTypeSchema = z.enum(['SELF_SERVICE', 'WAITER_SERVICE']);

export const customBusinessFacilitiesSchema = z
  .array(z.string().trim().min(1).max(60))
  .max(20)
  .refine(
    (items) =>
      new Set(items.map((item) => item.normalize('NFKC').toLocaleLowerCase('tr-TR'))).size ===
      items.length,
    { message: 'DUPLICATE_FACILITY' },
  );

export const businessFacilitiesSchema = z
  .object({
    declared: z.boolean(),
    maxCapacity: z.number().int().positive().max(BUSINESS_MAX_CAPACITY_MAX).nullable(),
    hasInternet: z.boolean(),
    serviceType: businessServiceTypeSchema.nullable(),
    smokingAllowed: z.boolean(),
    hasKidsArea: z.boolean(),
    hasAlcoholService: z.boolean(),
    hasAirConditioning: z.boolean(),
    hasMusic: z.boolean(),
    customFacilities: customBusinessFacilitiesSchema.default([]),
  })
  .strict();

export const updateBusinessFacilitiesRequestSchema = z
  .object({
    maxCapacity: z.number().int().positive().max(BUSINESS_MAX_CAPACITY_MAX).nullable(),
    hasInternet: z.boolean(),
    serviceType: businessServiceTypeSchema.nullable(),
    smokingAllowed: z.boolean(),
    hasKidsArea: z.boolean(),
    hasAlcoholService: z.boolean(),
    hasAirConditioning: z.boolean(),
    hasMusic: z.boolean(),
    customFacilities: customBusinessFacilitiesSchema.default([]),
  })
  .strict();

export const businessFacilitiesResponseSchema = z.object({
  facilities: businessFacilitiesSchema,
});

export const openingHoursDaySchema = z
  .object({
    weekday: weekdaySchema,
    closed: z.boolean(),
    open: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    close: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
  })
  .strict();

export const openingHoursSchema = z
  .object({
    days: z.array(openingHoursDaySchema).max(7),
  })
  .strict();

export const organizationAmenitySchema = z.object({
  slug: z.string(),
  nameKey: z.string(),
  selected: z.boolean().optional(),
  active: z.boolean().optional(),
  position: z.number().int().optional(),
});

export const organizationAmenitiesResponseSchema = z.object({
  amenities: z.array(organizationAmenitySchema),
});

export const updateOrganizationAmenitiesRequestSchema = z
  .object({
    slugs: z.array(z.string().min(1).max(80)).max(40),
  })
  .strict();

export const updateOrganizationOpeningHoursRequestSchema = z
  .object({
    openingHours: openingHoursSchema.nullable(),
  })
  .strict();

export const organizationMenuItemSchema = z.object({
  publicId: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  priceKurus: z.number().int().nonnegative(),
  imageUrl: z.string().nullable(),
  position: z.number().int(),
  active: z.boolean(),
});

export const organizationMenuCategorySchema = z.object({
  publicId: z.string().uuid(),
  name: z.string(),
  position: z.number().int(),
  active: z.boolean(),
  items: z.array(organizationMenuItemSchema),
});

export const organizationMenuResponseSchema = z.object({
  categories: z.array(organizationMenuCategorySchema),
});

export const createOrganizationMenuItemResponseSchema = organizationMenuResponseSchema.extend({
  itemPublicId: z.string().uuid(),
});

export const createOrganizationMenuCategoryRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(MENU_CATEGORY_NAME_MAX_LENGTH),
    position: z.number().int().min(0).max(999).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const updateOrganizationMenuCategoryRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(MENU_CATEGORY_NAME_MAX_LENGTH).optional(),
    position: z.number().int().min(0).max(999).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const createOrganizationMenuItemRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(MENU_NAME_MAX_LENGTH),
    description: z.string().trim().max(MENU_DESCRIPTION_MAX_LENGTH).optional(),
    priceKurus: z.number().int().nonnegative().max(99_999_999),
    position: z.number().int().min(0).max(999).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const updateOrganizationMenuItemRequestSchema = partialObject(
  createOrganizationMenuItemRequestSchema,
).strict();

export const organizationGalleryImageSchema = z.object({
  publicId: z.string().uuid(),
  imageUrl: z.string(),
  altText: z.string().nullable(),
  position: z.number().int(),
});

export const publicBusinessCatalogSchema = z.object({
  menu: z.array(organizationMenuCategorySchema),
  gallery: z.array(organizationGalleryImageSchema),
  campaigns: z.array(
    z.object({
      publicId: z.string().uuid(),
      title: z.string(),
      benefitText: z.string(),
      endsAt: z.string().datetime(),
    }),
  ),
});

export type PublicBusinessCatalog = z.infer<typeof publicBusinessCatalogSchema>;

export const organizationGalleryResponseSchema = z.object({
  images: z.array(organizationGalleryImageSchema),
});

export const updateOrganizationGalleryRequestSchema = z
  .object({
    images: z
      .array(
        z.object({
          publicId: z.string().uuid(),
          position: z.number().int().min(0).max(999),
          altText: z.string().trim().max(GALLERY_ALT_MAX_LENGTH).nullable().optional(),
        }),
      )
      .max(40),
  })
  .strict();

export const organizationOkResponseSchema = z.object({
  ok: z.literal(true),
});

export type OpeningHours = z.infer<typeof openingHoursSchema>;
export type OpeningHoursDay = z.infer<typeof openingHoursDaySchema>;
export type BusinessServiceType = z.infer<typeof businessServiceTypeSchema>;
export type BusinessFacilities = z.infer<typeof businessFacilitiesSchema>;
export type UpdateBusinessFacilitiesRequest = z.infer<typeof updateBusinessFacilitiesRequestSchema>;
export type OrganizationAmenity = z.infer<typeof organizationAmenitySchema>;
export type OrganizationMenuItem = z.infer<typeof organizationMenuItemSchema>;
export type OrganizationMenuCategory = z.infer<typeof organizationMenuCategorySchema>;
export type OrganizationGalleryImage = z.infer<typeof organizationGalleryImageSchema>;
export type CreateOrganizationMenuCategoryRequest = z.infer<
  typeof createOrganizationMenuCategoryRequestSchema
>;
export type CreateOrganizationMenuItemRequest = z.infer<
  typeof createOrganizationMenuItemRequestSchema
>;
export type UpdateOrganizationMenuCategoryRequest = z.infer<
  typeof updateOrganizationMenuCategoryRequestSchema
>;
export type UpdateOrganizationMenuItemRequest = z.infer<
  typeof updateOrganizationMenuItemRequestSchema
>;
