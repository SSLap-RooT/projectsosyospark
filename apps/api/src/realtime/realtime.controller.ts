import { z } from 'zod';
import { OriginGuard } from '../auth/origin.guard.js';
import { PresenceService } from './presence.service.js';
import {
  Controller,
  Get,
  Inject,
  Res,
  Sse,
  UseGuards,
  Post,
  Body,
  BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import type { MessageEvent } from '@nestjs/common';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { LocationsService } from '../locations/locations.service.js';
import { RealtimeService } from './realtime.service.js';

@Controller('realtime')
export class RealtimeController {
  constructor(
    @Inject(PresenceService) private readonly presence: PresenceService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Post('presence')
  @UseGuards(OriginGuard, SessionGuard)
  async heartbeat(
    @CurrentAuth() auth: { user: { id: string } },
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const parsed = z.object({ tabId: z.string().uuid() }).strict().safeParse(body);
    if (!parsed.success) throw new BadRequestException('INVALID_PRESENCE');
    setNoStore(res);
    await this.presence.heartbeat(auth.user.id, parsed.data.tabId);
    return { ok: true };
  }

  @Get('health')
  @UseGuards(SessionGuard)
  health(@Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    return { ok: true };
  }

  @Sse('stream')
  @UseGuards(SessionGuard)
  async stream(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ): Promise<Observable<MessageEvent>> {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return this.realtime.streamFor(scope.userId, scope.provinceId);
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
