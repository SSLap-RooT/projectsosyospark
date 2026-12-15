import { Body, Controller, Get, Header, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { SessionGuard, type AuthenticatedRequest } from './session.guard.js';
import { OriginGuard } from './origin.guard.js';
import { AdminEmailService } from './admin-email.service.js';

@Controller('auth/panel-verification')
@UseGuards(OriginGuard, SessionGuard)
export class AdminEmailController {
  constructor(@Inject(AdminEmailService) private readonly service: AdminEmailService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async status(@Req() req: AuthenticatedRequest) {
    return { verified: await this.service.verified(req) };
  }
  @Post('send')
  @Header('Cache-Control', 'no-store')
  async send(@Req() req: AuthenticatedRequest) {
    await this.service.send(req);
    return { sent: true };
  }
  @Post('confirm')
  @Header('Cache-Control', 'no-store')
  async confirm(@Req() req: AuthenticatedRequest, @Body('code') code: unknown) {
    await this.service.verify(req, code);
    return { verified: true };
  }
}
