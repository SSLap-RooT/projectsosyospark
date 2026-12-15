import { z } from 'zod';

export const androidVersionCodeSchema = z.number().int().min(1).max(2_100_000_000);
export const androidPolicySchema = z
  .object({
    minimumVersionCode: androidVersionCodeSchema,
    revision: z.number().int().nonnegative(),
  })
  .strict();
export const androidVersionCheckSchema = z
  .object({
    versionCode: androidVersionCodeSchema,
    minimumVersionCode: androidVersionCodeSchema,
    updateRequired: z.boolean(),
  })
  .strict();
