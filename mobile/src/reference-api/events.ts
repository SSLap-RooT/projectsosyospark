// Generated from apps/web/src/features/events/events-api.ts; edit the sync adapter, not the web UI.
import { nativeFetch as fetch } from '../native-fetch';
import { API_ORIGIN } from '../runtime';
import {
  apiErrorResponseSchema,
  createEventRequestSchema,
  eventCategoriesResponseSchema,
  eventVenuesResponseSchema,
  eventCheckInRequestSchema,
  eventCheckInResponseSchema,
  eventCheckInSessionResponseSchema,
  eventAttendanceCodeRequestSchema,
  eventAttendanceCodeResponseSchema,
  eventPresentResponseSchema,
  eventDiscoverCalendarQuerySchema,
  eventCalendarAgendaQuerySchema,
  eventDiscoverCalendarResponseSchema,
  eventOkResponseSchema,
  eventOrganizerGroupsResponseSchema,
  eventParticipantsResponseSchema,
  eventResponseSchema,
  eventTicketQrResponseSchema,
  eventTicketResponseSchema,
  eventTicketsResponseSchema,
  eventsCursorQuerySchema,
  eventsResponseSchema,
  feedResponseSchema,
  updateEventRequestSchema,
  type CreateEventRequest,
  type Event,
  type EventDiscoverCalendarQuery,
  type EventsCursorQuery,
  type FeedResponse,
  type UpdateEventRequest,
} from '@sosyospark/contracts';

export { DEFAULT_EVENT_COVER } from '@sosyospark/contracts';

export class EventsApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    code: string,
    message: string,
    status: number,
    fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'EventsApiError';
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function parseError(response: Response): Promise<EventsApiError> {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success) {
      return new EventsApiError(
        parsed.data.code,
        parsed.data.message,
        response.status,
        parsed.data.fieldErrors ?? {},
      );
    }
  } catch {
    // keep fallback
  }
  return new EventsApiError('UNKNOWN', 'Request failed', response.status);
}

