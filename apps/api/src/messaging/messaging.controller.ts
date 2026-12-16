import {
  Body,
  BadRequestException,
  Controller,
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
  createDmConversationSchema,
  dmConversationResponseSchema,
  dmConversationsQuerySchema,
  dmConversationsResponseSchema,
  dmMessageResponseSchema,
  dmMessagesQuerySchema,
  dmMessagesResponseSchema,
  dmOkResponseSchema,
  markDmReadSchema,
  messageUnreadCountsSchema,
  sendDmMessageSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { MessagingService } from './messaging.service.js';

@Controller()
@UseGuards(SessionGuard, MemberAccountGuard)
export class MessagingController {
  constructor(@Inject(MessagingService) private readonly messaging: MessagingService) {}

  @Get('messages/unread-counts')
  async unreadCounts(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return messageUnreadCountsSchema.parse(await this.messaging.unreadCounts(auth.user.id));
  }

  @Get('conversations')
  async list(
    @Query(new ZodValidationPipe(dmConversationsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = dmConversationsQuerySchema.parse(query);
    return dmConversationsResponseSchema.parse(
      await this.messaging.list(auth.user.id, input.limit, input.cursor, input.q),
    );
  }

  @Post('conversations')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async open(
    @Body(new ZodValidationPipe(createDmConversationSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = createDmConversationSchema.parse(body);
    return dmConversationResponseSchema.parse({
      conversation: await this.messaging.open(auth.user.id, input.username),
    });
  }

  @Post('events/:slug/conversation')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async openEvent(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return dmConversationResponseSchema.parse({
      conversation: await this.messaging.openEvent(auth.user.id, slug),
    });
  }

  @Get('conversations/:publicId')
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return dmConversationResponseSchema.parse({
      conversation: await this.messaging.get(auth.user.id, publicId),
    });
  }

  @Get('conversations/:publicId/messages')
  async messages(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(dmMessagesQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = dmMessagesQuerySchema.parse(query);
    return dmMessagesResponseSchema.parse(
      await this.messaging.messages(auth.user.id, publicId, input.limit, input.cursor),
    );
  }

  @Post('conversations/:publicId/messages')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async send(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(sendDmMessageSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = sendDmMessageSchema.parse(body);
    return dmMessageResponseSchema.parse(
      await this.messaging.send(auth.user.id, publicId, input.body),
    );
  }

  @Post('conversations/:publicId/read')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async read(
    @Param('publicId') publicId: string,
    @Body() body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = markDmReadSchema.safeParse(body ?? {});
    if (!input.success) throw new BadRequestException('INVALID_READ_MARKER');
    return dmOkResponseSchema.parse(
      await this.messaging.markRead(auth.user.id, publicId, input.data.messagePublicId),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
