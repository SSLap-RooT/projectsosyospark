import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  broadcastInputSchema,
  broadcastSchema,
  broadcastsResponseSchema,
  contactRequestSchema,
  contactTicketsResponseSchema,
  resolveContactSchema,
} from '@sosyospark/contracts';
import { OriginGuard } from '../auth/origin.guard.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SupportService } from './support.service.js';

@Controller('support')
@UseGuards(SessionGuard)
export class SupportController {
  constructor(
    @Inject(SupportService) private readonly support: SupportService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  @Post('contact')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async contact(
    @CurrentAuth() auth: { user: { id: string } },
    @Body(new ZodValidationPipe(contactRequestSchema)) body: unknown,
  ) {
    await this.limits.assertUserAction(auth.user.id, 'contact', 5, 3600);
    return this.support.contact(auth.user.id, contactRequestSchema.parse(body));
  }

  @Get('admin/tickets')
  @Header('Cache-Control', 'no-store')
  async tickets(@CurrentAuth() auth: { user: { id: string } }) {
    return contactTicketsResponseSchema.parse(await this.support.tickets(auth.user.id));
  }

  @Patch('admin/tickets/:publicId')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async resolve(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Body(new ZodValidationPipe(resolveContactSchema)) body: unknown,
  ) {
    return this.support.resolve(auth.user.id, publicId, resolveContactSchema.parse(body).resolved);
  }

  @Get('admin/broadcasts')
  @Header('Cache-Control', 'no-store')
  async broadcasts(@CurrentAuth() auth: { user: { id: string } }) {
    return broadcastsResponseSchema.parse(await this.support.broadcasts(auth.user.id));
  }

  @Post('admin/broadcasts')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async broadcast(
    @CurrentAuth() auth: { user: { id: string } },
    @Body(new ZodValidationPipe(broadcastInputSchema)) body: unknown,
  ) {
    await this.limits.assertUserAction(auth.user.id, 'broadcast', 10, 3600);
    return broadcastSchema.parse(
      await this.support.broadcast(auth.user.id, broadcastInputSchema.parse(body)),
    );
  }
}
