import { loadMobileEnv } from '@sosyospark/config';
import { gpsProgressSchema, gpsRequestSchema } from '@sosyospark/contracts';
import { RateLimitService } from '../auth/rate-limit.service.js';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  calendarQuerySchema,
  eventCalendarAgendaQuerySchema,
  adminEventUpdateSchema,
  adminEventsQuerySchema,
  calendarResponseSchema,
  adminEventCategoriesResponseSchema,
  createEventCategoryRequestSchema,
  createEventRequestSchema,
  eventCategoriesResponseSchema,
  eventVenueSearchQuerySchema,
  eventVenuesResponseSchema,
  eventCheckInRequestSchema,
  eventCheckInResponseSchema,
  eventCheckInSessionResponseSchema,
  eventAttendanceCodeRequestSchema,
  eventAttendanceCodeResponseSchema,
  eventPresentResponseSchema,
  eventDecisionRequestSchema,
  eventDiscoverCalendarQuerySchema,
  eventDiscoverCalendarResponseSchema,
  eventOkResponseSchema,
  eventOrganizerGroupsResponseSchema,
  eventParticipantsResponseSchema,
  eventParticipationResponseSchema,
  eventResponseSchema,
  eventTicketQrResponseSchema,
  eventTicketResponseSchema,
  eventTicketsResponseSchema,
  eventsCursorQuerySchema,
  eventsResponseSchema,
  feedQuerySchema,
  feedResponseSchema,
  updateEventRequestSchema,
  updateEventCategoryRequestSchema,
} from '@sosyospark/contracts';
import type { SessionUser } from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { PostsService } from '../posts/posts.service.js';
import { EventsService } from './events.service.js';

@Controller('events')
export class EventsController {
  constructor(
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(PostsService) private readonly posts: PostsService,
  ) {}

  @Get('categories')
  @UseGuards(SessionGuard)
  async categories(@Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    return eventCategoriesResponseSchema.parse(await this.events.categories());
  }

  @Get('organizer-groups')
  @UseGuards(SessionGuard)
  async organizerGroups(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return eventOrganizerGroupsResponseSchema.parse(
      await this.events.organizerGroups(auth.user.id),
    );
  }

