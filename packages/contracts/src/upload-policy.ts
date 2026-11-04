import { z } from 'zod';

export const uploadPolicyResponseSchema = z.object({
  imageMaxBytes: z.number().int().positive(),
  videoMaxBytes: z.number().int().positive(),
  documentMaxBytes: z.number().int().positive(),
});

export type UploadPolicyResponse = z.infer<typeof uploadPolicyResponseSchema>;

// Service limits, shared with the upload guidance. The HTTP parser may impose a lower limit.
export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const BUSINESS_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const BADGE_IMAGE_MAX_BYTES = 512 * 1024;
export const MENU_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const CAMPAIGN_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
