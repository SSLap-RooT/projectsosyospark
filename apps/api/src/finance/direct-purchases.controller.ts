import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { directPurchaseSchema } from '@sosyospark/contracts/finance';
import { participationAccountResponseSchema } from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { FinanceService } from './finance.service.js';
import { DirectPurchasesService } from './direct-purchases.service.js';

@Controller('purchases')
@UseGuards(SessionGuard)
export class DirectPurchasesController {
  constructor(@Inject(FinanceService) private readonly finance: FinanceService) {}

  @Post()
  @UseGuards(OriginGuard)
  async create(
    @Body(new ZodValidationPipe(directPurchaseSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return this.finance.createDirectPurchase(
      auth.user.id,
      directPurchaseSchema.parse(body),
      req.ip,
    );
  }

  @Get(':publicId')
  async result(
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return this.finance.walletPaymentResult(auth.user.id, publicId);
  }
}

@Controller('organizations/:publicId/participation-rights')
@UseGuards(SessionGuard)
export class ParticipationRightsController {
  constructor(@Inject(DirectPurchasesService) private readonly purchases: DirectPurchasesService) {}
  @Get()
  async get(
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return participationAccountResponseSchema.parse(
      await this.purchases.account(auth.user.id, publicId),
    );
  }
}
