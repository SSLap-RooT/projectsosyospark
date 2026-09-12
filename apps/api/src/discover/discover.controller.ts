import { Controller, Get, Inject, Query, Res, UseGuards } from '@nestjs/common';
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

  @Get('city')
  async city(
    @Query(new ZodValidationPipe(cityDiscoverQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    const input = cityDiscoverQuerySchema.parse(query);
    return cityDiscoverResponseSchema.parse(
      await this.discover.city(auth.user.id, input.category, input.limit),
    );
  }
}
