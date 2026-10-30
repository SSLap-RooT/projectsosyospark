import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  businessReviewsResponseSchema,
  createReviewSchema,
  eventReviewsResponseSchema,
  reviewInputSchema,
  reviewResponseSchema,
  reviewsQuerySchema,
  type SessionUser,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { ReviewsRepository } from './reviews.repository.js';

@Controller()
@UseGuards(SessionGuard)
export class ReviewsController {
  constructor(
    @Inject(ReviewsRepository) private readonly reviews: ReviewsRepository,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  @Get('events/:slug/reviews')
  async event(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(reviewsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    return eventReviewsResponseSchema.parse(
      await this.reviews.event(
        await this.locations.buildViewerScopeFromSession(auth.user),
        slug,
        reviewsQuerySchema.parse(query),
      ),
    );
  }
  @Get('organizations/:slug/reviews')
  async business(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(reviewsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    return businessReviewsResponseSchema.parse(
      await this.reviews.businessReviews(
        await this.locations.buildViewerScopeFromSession(auth.user),
        slug,
        reviewsQuerySchema.parse(query),
      ),
    );
  }
  @Post('events/:slug/reviews')
  @UseGuards(OriginGuard)
  async create(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(createReviewSchema)) input: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    await this.moderation.assertMutationAllowed(auth.user.id, 'commenting');
    return reviewResponseSchema.parse(
      await this.reviews.create(
        await this.locations.buildViewerScopeFromSession(auth.user),
        slug,
        createReviewSchema.parse(input),
      ),
    );
  }
  @Patch('reviews/:publicId')
  @UseGuards(OriginGuard)
  async update(
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Body(new ZodValidationPipe(reviewInputSchema)) input: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    await this.moderation.assertMutationAllowed(auth.user.id, 'commenting');
    return reviewResponseSchema.parse(
      await this.reviews.update(
        await this.locations.buildViewerScopeFromSession(auth.user),
        publicId,
        reviewInputSchema.parse(input),
      ),
    );
  }
  @Delete('reviews/:publicId')
  @UseGuards(OriginGuard)
  @HttpCode(200)
  async delete(
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    return this.reviews.delete(
      await this.locations.buildViewerScopeFromSession(auth.user),
      publicId,
    );
  }
}
