import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  notificationOkResponseSchema,
  notificationPreferencesResponseSchema,
  notificationsQuerySchema,
  notificationsResponseSchema,
  unreadCountResponseSchema,
  updateNotificationPreferencesRequestSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(@Inject(NotificationsService) private readonly notifications: NotificationsService) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(notificationsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = notificationsQuerySchema.parse(query);
    return notificationsResponseSchema.parse(
      await this.notifications.list(auth.user.id, input.limit, input.cursor),
    );
  }

  @Get('unread-count')
  @UseGuards(SessionGuard)
  async unread(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return unreadCountResponseSchema.parse(await this.notifications.unreadCount(auth.user.id));
  }

  @Post(':publicId/read')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async read(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.notifications.markRead(auth.user.id, publicId);
    return notificationOkResponseSchema.parse({ ok: true });
  }

  @Post('read-all')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async readAll(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.notifications.readAll(auth.user.id);
    return notificationOkResponseSchema.parse({ ok: true });
  }

  @Get('preferences')
  @UseGuards(SessionGuard)
  async preferences(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return notificationPreferencesResponseSchema.parse(
      await this.notifications.preferences(auth.user.id),
    );
  }

  @Patch('preferences')
  @UseGuards(OriginGuard, SessionGuard)
  async updatePreferences(
    @Body(new ZodValidationPipe(updateNotificationPreferencesRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = updateNotificationPreferencesRequestSchema.parse(body);
    return notificationPreferencesResponseSchema.parse(
      await this.notifications.updatePreferences(auth.user.id, input),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
