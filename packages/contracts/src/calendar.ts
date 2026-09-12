import { z } from 'zod';
import { eventSchema } from './events.js';

export const calendarFilterSchema = z.enum(['all', 'today', 'week', 'upcoming', 'past']);

export const calendarQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  filter: calendarFilterSchema.default('upcoming'),
});

export const calendarResponseSchema = z.object({
  events: z.array(eventSchema),
  nextCursor: z.string().nullable(),
});

export type CalendarFilter = z.infer<typeof calendarFilterSchema>;
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;
export type CalendarResponse = z.infer<typeof calendarResponseSchema>;
