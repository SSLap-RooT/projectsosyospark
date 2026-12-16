import { OriginGuard } from '../auth/origin.guard.js';
import { planUpdateSchema } from '@sosyospark/contracts';
import { Post, Body, Controller, Get, Inject, Query, Res, UseGuards } from '@nestjs/common';
import { cityDiscoverQuerySchema, cityDiscoverResponseSchema } from '@sosyospark/contracts';
import type { Response } from 'express';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DiscoverService } from './discover.service.js';

@Controller('discover')
@UseGuards(SessionGuard, MemberAccountGuard)
export class DiscoverController {
  constructor(@Inject(DiscoverService) private readonly discover: DiscoverService) {}

  @Get('preferences')
  async settings(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return this.discover.settings(auth.user.id);
  }
  @Post('preferences')
  @UseGuards(OriginGuard)
  async save(
    @CurrentAuth() auth: { user: { id: string } },
    @Body(new ZodValidationPipe(planUpdateSchema)) body: unknown,
  ) {
    return this.discover.settings(auth.user.id, planUpdateSchema.parse(body));
  }
  @Get('city')
  async city(
    @Query(new ZodValidationPipe(cityDiscoverQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    const input = cityDiscoverQuerySchema.parse(query);
    return cityDiscoverResponseSchema.parse(
      await this.discover.city(auth.user.id, input.category, input.limit, input),
    );
  }
}
