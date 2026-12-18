import {
  Body,
  Controller,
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
import type { Response } from 'express';
import {
  newsDecisionSchema,
  newsEligibilitySchema,
  newsHistorySchema,
  newsItemSchema,
  newsListQuerySchema,
  newsListSchema,
  newsSubmissionSchema,
  reporterDecisionSchema,
  reporterListSchema,
  reporterListQuerySchema,
} from '@sosyospark/contracts';
import type { SessionUser } from '@sosyospark/contracts';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { LocationsService } from '../locations/locations.service.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { NewsRepository } from './news.repository.js';

@Controller('news')
@UseGuards(SessionGuard, MemberAccountGuard)
export class NewsController {
  constructor(
    @Inject(NewsRepository) private readonly news: NewsRepository,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  @Get('eligibility')
  async eligibility(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return newsEligibilitySchema.parse(
      await this.news.eligibility(await this.locations.buildViewerScope(auth.user.id)),
    );
  }

  @Get('mine')
  async mine(
    @CurrentAuth() auth: { user: SessionUser },
    @Query(new ZodValidationPipe(newsListQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return newsListSchema.parse(
      await this.news.list(
        await this.locations.buildViewerScope(auth.user.id),
        newsListQuerySchema.parse(query),
      ),
    );
  }

  @Get('review/count')
  async reviewCount(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return this.news.pendingCount(await this.locations.buildViewerScope(auth.user.id));
  }

  @Get('review')
  async review(
    @CurrentAuth() auth: { user: SessionUser },
    @Query(new ZodValidationPipe(newsListQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return newsListSchema.parse(
      await this.news.list(
        await this.locations.buildViewerScope(auth.user.id),
        newsListQuerySchema.parse(query),
        true,
      ),
    );
  }

  @Get('reporters')
  async reporters(
    @CurrentAuth() auth: { user: SessionUser },
    @Query(new ZodValidationPipe(reporterListQuerySchema)) query: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return reporterListSchema.parse(
      await this.news.reporters(
        await this.locations.buildViewerScope(auth.user.id),
        reporterListQuerySchema.parse(query),
      ),
    );
  }

  @Patch('reporters/:userId/:provinceId')
  @UseGuards(OriginGuard)
  async reporter(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('provinceId', ParseUUIDPipe) provinceId: string,
    @Body(new ZodValidationPipe(reporterDecisionSchema)) body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    await this.news.setReporter(
      await this.locations.buildViewerScope(auth.user.id),
      userId,
      provinceId,
      reporterDecisionSchema.parse(body),
    );
    this.invalidate(userId);
    return { ok: true };
  }

  @Post()
  @UseGuards(OriginGuard)
  async submit(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(newsSubmissionSchema)) body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const publicId = await this.news.submit(scope, newsSubmissionSchema.parse(body));
    this.invalidate(auth.user.id);
    return newsItemSchema.parse(await this.news.detail(scope, publicId));
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard)
  async revise(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(newsSubmissionSchema)) body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.news.submit(scope, newsSubmissionSchema.parse(body), publicId);
    this.invalidate(auth.user.id);
    return newsItemSchema.parse(await this.news.detail(scope, publicId));
  }

  @Post(':publicId/decision')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async decide(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(newsDecisionSchema)) body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.news.decide(scope, publicId, newsDecisionSchema.parse(body));
    const item = await this.news.detail(scope, publicId);
    this.invalidate(item.authorUserId);
    return newsItemSchema.parse(item);
  }

  @Get(':publicId/history')
  async history(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return newsHistorySchema.parse(
      await this.news.history(await this.locations.buildViewerScope(auth.user.id), publicId),
    );
  }

  @Get(':publicId/media/:token')
  async media(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Param('token', ParseUUIDPipe) token: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    const key = await this.news.mediaKey(
      await this.locations.buildViewerScope(auth.user.id),
      publicId,
      token,
    );
    const object = await this.storage.getObject(key);
    res.setHeader('Content-Type', object.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return object.file;
  }

  private invalidate(userId: string) {
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: userId,
      type: 'notification.unread_count_invalidated',
      payload: {},
    });
  }
}
function noStore(res: Response) {
  res.setHeader('Cache-Control', 'private, no-store');
}
