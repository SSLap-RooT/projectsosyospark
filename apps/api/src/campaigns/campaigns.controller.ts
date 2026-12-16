import {
  Body,
  Controller,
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
  createPromoCampaignSchema,
  promoCampaignResponseSchema,
  promoCampaignsQuerySchema,
  promoCampaignsResponseSchema,
  promoParticipationResponseSchema,
  promoParticipationsResponseSchema,
  promoRedeemLookupResponseSchema,
  redeemPromoCampaignSchema,
  rejectPromoCampaignSchema,
  reviewPromoCampaignSchema,
  updatePromoCampaignSchema,
} from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { CampaignsService } from './campaigns.service.js';

const manageQuerySchema = z.object({
  profile: z.string().uuid().optional(),
  active: z.literal('1').optional(),
  organizationPublicId: z.string().uuid(),
});

@Controller('campaigns')
export class CampaignsController {
  constructor(
    @Inject(CampaignsService) private readonly campaigns: CampaignsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(promoCampaignsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return promoCampaignsResponseSchema.parse(
      await this.campaigns.listPublic(scope, promoCampaignsQuerySchema.parse(query)),
    );
  }

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoParticipationsResponseSchema.parse(
      await this.campaigns.myParticipations(auth.user.id),
    );
  }

  @Get('manage')
  @UseGuards(SessionGuard)
  async manage(
    @Query(new ZodValidationPipe(manageQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const parsed = manageQuerySchema.parse(query);
    return promoCampaignsResponseSchema.parse(
      await this.campaigns.manageList(
        auth.user.id,
        parsed.organizationPublicId,
        parsed.profile,
        parsed.active === '1',
      ),
    );
  }

  @Get('participations/:publicId')
  @UseGuards(SessionGuard)
  async participation(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoParticipationResponseSchema.parse(
      await this.campaigns.getParticipation(auth.user.id, publicId),
    );
  }

  @Get('redeem/:code')
  @UseGuards(SessionGuard)
  async lookup(
    @Param('code') code: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoRedeemLookupResponseSchema.parse(
      await this.campaigns.lookupCode(auth.user.id, code),
    );
  }

  @Post('redeem')
  @UseGuards(OriginGuard, SessionGuard)
  async redeem(
    @Body(new ZodValidationPipe(redeemPromoCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoParticipationResponseSchema.parse(
      await this.campaigns.redeem(auth.user.id, redeemPromoCampaignSchema.parse(body).code),
    );
  }

  @Post()
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createPromoCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoCampaignResponseSchema.parse(
      await this.campaigns.create(auth.user.id, createPromoCampaignSchema.parse(body)),
    );
  }

  @Get(':publicId/image')
  @UseGuards(SessionGuard)
  async image(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const object = await this.campaigns.publicImage(scope, publicId);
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
    const scope = await this.locations.buildViewerScope(auth.user.id);
    try {
      return promoCampaignResponseSchema.parse(await this.campaigns.getPublic(scope, publicId));
    } catch {
      return promoCampaignResponseSchema.parse(
        await this.campaigns.getManaged(auth.user.id, publicId),
      );
    }
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updatePromoCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoCampaignResponseSchema.parse({
      campaign: (
        await this.campaigns.update(auth.user.id, publicId, updatePromoCampaignSchema.parse(body))
      ).campaign,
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
    return promoCampaignResponseSchema.parse(
      await this.campaigns.uploadImage(auth.user.id, publicId, body, req.header('content-type')),
    );
  }

  @Post(':publicId/submit')
  @UseGuards(OriginGuard, SessionGuard)
  async submit(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoCampaignResponseSchema.parse(await this.campaigns.submit(auth.user.id, publicId));
  }

  @Post(':publicId/join')
  @UseGuards(OriginGuard, SessionGuard)
  async join(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return promoParticipationResponseSchema.parse(await this.campaigns.join(scope, publicId));
  }

  @Post(':publicId/pause')
  @UseGuards(OriginGuard, SessionGuard)
  async pause(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoCampaignResponseSchema.parse(await this.campaigns.pause(auth.user.id, publicId));
  }

  @Post(':publicId/resume')
  @UseGuards(OriginGuard, SessionGuard)
  async resume(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoCampaignResponseSchema.parse(await this.campaigns.resume(auth.user.id, publicId));
  }

  @Post(':publicId/archive')
  @UseGuards(OriginGuard, SessionGuard)
  async archive(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return promoCampaignResponseSchema.parse(await this.campaigns.archive(auth.user.id, publicId));
  }
}

@Controller('admin/campaigns')
export class AdminCampaignsController {
  constructor(
    @Inject(CampaignsService) private readonly campaigns: CampaignsService,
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
    return promoCampaignsResponseSchema.parse(await this.campaigns.pending(scope));
  }

  @Post(':publicId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approve(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(reviewPromoCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return promoCampaignResponseSchema.parse(
      await this.campaigns.approve(scope, publicId, reviewPromoCampaignSchema.parse(body).revision),
    );
  }

  @Post(':publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async reject(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(rejectPromoCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = rejectPromoCampaignSchema.parse(body);
    return promoCampaignResponseSchema.parse(
      await this.campaigns.reject(scope, publicId, input.reason, input.revision),
    );
  }

  @Post(':publicId/request-changes')
  @UseGuards(OriginGuard, SessionGuard)
  async requestChanges(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(rejectPromoCampaignSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = rejectPromoCampaignSchema.parse(body);
    return promoCampaignResponseSchema.parse(
      await this.campaigns.requestChanges(scope, publicId, input.reason, input.revision),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