  @Get('venues')
  @UseGuards(SessionGuard)
  async venues(
    @Query(new ZodValidationPipe(eventVenueSearchQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return eventVenuesResponseSchema.parse(
      await this.events.venues(scope, eventVenueSearchQuerySchema.parse(query).q),
    );
  }

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @Query(new ZodValidationPipe(eventsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventsCursorQuerySchema.parse(query);
    return eventsResponseSchema.parse(
      await this.events.mine(auth.user.id, input.limit, input.cursor),
    );
  }

  @Get('calendar')
  @UseGuards(SessionGuard)
  async calendar(
    @Query(new ZodValidationPipe(calendarQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = calendarQuerySchema.parse(query);
    return calendarResponseSchema.parse(
      await this.events.calendar(auth.user.id, input.limit, {
        filter: input.filter,
        ...(input.cursor ? { cursor: input.cursor } : {}),
        ...(input.from ? { from: input.from } : {}),
        ...(input.to ? { to: input.to } : {}),
      }),
    );
  }

  @Get('discover-calendar')
  @UseGuards(SessionGuard)
  async discoverCalendar(
    @Query(new ZodValidationPipe(eventDiscoverCalendarQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventDiscoverCalendarQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return eventDiscoverCalendarResponseSchema.parse(
      await this.events.discoverCalendar(scope, {
        from: input.from,
        to: input.to,
        limit: input.limit,
        ...(input.category ? { category: input.category } : {}),
      }),
    );
  }

  @Get('discover-calendar/agenda')
  @UseGuards(SessionGuard)
  async calendarAgenda(
    @Query(new ZodValidationPipe(eventCalendarAgendaQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventCalendarAgendaQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return eventsResponseSchema.parse(
      await this.events.calendarAgenda(scope, {
        ...(input.cursor ? { cursor: input.cursor } : {}),
        from: input.from,
        to: input.to,
        limit: input.limit,
        ...(input.category ? { category: input.category } : {}),
        ...(input.joined ? { joined: true } : {}),
      }),
    );
  }

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(eventsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return eventsResponseSchema.parse(
      await this.events.list(scope, input.limit, input.cursor, input.category, {
        ...(input.timing ? { timing: input.timing } : {}),
        ...(input.recommended ? { recommended: true } : {}),
        ...(input.from ? { from: input.from } : {}),
        ...(input.to ? { to: input.to } : {}),
        ...(input.joined ? { joined: true } : {}),
      }),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createEventRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({
      event: await this.events.create(scope, createEventRequestSchema.parse(body)),
    });
  }

  @Get(':slug')
  @UseGuards(SessionGuard)
  async get(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const event = await this.events.get(scope, slug);
    if (!event)
      throw new HttpException(
        { code: 'EVENT_NOT_FOUND', message: 'Event not found' },
        HttpStatus.NOT_FOUND,
      );
    return eventResponseSchema.parse({ event });
  }

  @Patch(':slug')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(updateEventRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({
      event: await this.events.update(scope, slug, updateEventRequestSchema.parse(body)),
    });
  }

  @Get(':slug/cover')
  @UseGuards(SessionGuard)
  async cover(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.events.coverContent(scope, slug);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Post(':slug/cover')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadCover(
    @Param('slug') slug: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return eventResponseSchema.parse({
      event: await this.events.uploadCover(scope, slug, body, req.header('content-type')),
    });
  }

  @Delete(':slug/cover')
  @UseGuards(OriginGuard, SessionGuard)
  async clearCover(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({
      event: await this.events.clearCover(scope, slug),
    });
  }

  @Post(':slug/submit')
  @UseGuards(OriginGuard, SessionGuard)
  async submit(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({ event: await this.events.submit(scope, slug) });
  }
  @Post(':slug/end-instant')
  @UseGuards(OriginGuard, SessionGuard)
  async endInstant(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({ event: await this.events.endInstant(scope, slug) });
  }

  @Post(':slug/join')
  @UseGuards(OriginGuard, SessionGuard)
  async join(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({ event: await this.events.join(scope, slug) });
  }

  @Get(':slug/posts')
  @UseGuards(SessionGuard)
  async postsForEvent(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(feedQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = feedQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const event = await this.events.get(scope, slug);
    if (!event) {
      throw new HttpException(
        { code: 'EVENT_NOT_FOUND', message: 'Event not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    const feed = await this.posts.getEventFeed(scope, slug, input.limit, input.cursor);
    return feedResponseSchema.parse(feed ?? { posts: [], nextCursor: null });
  }

  @Get(':slug/participation')
  @UseGuards(SessionGuard)
  async participation(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventParticipationResponseSchema.parse(await this.events.participation(scope, slug));
  }

  @Get(':slug/participants')
  @UseGuards(SessionGuard)
  async participants(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(eventsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventParticipantsResponseSchema.parse(
      await this.events.participants(scope, slug, 'confirmed', input.limit, input.cursor),
    );
  }

  @Get(':slug/participants/waitlist')
  @UseGuards(SessionGuard)
  async waitlist(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(eventsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventParticipantsResponseSchema.parse(
      await this.events.participants(scope, slug, 'waitlisted', input.limit, input.cursor),
    );
  }

  @Post(':slug/participants/:participationPublicId/cancel')
  @UseGuards(OriginGuard, SessionGuard)
  async cancelParticipant(
    @Param('slug') slug: string,
    @Param('participationPublicId') participationPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.events.cancelParticipation(scope, slug, participationPublicId);
    return eventOkResponseSchema.parse({ ok: true });
  }

  @Post(':slug/present')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async markPresent(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventPresentResponseSchema.parse(await this.events.markPresent(scope, slug));
  }

  @Post(':slug/gps-attendance')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async gps(
    @Param('slug') slug: string,
    @Req() req: Request,
    @CurrentAuth() auth: { sessionId: string; user: { id: string } },
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(gpsRequestSchema)) body: unknown,
  ) {
    setNoStore(res);
    if (
      !loadMobileEnv().MOBILE_API_ENABLED ||
      req.headers['sec-fetch-site'] ||
      req.headers['x-sosyospark-native'] !== '1'
    )
      throw new HttpException({ code: 'EVENT_NOT_FOUND' }, 404);
    const request = gpsRequestSchema.parse(body);
    await this.limits.assertUserAction(auth.user.id, 'event.gps.' + request.action, 10, 60);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return gpsProgressSchema.parse(await this.events.gps(scope, slug, auth.sessionId, request));
  }

  @Post(':slug/attendance-code')
  @UseGuards(OriginGuard, SessionGuard)
  async startAttendanceCode(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventAttendanceCodeResponseSchema.parse(
      await this.events.startAttendanceCode(scope, slug),
    );
  }

  @Post(':slug/verify-code')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async verifyAttendanceCode(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(eventAttendanceCodeRequestSchema)) body: unknown,
    @CurrentAuth() auth: { sessionId: string; user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = eventAttendanceCodeRequestSchema.parse(body);
    return eventPresentResponseSchema.parse(
      await this.events.verifyAttendanceCode(scope, slug, input.code, auth.sessionId),
    );
  }

  @Post(':slug/participants/:participationPublicId/confirm-attendance')
  @UseGuards(OriginGuard, SessionGuard)
  async confirmAttendance(
    @Param('slug') slug: string,
    @Param('participationPublicId') participationPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({
      event: await this.events.confirmAttendance(scope, slug, participationPublicId),
    });
  }

  @Post(':slug/check-in-sessions')
  @UseGuards(OriginGuard, SessionGuard)
  async openCheckInSession(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventCheckInSessionResponseSchema.parse({
      session: await this.events.openCheckInSession(scope, slug),
    });
  }

  @Post(':slug/check-in-sessions/:sessionPublicId/close')
  @UseGuards(OriginGuard, SessionGuard)
  async closeCheckInSession(
    @Param('slug') slug: string,
    @Param('sessionPublicId') sessionPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.events.closeCheckInSession(scope, slug, sessionPublicId);
    return eventOkResponseSchema.parse({ ok: true });
  }

  @Post(':slug/check-in')
  @UseGuards(OriginGuard, SessionGuard)
  async checkIn(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(eventCheckInRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = eventCheckInRequestSchema.parse(body);
    return eventCheckInResponseSchema.parse(
      await this.events.checkIn(
        scope,
        slug,
        input.token,
        input.sessionPublicId,
        input.officialHostAssignmentPublicId,
      ),
    );
  }
}

@Controller('tickets')
export class TicketsController {
  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Get()
  @UseGuards(SessionGuard)
  async tickets(
    @Query(new ZodValidationPipe(eventsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventsCursorQuerySchema.parse(query);
    return eventTicketsResponseSchema.parse(
      await this.events.tickets(auth.user.id, input.limit, input.cursor),
    );
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async ticket(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return eventTicketResponseSchema.parse({
      ticket: await this.events.ticket(auth.user.id, publicId),
    });
  }

  @Get(':publicId/qr')
  @UseGuards(SessionGuard)
  async qr(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return eventTicketQrResponseSchema.parse({
      qr: await this.events.ticketQr(auth.user.id, publicId),
    });
  }
}

@Controller('admin/events')
export class AdminEventsController {
  constructor(
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(adminEventsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventsResponseSchema.parse(
      await this.events.adminList(scope, adminEventsQuerySchema.parse(query)),
    );
  }

  @Get('pending')
  @UseGuards(SessionGuard)
  async pending(
    @Query(new ZodValidationPipe(eventsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = eventsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventsResponseSchema.parse(await this.events.pending(scope, input.limit, input.cursor));
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async detail(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({ event: await this.events.adminGet(scope, publicId) });
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(adminEventUpdateSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({
      event: await this.events.adminUpdate(scope, publicId, adminEventUpdateSchema.parse(body)),
    });
  }

  @Post(':publicId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approve(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(eventDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decision(publicId, 'approve', body, auth, res);
  }

  @Post(':publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async reject(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(eventDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decision(publicId, 'reject', body, auth, res);
  }

  @Post(':publicId/request-changes')
  @UseGuards(OriginGuard, SessionGuard)
  async requestChanges(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(eventDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decision(publicId, 'request-changes', body, auth, res);
  }

  @Post(':publicId/cancel')
  @UseGuards(OriginGuard, SessionGuard)
  async cancel(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(eventDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decision(publicId, 'cancel', body, auth, res);
  }

  @Post(':publicId/complete')
  @UseGuards(OriginGuard, SessionGuard)
  async complete(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(eventDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.decision(publicId, 'complete', body, auth, res);
  }

  private async decision(
    publicId: string,
    action: 'approve' | 'reject' | 'request-changes' | 'cancel' | 'complete',
    body: unknown,
    auth: { user: { id: string } },
    res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventResponseSchema.parse({
      event: await this.events.adminDecision(
        scope,
        publicId,
        action,
        eventDecisionRequestSchema.parse(body),
      ),
    });
  }
}

@Controller('admin/event-categories')
export class AdminEventCategoriesController {
  constructor(
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminEventCategoriesResponseSchema.parse(await this.events.adminCategories(scope));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createEventCategoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminEventCategoriesResponseSchema.parse(
      await this.events.createCategory(scope, createEventCategoryRequestSchema.parse(body)),
    );
  }

  @Patch(':slug')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(updateEventCategoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminEventCategoriesResponseSchema.parse(
      await this.events.updateCategory(scope, slug, updateEventCategoryRequestSchema.parse(body)),
    );
  }
}

function setNoStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}