function url(path: string, query?: EventsCursorQuery): URL {
  const target = new URL(path, API_ORIGIN);
  const parsed = query ? eventsCursorQuerySchema.partial().parse(query) : undefined;
  if (parsed?.cursor) target.searchParams.set('cursor', parsed.cursor);
  if (parsed?.limit) target.searchParams.set('limit', String(parsed.limit));
  if (parsed?.category) target.searchParams.set('category', parsed.category);
  if (parsed?.timing) target.searchParams.set('timing', parsed.timing);
  if (parsed?.recommended) target.searchParams.set('recommended', 'true');
  if (parsed?.from) target.searchParams.set('from', parsed.from);
  if (parsed?.to) target.searchParams.set('to', parsed.to);
  if (parsed?.joined) target.searchParams.set('joined', 'true');
  return target;
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const requestInit: RequestInit = {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
    ...init,
  };
  if (!init?.method || init.method === 'GET') requestInit.cache = 'no-store';
  const response = await fetch(path, requestInit);
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

export async function fetchEventCategories() {
  return eventCategoriesResponseSchema.parse(await json('/api/v1/events/categories')).categories;
}

export async function searchEventVenues(q: string, signal?: AbortSignal) {
  return eventVenuesResponseSchema.parse(
    await json(`/api/v1/events/venues?q=${encodeURIComponent(q)}`, {
      ...(signal ? { signal } : {}),
    }),
  ).venues;
}

export async function fetchEventOrganizerGroups() {
  return eventOrganizerGroupsResponseSchema.parse(await json('/api/v1/events/organizer-groups'))
    .groups;
}

export async function fetchEvents(query?: EventsCursorQuery) {
  return eventsResponseSchema.parse(await json(url('/api/v1/events', query).toString()));
}

export async function fetchDiscoverCalendar(query: EventDiscoverCalendarQuery) {
  const parsed = eventDiscoverCalendarQuerySchema.parse(query);
  const target = new URL('/api/v1/events/discover-calendar', API_ORIGIN);
  target.searchParams.set('from', parsed.from);
  target.searchParams.set('to', parsed.to);
  target.searchParams.set('limit', String(parsed.limit));
  if (parsed.category) target.searchParams.set('category', parsed.category);
  return eventDiscoverCalendarResponseSchema.parse(await json(target.toString()));
}

export async function fetchMyEvents(query?: EventsCursorQuery) {
  return eventsResponseSchema.parse(await json(url('/api/v1/events/mine', query).toString()));
}

export async function fetchCalendarAgenda(query: EventsCursorQuery & { from: string; to: string }) {
  const parsed = eventCalendarAgendaQuerySchema.parse(query);
  return eventsResponseSchema.parse(
    await json(url('/api/v1/events/discover-calendar/agenda', parsed).toString()),
  );
}

export async function fetchEvent(slug: string): Promise<Event> {
  return eventResponseSchema.parse(await json(`/api/v1/events/${slug}`)).event;
}

export async function fetchEventPosts(slug: string, cursor?: string): Promise<FeedResponse> {
  const target = new URL(`/api/v1/events/${slug}/posts`, API_ORIGIN);
  target.searchParams.set('limit', '10');
  if (cursor) target.searchParams.set('cursor', cursor);
  return feedResponseSchema.parse(await json(target.toString()));
}

export async function createEvent(input: CreateEventRequest): Promise<Event> {
  const body = createEventRequestSchema.parse(input);
  return eventResponseSchema.parse(
    await json('/api/v1/events', { method: 'POST', body: JSON.stringify(body) }),
  ).event;
}

export async function updateEvent(slug: string, input: UpdateEventRequest): Promise<Event> {
  const body = updateEventRequestSchema.parse(input);
  return eventResponseSchema.parse(
    await json(`/api/v1/events/${slug}`, { method: 'PATCH', body: JSON.stringify(body) }),
  ).event;
}

export async function submitEvent(slug: string): Promise<Event> {
  return eventResponseSchema.parse(await json(`/api/v1/events/${slug}/submit`, { method: 'POST' }))
    .event;
}

export async function joinEvent(slug: string): Promise<Event> {
  return eventResponseSchema.parse(await json(`/api/v1/events/${slug}/join`, { method: 'POST' }))
    .event;
}

export async function endInstantEvent(slug: string): Promise<Event> {
  return eventResponseSchema.parse(
    await json(`/api/v1/events/${slug}/end-instant`, { method: 'POST' }),
  ).event;
}

export async function fetchEventParticipants(slug: string, waitlist = false) {
  const suffix = waitlist ? '/waitlist' : '';
  return eventParticipantsResponseSchema.parse(
    await json(`/api/v1/events/${slug}/participants${suffix}?limit=30`),
  ).participants;
}

export async function cancelEventParticipant(slug: string, participationPublicId: string) {
  eventOkResponseSchema.parse(
    await json(`/api/v1/events/${slug}/participants/${participationPublicId}/cancel`, {
      method: 'POST',
    }),
  );
}

export async function fetchTickets(query?: EventsCursorQuery) {
  return eventTicketsResponseSchema.parse(await json(url('/api/v1/tickets', query).toString()));
}

export async function fetchTicket(publicId: string) {
  return eventTicketResponseSchema.parse(await json(`/api/v1/tickets/${publicId}`)).ticket;
}

export async function fetchTicketQr(publicId: string) {
  return eventTicketQrResponseSchema.parse(await json(`/api/v1/tickets/${publicId}/qr`)).qr;
}

export async function openCheckInSession(slug: string) {
  return eventCheckInSessionResponseSchema.parse(
    await json(`/api/v1/events/${slug}/check-in-sessions`, { method: 'POST' }),
  ).session;
}

export async function checkInEvent(
  slug: string,
  token: string,
  context?: { sessionPublicId?: string; officialHostAssignmentPublicId?: string | null },
) {
  const body = eventCheckInRequestSchema.parse({ token, ...context });
  return eventCheckInResponseSchema.parse(
    await json(`/api/v1/events/${slug}/check-in`, { method: 'POST', body: JSON.stringify(body) }),
  );
}

export async function markPresent(slug: string) {
  return eventPresentResponseSchema.parse(
    await json(`/api/v1/events/${slug}/present`, { method: 'POST' }),
  );
}

export async function startAttendanceCode(slug: string) {
  return eventAttendanceCodeResponseSchema.parse(
    await json(`/api/v1/events/${slug}/attendance-code`, { method: 'POST' }),
  );
}

export async function verifyAttendanceCode(slug: string, code: string) {
  const body = eventAttendanceCodeRequestSchema.parse({ code });
  return eventPresentResponseSchema.parse(
    await json(`/api/v1/events/${slug}/verify-code`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
}

export async function confirmAttendance(slug: string, participationPublicId: string) {
  return eventResponseSchema.parse(
    await json(`/api/v1/events/${slug}/participants/${participationPublicId}/confirm-attendance`, {
      method: 'POST',
    }),
  ).event;
}

export async function uploadEventCover(slug: string, file: File): Promise<Event> {
  const response = await fetch(`/api/v1/events/${slug}/cover`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': file.type, 'X-Upload-Filename': encodeURIComponent(file.name) },
    body: file,
  });
  if (!response.ok) throw await parseError(response);
  return eventResponseSchema.parse(await response.json()).event;
}

export async function clearEventCover(slug: string): Promise<Event> {
  const response = await fetch(`/api/v1/events/${slug}/cover`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await parseError(response);
  return eventResponseSchema.parse(await response.json()).event;
}
