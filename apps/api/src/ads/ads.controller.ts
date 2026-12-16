import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  activateAdCampaignSchema,
  adCampaignResponseSchema,
  adCampaignsResponseSchema,
  adDeliveryResponseSchema,
  adPlacementResponseSchema,
  adPricingResponseSchema,
  createAdCampaignSchema,
  rejectAdCampaignSchema,
  updateAdCampaignSchema,
  updateAdPricingRuleSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import type { Request } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { AdsService } from './ads.service.js';

@Controller('ads')
export class AdsController {
  constructor(
    @Inject(AdsService) private readonly ads: AdsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('pricing')
  @UseGuards(SessionGuard)
  async pricing(@Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    return adPricingResponseSchema.parse({ pricing: await this.ads.pricing() });
  }

  @Post()
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createAdCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adCampaignResponseSchema.parse(
      await this.ads.create(auth.user.id, createAdCampaignSchema.parse(body)),
    );
  }

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adCampaignsResponseSchema.parse({
      totals: await this.ads.totals(auth.user.id),
      campaigns: await this.ads.mine(auth.user.id),
    });
  }

  @Get('placement/rail')
  @UseGuards(SessionGuard)
  async rail(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adPlacementResponseSchema.parse({ ads: await this.ads.placementForScope(scope, 2) });
  }

  @Post(':publicId/impression')
  @UseGuards(OriginGuard, SessionGuard)
  async impression(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adDeliveryResponseSchema.parse(await this.ads.recordImpression(scope, publicId));
  }

  @Post(':publicId/click')
  @UseGuards(OriginGuard, SessionGuard)
  async click(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adDeliveryResponseSchema.parse(await this.ads.recordClick(scope, publicId));
  }

  @Get(':publicId/image')
  @UseGuards(SessionGuard)
  async image(
    @Param('publicId') publicId: string,
    @Query('variant') variant: string | undefined,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const object = await this.ads.publicImage(
      scope,
      publicId,
      variant === 'mobile' ? 'mobile' : 'desktop',
    );
    res.setHeader('Content-Type', object.contentType);
    return object.file;
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adCampaignResponseSchema.parse({ campaign: await this.ads.get(auth.user.id, publicId) });
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateAdCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adCampaignResponseSchema.parse({
      campaign: await this.ads.update(auth.user.id, publicId, updateAdCampaignSchema.parse(body)),
    });
  }

  @Post(':publicId/image')
  @UseGuards(OriginGuard, SessionGuard)
  async uploadImage(
    @Param('publicId') publicId: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return adCampaignResponseSchema.parse({
      campaign: await this.ads.uploadImage(
        auth.user.id,
        publicId,
        body,
        req.header('content-type'),
      ),
    });
  }

  @Delete(':publicId/image')
  @UseGuards(OriginGuard, SessionGuard)
  async removeImage(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adCampaignResponseSchema.parse({
      campaign: await this.ads.removeImage(auth.user.id, publicId),
    });
  }

  @Post(':publicId/submit')
  @UseGuards(OriginGuard, SessionGuard)
  async submit(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adCampaignResponseSchema.parse({
      campaign: await this.ads.submit(auth.user.id, publicId),
    });
  }

  @Post(':publicId/activate')
  @UseGuards(OriginGuard, SessionGuard)
  async activate(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(activateAdCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adCampaignResponseSchema.parse({
      campaign: await this.ads.activate(
        auth.user.id,
        publicId,
        activateAdCampaignSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/cancel')
  @UseGuards(OriginGuard, SessionGuard)
  async cancel(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return this.ads.cancel(auth.user.id, publicId);
  }
}

@Controller('admin/ads')
export class AdminAdsController {
  constructor(
    @Inject(AdsService) private readonly ads: AdsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('pending')
  @UseGuards(SessionGuard)
  async pending(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adCampaignsResponseSchema.parse({ campaigns: await this.ads.pending(scope) });
  }

  @Post(':publicId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approve(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adCampaignResponseSchema.parse({ campaign: await this.ads.approve(scope, publicId) });
  }

  @Post(':publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async reject(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(rejectAdCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adCampaignResponseSchema.parse({
      campaign: await this.ads.reject(scope, publicId, rejectAdCampaignSchema.parse(body).reason),
    });
  }

  @Post(':publicId/suspend')
  @UseGuards(OriginGuard, SessionGuard)
  async suspend(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adCampaignResponseSchema.parse({ campaign: await this.ads.suspend(scope, publicId) });
  }

  @Get('pricing')
  @UseGuards(SessionGuard)
  async pricing(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.ads.assertSuperAdminForRead(auth.user.id);
    return adPricingResponseSchema.parse({ pricing: await this.ads.pricing(true) });
  }

  @Patch('pricing/:publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updatePricing(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateAdPricingRuleSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adPricingResponseSchema.parse({
      pricing: await this.ads.updatePricing(
        auth.user.id,
        publicId,
        updateAdPricingRuleSchema.parse(body),
      ),
    });
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
