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
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  badgeDefinitionResponseSchema,
  badgeDefinitionsResponseSchema,
  memberBadgesResponseSchema,
  createBadgeDefinitionRequestSchema,
  updateBadgeDefinitionRequestSchema,
} from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { BadgesService } from './badges.service.js';

@Controller('badges')
export class BadgesController {
  constructor(@Inject(BadgesService) private readonly badges: BadgesService) {}

  @Get()
  @UseGuards(SessionGuard)
  async catalogue(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return memberBadgesResponseSchema.parse({
      badges: await this.badges.memberCatalogue(auth.user.id),
    });
  }

  @Get(':slug/icon')
  @UseGuards(SessionGuard)
  async icon(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    const result = await this.badges.iconContent(slug);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }
}

@Controller('admin/badges')
@UseGuards(SessionGuard)
export class AdminBadgesController {
  constructor(
    @Inject(BadgesService) private readonly badges: BadgesService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  async list(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return badgeDefinitionsResponseSchema.parse({ badges: await this.badges.adminList(scope) });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard)
  async create(
    @Body(new ZodValidationPipe(createBadgeDefinitionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return badgeDefinitionResponseSchema.parse({
      badge: await this.badges.adminCreate(scope, createBadgeDefinitionRequestSchema.parse(body)),
    });
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard)
  async update(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateBadgeDefinitionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return badgeDefinitionResponseSchema.parse({
      badge: await this.badges.adminUpdate(
        scope,
        publicId,
        updateBadgeDefinitionRequestSchema.parse(body),
      ),
    });
  }

  @Get(':publicId/icon')
  async previewIcon(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.badges.adminIconContent(scope, publicId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Post(':publicId/icon')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OriginGuard)
  async uploadIcon(
    @Param('publicId') publicId: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return badgeDefinitionResponseSchema.parse({
      badge: await this.badges.adminUploadIcon(scope, publicId, body, req.header('content-type')),
    });
  }
}

function setNoStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}
