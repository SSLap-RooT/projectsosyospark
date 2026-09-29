import { Body, Controller, Get, Inject, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import {
  premiumHistoryResponseSchema,
  premiumPlansResponseSchema,
  premiumSettingsResponseSchema,
  premiumStatusResponseSchema,
  purchasePremiumRequestSchema,
  purchasePremiumResponseSchema,
  updatePremiumPlanSchema,
  updatePremiumSettingsSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PremiumService } from './premium.service.js';

@Controller('premium')
export class PremiumController {
  constructor(@Inject(PremiumService) private readonly premium: PremiumService) {}

  @Get('plans')
  async plans() {
    return premiumPlansResponseSchema.parse({ plans: await this.premium.plans() });
  }

  @Get('status')
  @UseGuards(SessionGuard, MemberAccountGuard)
  async status(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return premiumStatusResponseSchema.parse({ status: await this.premium.status(auth.user.id) });
  }

  @Post('purchase')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async purchase(
    @Body(new ZodValidationPipe(purchasePremiumRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const result = await this.premium.purchase(
      auth.user.id,
      purchasePremiumRequestSchema.parse(body),
    );
    return purchasePremiumResponseSchema.parse(result);
  }

  @Get('history')
  @UseGuards(SessionGuard, MemberAccountGuard)
  async history(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return premiumHistoryResponseSchema.parse({
      history: await this.premium.history(auth.user.id),
    });
  }
}

@Controller('admin/premium')
export class AdminPremiumController {
  constructor(@Inject(PremiumService) private readonly premium: PremiumService) {}

  @Get('settings')
  @UseGuards(SessionGuard)
  async settings(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return premiumSettingsResponseSchema.parse({
      settings: await this.premium.settingsForAdmin(auth.user.id),
    });
  }

  @Patch('settings')
  @UseGuards(OriginGuard, SessionGuard)
  async updateSettings(
    @Body(new ZodValidationPipe(updatePremiumSettingsSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return premiumSettingsResponseSchema.parse({
      settings: await this.premium.updateSettings(
        auth.user.id,
        updatePremiumSettingsSchema.parse(body),
      ),
    });
  }

  @Get('plans')
  @UseGuards(SessionGuard)
  async plans(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.premium.updateSettings(auth.user.id, {});
    return premiumPlansResponseSchema.parse({ plans: await this.premium.plans(true) });
  }

  @Patch('plans/:publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async updatePlan(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updatePremiumPlanSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return premiumPlansResponseSchema.parse({
      plans: await this.premium.updatePlan(
        auth.user.id,
        publicId,
        updatePremiumPlanSchema.parse(body),
      ),
    });
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
