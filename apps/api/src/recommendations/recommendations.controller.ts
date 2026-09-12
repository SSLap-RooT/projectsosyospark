import { Body, Controller, Get, Inject, Post, Query, Res, UseGuards } from '@nestjs/common';
import {
  hideRecommendationRequestSchema,
  hideRecommendationResponseSchema,
  recommendationsQuerySchema,
  recommendationsResponseSchema,
} from '@sosyospark/contracts';
import type { SessionUser } from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { RecommendationsService } from './recommendations.service.js';

@Controller('recommendations')
@UseGuards(SessionGuard, MemberAccountGuard)
export class RecommendationsController {
  constructor(
    @Inject(RecommendationsService) private readonly recommendations: RecommendationsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(recommendationsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return recommendationsResponseSchema.parse(
      await this.recommendations.list(scope, recommendationsQuerySchema.parse(query)),
    );
  }

  @Post('hide')
  @UseGuards(OriginGuard)
  async hide(
    @Body(new ZodValidationPipe(hideRecommendationRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return hideRecommendationResponseSchema.parse(
      await this.recommendations.hide(scope, hideRecommendationRequestSchema.parse(body)),
    );
  }
}

function setNoStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}
