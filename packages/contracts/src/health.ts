import { z } from 'zod';

export const dependencyStatusSchema = z.enum(['up', 'down']);

export const dependencyCheckSchema = z.object({
  name: z.enum(['postgres', 'redis', 'minio']),
  status: dependencyStatusSchema,
  latencyMs: z.number().nonnegative().optional(),
  error: z.string().max(200).optional(),
});

export const healthLiveResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('api'),
  version: z.string().min(1),
  timestamp: z.string().datetime(),
});

export const healthReadyResponseSchema = z.object({
  status: z.enum(['ready', 'not_ready']),
  service: z.literal('api'),
  version: z.string().min(1),
  timestamp: z.string().datetime(),
  checks: z.array(dependencyCheckSchema).min(1),
});

export type DependencyCheck = z.infer<typeof dependencyCheckSchema>;
export type HealthLiveResponse = z.infer<typeof healthLiveResponseSchema>;
export type HealthReadyResponse = z.infer<typeof healthReadyResponseSchema>;
