import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  assignDirectEventHostRequestSchema,
  cancelEventHostAssignmentRequestSchema,
  createEventHostingRoundRequestSchema,
  eventHostingEligibilityQuerySchema,
  managedEventHostingRoundsQuerySchema,
  eventHostParticipantAggregateResponseSchema,
  eventHostingRoundActionRequestSchema,
  requestEventHostingRoundReopenSchema,
  selectEventHostRequestSchema,
  submitSealedHostingBidRequestSchema,
  submitEventHostingOfferRequestSchema,
  updateSealedHostingBidRequestSchema,
  updateEventHostingOfferRequestSchema,
  updateEventHostingSettingsRequestSchema,
  updateEventHostingRoundRequestSchema,
} from '@sosyospark/contracts/event-hosting';
import { hostingReviewRequestSchema } from '@sosyospark/contracts/auctions';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { EventHostingService } from './event-hosting.service.js';

@Controller('event-hosting')
export class EventHostingController {
  constructor(
    @Inject(EventHostingService) private readonly hosting: EventHostingService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('settings')
  @UseGuards(SessionGuard)
  async settings(@Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    return { settings: await this.hosting.settings() };
  }

  @Get('opportunities')
  @UseGuards(SessionGuard)
  async opportunities(
    @Query(new ZodValidationPipe(eventHostingEligibilityQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = eventHostingEligibilityQuerySchema.parse(query);
    return {
      opportunities: await this.hosting.listBusinessOpportunities(
        scope,
        input.businessProfilePublicId,
      ),
    };
  }

  @Get('managed-rounds')
  @UseGuards(SessionGuard)
  async managedRounds(
    @Query(new ZodValidationPipe(managedEventHostingRoundsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = managedEventHostingRoundsQuerySchema.parse(query);
    return { rounds: await this.hosting.listManagedRounds(scope, input.groupSlug) };
  }

  @Get('events/:eventPublicId/recommendation')
  @UseGuards(SessionGuard)
  async recommendation(
    @Param('eventPublicId') eventPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return { recommendation: await this.hosting.recommendation(scope, eventPublicId) };
  }

  @Post('rounds')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createRound(
    @Body(new ZodValidationPipe(createEventHostingRoundRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      round: await this.hosting.createRound(
        scope,
        createEventHostingRoundRequestSchema.parse(body),
      ),
    };
  }

  @Patch('rounds/:roundPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateRound(
    @Param('roundPublicId') publicId: string,
    @Body(new ZodValidationPipe(updateEventHostingRoundRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return {
      round: await this.hosting.updateRound(
        await this.locations.buildViewerScope(auth.user.id),
        publicId,
        updateEventHostingRoundRequestSchema.parse(body),
      ),
    };
  }

  @Post('rounds/:roundPublicId/resubmit')
  @UseGuards(OriginGuard, SessionGuard)
  async resubmitRound(
    @Param('roundPublicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return {
      round: await this.hosting.resubmitRound(
        await this.locations.buildViewerScope(auth.user.id),
        publicId,
      ),
    };
  }

  @Get('rounds/:roundPublicId')
  @UseGuards(SessionGuard)
  async getRound(
    @Param('roundPublicId') roundPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return { round: await this.hosting.getRound(scope, roundPublicId, false) };
  }

  @Get('rounds/:roundPublicId/manage')
  @UseGuards(SessionGuard)
  async manageRound(
    @Param('roundPublicId') roundPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return { round: await this.hosting.getManagedRound(scope, roundPublicId) };
  }

  @Get('rounds/:roundPublicId/eligibility')
  @UseGuards(SessionGuard)
  async eligibility(
    @Param('roundPublicId') roundPublicId: string,
    @Query(new ZodValidationPipe(eventHostingEligibilityQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = eventHostingEligibilityQuerySchema.parse(query);
    return {
      eligibility: await this.hosting.eligibility(
        scope,
        roundPublicId,
        input.businessProfilePublicId,
      ),
    };
  }

  @Post('rounds/:roundPublicId/request-reopen')
  @UseGuards(OriginGuard, SessionGuard)
  async requestReopenRound(
    @Param('roundPublicId') roundPublicId: string,
    @Body(new ZodValidationPipe(requestEventHostingRoundReopenSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      round: await this.hosting.requestReopenRound(
        scope,
        roundPublicId,
        requestEventHostingRoundReopenSchema.parse(body),
      ),
    };
  }

  @Post('rounds/:roundPublicId/open')
  @UseGuards(OriginGuard, SessionGuard)
  async openRound(
    @Param('roundPublicId') roundPublicId: string,
    @Body(new ZodValidationPipe(eventHostingRoundActionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      round: await this.hosting.openRound(
        scope,
        roundPublicId,
        eventHostingRoundActionRequestSchema.parse(body),
      ),
    };
  }

  @Post('rounds/:roundPublicId/close')
  @UseGuards(OriginGuard, SessionGuard)
  async closeRound(
    @Param('roundPublicId') roundPublicId: string,
    @Body(new ZodValidationPipe(eventHostingRoundActionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = eventHostingRoundActionRequestSchema.parse(body);
    return { round: await this.hosting.closeRound(scope, roundPublicId, input.reason) };
  }

  @Post('rounds/:roundPublicId/cancel')
  @UseGuards(OriginGuard, SessionGuard)
  async cancelRound(
    @Param('roundPublicId') roundPublicId: string,
    @Body(new ZodValidationPipe(cancelEventHostAssignmentRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      round: await this.hosting.cancelRound(
        scope,
        roundPublicId,
        cancelEventHostAssignmentRequestSchema.parse(body).reason,
      ),
    };
  }

  @Post('rounds/:roundPublicId/offers')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async submitOffer(
    @Param('roundPublicId') roundPublicId: string,
    @Body(new ZodValidationPipe(submitEventHostingOfferRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      offer: await this.hosting.submitOffer(
        scope,
        roundPublicId,
        submitEventHostingOfferRequestSchema.parse(body),
      ),
    };
  }

  @Post('rounds/:roundPublicId/bids')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async submitBid(
    @Param('roundPublicId') roundPublicId: string,
    @Body(new ZodValidationPipe(submitSealedHostingBidRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      bid: await this.hosting.submitBid(
        scope,
        roundPublicId,
        submitSealedHostingBidRequestSchema.parse(body),
      ),
    };
  }

  @Patch('rounds/:roundPublicId/offers/:offerPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateOffer(
    @Param('roundPublicId') roundPublicId: string,
    @Param('offerPublicId') offerPublicId: string,
    @Body(new ZodValidationPipe(updateEventHostingOfferRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      offer: await this.hosting.updateOffer(
        scope,
        roundPublicId,
        offerPublicId,
        updateEventHostingOfferRequestSchema.parse(body),
      ),
    };
  }

  @Patch('rounds/:roundPublicId/bids/:bidPublicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updateBid(
    @Param('roundPublicId') roundPublicId: string,
    @Param('bidPublicId') bidPublicId: string,
    @Body(new ZodValidationPipe(updateSealedHostingBidRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      bid: await this.hosting.updateBid(
        scope,
        roundPublicId,
        bidPublicId,
        updateSealedHostingBidRequestSchema.parse(body),
      ),
    };
  }

  @Post('rounds/:roundPublicId/offers/:offerPublicId/withdraw')
  @UseGuards(OriginGuard, SessionGuard)
  async withdrawOffer(
    @Param('roundPublicId') roundPublicId: string,
    @Param('offerPublicId') offerPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      offer: await this.hosting.withdrawOffer(scope, roundPublicId, offerPublicId),
    };
  }

  @Post('rounds/:roundPublicId/bids/:bidPublicId/withdraw')
  @UseGuards(OriginGuard, SessionGuard)
  async withdrawBid(
    @Param('roundPublicId') roundPublicId: string,
    @Param('bidPublicId') bidPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return { bid: await this.hosting.withdrawBid(scope, roundPublicId, bidPublicId) };
  }

  @Post('rounds/:roundPublicId/select-host')
  @UseGuards(OriginGuard, SessionGuard)
  async selectHost(
    @Param('roundPublicId') roundPublicId: string,
    @Body(new ZodValidationPipe(selectEventHostRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = selectEventHostRequestSchema.parse(body);
    return {
      assignment: await this.hosting.selectHost(
        scope,
        roundPublicId,
        input.sourceOfferPublicId,
        input.reason,
      ),
    };
  }

  @Post('events/:eventPublicId/direct-host')
  @UseGuards(OriginGuard, SessionGuard)
  async assignDirect(
    @Param('eventPublicId') eventPublicId: string,
    @Body(new ZodValidationPipe(assignDirectEventHostRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = assignDirectEventHostRequestSchema.parse(body);
    return {
      assignment: await this.hosting.assignDirectHost(
        scope,
        eventPublicId,
        input.businessProfilePublicId,
        input.reason,
      ),
    };
  }

  @Post('assignments/:assignmentPublicId/withdraw')
  @UseGuards(OriginGuard, SessionGuard)
  async withdrawSelectedHost(
    @Param('assignmentPublicId') assignmentPublicId: string,
    @Body(new ZodValidationPipe(cancelEventHostAssignmentRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return this.hosting.withdrawSelectedHost(
      scope,
      assignmentPublicId,
      cancelEventHostAssignmentRequestSchema.parse(body).reason,
    );
  }

  @Get('assignments/:assignmentPublicId/participant-aggregate')
  @UseGuards(SessionGuard)
  async participantAggregate(
    @Param('assignmentPublicId') assignmentPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return eventHostParticipantAggregateResponseSchema.parse({
      aggregate: await this.hosting.participantAggregate(scope, assignmentPublicId),
    });
  }
}

@Controller('admin/event-hosting')
export class AdminEventHostingController {
  constructor(
    @Inject(EventHostingService) private readonly hosting: EventHostingService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Post('rounds/:roundPublicId/review')
  @UseGuards(OriginGuard, SessionGuard)
  async reviewRound(
    @Param('roundPublicId') publicId: string,
    @Body(new ZodValidationPipe(hostingReviewRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return {
      round: await this.hosting.reviewRound(
        await this.locations.buildViewerScope(auth.user.id),
        publicId,
        hostingReviewRequestSchema.parse(body),
      ),
    };
  }

  @Get('rounds')
  @UseGuards(SessionGuard)
  async rounds(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return { rounds: await this.hosting.listManagedRounds(scope) };
  }

  @Patch('settings')
  @UseGuards(OriginGuard, SessionGuard)
  async updateSettings(
    @Body(new ZodValidationPipe(updateEventHostingSettingsRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      settings: await this.hosting.updateSettings(
        scope,
        updateEventHostingSettingsRequestSchema.parse(body),
      ),
    };
  }

  @Get('rounds/:roundPublicId')
  @UseGuards(SessionGuard)
  async round(
    @Param('roundPublicId') roundPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return { round: await this.hosting.getManagedRound(scope, roundPublicId, true) };
  }

  @Post('assignments/:assignmentPublicId/cancel')
  @UseGuards(OriginGuard, SessionGuard)
  async cancelAssignment(
    @Param('assignmentPublicId') assignmentPublicId: string,
    @Body(new ZodValidationPipe(cancelEventHostAssignmentRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      assignment: await this.hosting.cancelAssignment(
        scope,
        assignmentPublicId,
        cancelEventHostAssignmentRequestSchema.parse(body).reason,
      ),
    };
  }

  @Post('assignments/:assignmentPublicId/reevaluate')
  @UseGuards(OriginGuard, SessionGuard)
  async reevaluate(
    @Param('assignmentPublicId') assignmentPublicId: string,
    @Body(new ZodValidationPipe(cancelEventHostAssignmentRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return {
      assignment: await this.hosting.reevaluateAssignment(
        scope,
        assignmentPublicId,
        cancelEventHostAssignmentRequestSchema.parse(body).reason,
      ),
    };
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
