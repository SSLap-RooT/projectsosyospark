import { Body, Controller, Get, Header, Inject, Param, Patch, UseGuards } from '@nestjs/common';
import {
  passportResponseSchema,
  updatePassportVisibilitySchema,
  updatePassportShareSchema,
  passportShareStateSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import { z } from 'zod';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PassportService } from './passport.service.js';
import { PassportShareService } from './passport-share.service.js';

@Controller('passport')
@UseGuards(SessionGuard)
export class PassportController {
  constructor(
    @Inject(PassportService) private readonly passport: PassportService,
    @Inject(PassportShareService) private readonly sharing: PassportShareService,
  ) {}

  @Patch('me/share')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'no-store')
  async share(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(updatePassportShareSchema)) body: unknown,
  ) {
    return passportShareStateSchema.parse(
      await this.sharing.setShare(auth.user.id, updatePassportShareSchema.parse(body).enabled),
    );
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(@CurrentAuth() auth: { user: SessionUser }) {
    return passportResponseSchema.parse(
      await this.passport.get(auth.user, auth.user.profile.username),
    );
  }

  @Get('users/:username')
  @Header('Cache-Control', 'no-store')
  async user(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('username', new ZodValidationPipe(z.string().min(1).max(32))) username: string,
  ) {
    return passportResponseSchema.parse(await this.passport.get(auth.user, username));
  }

  @Patch('me/visibility')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'no-store')
  async visibility(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(updatePassportVisibilitySchema)) body: unknown,
  ) {
    return this.passport.setVisibility(
      auth.user.id,
      updatePassportVisibilitySchema.parse(body).visibility,
    );
  }
}
