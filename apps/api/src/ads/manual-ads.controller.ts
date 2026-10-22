import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
  adBusinessesResponseSchema,
  manualAdInputSchema,
  manualAdsResponseSchema,
} from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { ManualAdsService } from './manual-ads.service.js';

@Controller('manual-ads')
@UseGuards(SessionGuard)
export class ManualAdsController {
  constructor(
    @Inject(ManualAdsService) private readonly ads: ManualAdsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('admin')
  @Header('Cache-Control', 'no-store')
  async list(@CurrentAuth() auth: { user: { id: string } }) {
    return manualAdsResponseSchema.parse(
      await this.ads.list(await this.locations.buildViewerScope(auth.user.id)),
    );
  }

  @Get('admin/businesses')
  @Header('Cache-Control', 'no-store')
  async businesses(@CurrentAuth() auth: { user: { id: string } }) {
    return adBusinessesResponseSchema.parse(await this.ads.businesses(auth.user.id));
  }

  @Post('admin')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async create(
    @CurrentAuth() auth: { user: { id: string } },
    @Body(new ZodValidationPipe(manualAdInputSchema)) body: unknown,
  ) {
    return this.ads.save(auth.user.id, manualAdInputSchema.parse(body));
  }

  @Patch('admin/:publicId')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async update(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Body(new ZodValidationPipe(manualAdInputSchema)) body: unknown,
  ) {
    return this.ads.save(auth.user.id, manualAdInputSchema.parse(body), publicId);
  }

  @Delete('admin/:publicId')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async remove(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
  ) {
    return this.ads.remove(auth.user.id, publicId);
  }

  @Post('admin/:publicId/image')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async upload(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Req() req: Request,
  ) {
    return this.ads.upload(
      auth.user.id,
      publicId,
      Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0),
      req.header('content-type'),
    );
  }

  @Get(':publicId/image')
  @Header('Cache-Control', 'no-store')
  async image(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Query('variant') variant: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const object = await this.ads.image(
      await this.locations.buildViewerScope(auth.user.id),
      publicId,
      variant === 'mobile',
    );
    res.setHeader('Content-Type', object.contentType);
    return object.file;
  }
}
