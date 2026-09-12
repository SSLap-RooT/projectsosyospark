import { Controller, Get, Inject, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import {
  systemMessageOkResponseSchema,
  systemMessageResponseSchema,
  systemMessageUnreadCountResponseSchema,
  systemMessagesQuerySchema,
  systemMessagesResponseSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SystemMessagesService } from './system-messages.service.js';

@Controller('system-messages')
export class SystemMessagesController {
  constructor(@Inject(SystemMessagesService) private readonly messages: SystemMessagesService) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(systemMessagesQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return systemMessagesResponseSchema.parse(
      await this.messages.list(auth.user.id, systemMessagesQuerySchema.parse(query)),
    );
  }

  @Get('unread-count')
  @UseGuards(SessionGuard)
  async unreadCount(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return systemMessageUnreadCountResponseSchema.parse({
      unreadCount: await this.messages.unreadCount(auth.user.id),
    });
  }

  @Post('read-all')
  @UseGuards(OriginGuard, SessionGuard)
  async readAll(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return systemMessageOkResponseSchema.parse(await this.messages.markAllRead(auth.user.id));
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return systemMessageResponseSchema.parse(await this.messages.get(auth.user.id, publicId));
  }

  @Post(':publicId/read')
  @UseGuards(OriginGuard, SessionGuard)
  async read(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return systemMessageOkResponseSchema.parse(
      await this.messages.markRead(auth.user.id, publicId),
    );
  }

  @Post(':publicId/archive')
  @UseGuards(OriginGuard, SessionGuard)
  async archive(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return systemMessageOkResponseSchema.parse(await this.messages.archive(auth.user.id, publicId));
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
