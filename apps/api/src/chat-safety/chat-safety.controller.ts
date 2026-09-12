import { Body, Controller, Get, Inject, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import {
  chatBlockedTermResponseSchema,
  chatBlockedTermsResponseSchema,
  createChatBlockedTermSchema,
  updateChatBlockedTermSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { ChatSafetyService } from './chat-safety.service.js';

@Controller('admin/moderation/chat-rules')
@UseGuards(SessionGuard)
export class AdminChatRulesController {
  constructor(
    @Inject(ChatSafetyService) private readonly safety: ChatSafetyService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  async list(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return chatBlockedTermsResponseSchema.parse(await this.safety.listTerms(scope));
  }

  @Post()
  @UseGuards(OriginGuard)
  async create(
    @Body(new ZodValidationPipe(createChatBlockedTermSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return chatBlockedTermResponseSchema.parse(
      await this.safety.createTerm(scope, createChatBlockedTermSchema.parse(body)),
    );
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard)
  async update(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateChatBlockedTermSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return chatBlockedTermResponseSchema.parse(
      await this.safety.updateTerm(scope, publicId, updateChatBlockedTermSchema.parse(body)),
    );
  }
}

function setNoStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}
