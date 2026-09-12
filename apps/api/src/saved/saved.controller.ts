import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  saveItemRequestSchema,
  savedEntityTypeSchema,
  savedItemsQuerySchema,
  savedItemsResponseSchema,
  savedLookupQuerySchema,
  savedOkResponseSchema,
  savedStatusBatchRequestSchema,
  savedStatusBatchResponseSchema,
  savedStatusResponseSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { z } from 'zod';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SavedService } from './saved.service.js';

const entityParamsSchema = z.object({
  entityType: savedEntityTypeSchema,
  publicId: z.string().uuid(),
});

@Controller('saved')
@UseGuards(SessionGuard, MemberAccountGuard)
export class SavedController {
  constructor(@Inject(SavedService) private readonly saved: SavedService) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(savedItemsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = savedItemsQuerySchema.parse(query);
    return savedItemsResponseSchema.parse(await this.saved.list(auth.user.id, input));
  }

  @Get('status')
  async status(
    @Query(new ZodValidationPipe(savedLookupQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = savedLookupQuerySchema.parse(query);
    return savedStatusResponseSchema.parse(
      await this.saved.status(auth.user.id, input.entityType, input.publicId),
    );
  }

  @Post('status/batch')
  @HttpCode(200)
  async batchStatus(
    @Body(new ZodValidationPipe(savedStatusBatchRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = savedStatusBatchRequestSchema.parse(body);
    return savedStatusBatchResponseSchema.parse(
      await this.saved.batchStatus(auth.user.id, input.items),
    );
  }

  @Post()
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async save(
    @Body(new ZodValidationPipe(saveItemRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = saveItemRequestSchema.parse(body);
    return savedOkResponseSchema.parse(await this.saved.save(auth.user.id, input));
  }

  @Delete(':entityType/:publicId')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async unsave(
    @Param(new ZodValidationPipe(entityParamsSchema)) params: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = entityParamsSchema.parse(params);
    return savedOkResponseSchema.parse(
      await this.saved.unsave(auth.user.id, input.entityType, input.publicId),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
