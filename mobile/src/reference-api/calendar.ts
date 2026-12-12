// Generated from apps/web/src/features/calendar/calendar-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  calendarQuerySchema,
  calendarResponseSchema,
  type CalendarQuery,
} from '@sosyospark/contracts';

async function parseError(response: Response): Promise<Error> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success) return new Error(parsed.data.message);
  } catch {
    // keep fallback
  }
  return new Error('Request failed');
}

export async function fetchCalendar(query?: CalendarQuery) {
  const target = new URL('/api/v1/events/calendar', API_ORIGIN);
  const parsed = query ? calendarQuerySchema.partial().parse(query) : undefined;
  if (parsed?.cursor) target.searchParams.set('cursor', parsed.cursor);
  if (parsed?.limit) target.searchParams.set('limit', String(parsed.limit));
  if (parsed?.from) target.searchParams.set('from', parsed.from);
  if (parsed?.to) target.searchParams.set('to', parsed.to);
  if (parsed?.filter) target.searchParams.set('filter', parsed.filter);
  const response = await fetch(target.toString(), {
    credentials: 'include',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw await parseError(response);
  return calendarResponseSchema.parse(await response.json());
}
