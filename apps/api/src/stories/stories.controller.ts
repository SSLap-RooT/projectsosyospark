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
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  createStoryRequestSchema,
  createStoryResponseSchema,
  getStoryResponseSchema,
  storiesResponseSchema,
  storyOkResponseSchema,
  storyViewersResponseSchema,
  uploadPostMediaResponseSchema,
} from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { LocationsService } from '../locations/locations.service.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { StoriesService } from './stories.service.js';

@Controller('stories')
@UseGuards(SessionGuard, MemberAccountGuard)
export class StoriesController {
  constructor(
    @Inject(StoriesService) private readonly stories: StoriesService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Post('media')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadMedia(
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return uploadPostMediaResponseSchema.parse(
      await this.stories.uploadMedia(auth.user.id, body, req.header('content-type')),
    );
  }

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return storiesResponseSchema.parse(await this.stories.list(scope));
  }

  @Post()
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createStoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = createStoryRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return createStoryResponseSchema.parse({ story: await this.stories.create(scope, input) });
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const session = await this.stories.getSession(scope, publicId);
    if (!session) {
      throw new HttpException(
        { code: 'STORY_NOT_FOUND', message: 'Story not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    return getStoryResponseSchema.parse(session);
  }

  @Get(':publicId/media/:mediaId')
  @UseGuards(SessionGuard)
  async media(
    @Param('publicId') publicId: string,
    @Param('mediaId') mediaId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.stories.media(scope, publicId, mediaId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':publicId/viewers')
  @UseGuards(SessionGuard)
  async viewers(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return storyViewersResponseSchema.parse(await this.stories.viewers(scope, publicId));
  }

  @Delete(':publicId')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async delete(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.stories.delete(scope, publicId);
    return storyOkResponseSchema.parse({ ok: true });
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
