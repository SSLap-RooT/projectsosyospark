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
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  broadcastInputSchema,
  broadcastSchema,
  broadcastsResponseSchema,
  contactRequestSchema,
  contactTicketsQuerySchema,
  contactThreadSchema,
  contactReplyInputSchema,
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
  async tickets(
    @CurrentAuth() auth: { user: { id: string } },
    @Query(new ZodValidationPipe(contactTicketsQuerySchema)) query: unknown,
  ) {
    return contactTicketsResponseSchema.parse(
      await this.support.tickets(auth.user.id, contactTicketsQuerySchema.parse(query)),
    );
  }

  @Get('tickets')
  @Header('Cache-Control', 'no-store')
  async mine(
    @CurrentAuth() auth: { user: { id: string } },
    @Query(new ZodValidationPipe(contactTicketsQuerySchema)) query: unknown,
  ) {
    return contactTicketsResponseSchema.parse(
      await this.support.tickets(auth.user.id, contactTicketsQuerySchema.parse(query), false),
    );
  }

  @Get('tickets/:publicId')
  @Header('Cache-Control', 'no-store')
  async thread(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
  ) {
    return contactThreadSchema.parse(await this.support.thread(auth.user.id, publicId));
  }

  @Get('admin/tickets/:publicId')
  @Header('Cache-Control', 'no-store')
  async adminThread(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
  ) {
    return contactThreadSchema.parse(await this.support.thread(auth.user.id, publicId, true));
  }

  @Post('tickets/:publicId/replies')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async reply(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Body(new ZodValidationPipe(contactReplyInputSchema)) body: unknown,
  ) {
    await this.limits.assertUserAction(auth.user.id, 'contact_reply', 40, 3600);
    return this.support.reply(auth.user.id, publicId, contactReplyInputSchema.parse(body));
  }

  @Post('admin/tickets/:publicId/replies')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async adminReply(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Body(new ZodValidationPipe(contactReplyInputSchema)) body: unknown,
  ) {
    await this.limits.assertUserAction(auth.user.id, 'contact_admin_reply', 120, 3600);
    return this.support.reply(auth.user.id, publicId, contactReplyInputSchema.parse(body), true);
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
