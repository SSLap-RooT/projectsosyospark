import {
  Body,
  Controller,
  Delete,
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
  createGroupChannelSchema,
  groupChannelResponseSchema,
  groupChannelsResponseSchema,
  groupChatMessageResponseSchema,
  groupChatMessagesQuerySchema,
  groupChatMessagesResponseSchema,
  groupChatOkResponseSchema,
  groupChatRoomsResponseSchema,
  sendGroupChatMessageSchema,
  updateGroupChannelSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { GroupChatService } from './group-chat.service.js';

@Controller()
@UseGuards(SessionGuard, MemberAccountGuard)
export class GroupChatController {
  constructor(@Inject(GroupChatService) private readonly chat: GroupChatService) {}

  @Get('group-chats')
  async rooms(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return groupChatRoomsResponseSchema.parse(await this.chat.listRooms(auth.user.id));
  }

  @Get('groups/:slug/channels')
  async channels(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return groupChannelsResponseSchema.parse(await this.chat.listChannels(auth.user.id, slug));
  }

  @Post('groups/:slug/channels')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async createChannel(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(createGroupChannelSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = createGroupChannelSchema.parse(body);
    return groupChannelResponseSchema.parse(
      await this.chat.createChannel(auth.user.id, slug, input.slug, input.topic ?? null),
    );
  }

  @Patch('groups/:slug/channels/:channelSlug')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async updateChannel(
    @Param('slug') slug: string,
    @Param('channelSlug') channelSlug: string,
    @Body(new ZodValidationPipe(updateGroupChannelSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = updateGroupChannelSchema.parse(body);
    return groupChannelResponseSchema.parse(
      await this.chat.updateChannel(auth.user.id, slug, channelSlug, {
        ...(input.topic !== undefined ? { topic: input.topic } : {}),
        ...(input.status ? { status: input.status } : {}),
      }),
    );
  }

  @Get('groups/:slug/channels/:channelSlug/messages')
  async messages(
    @Param('slug') slug: string,
    @Param('channelSlug') channelSlug: string,
    @Query(new ZodValidationPipe(groupChatMessagesQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = groupChatMessagesQuerySchema.parse(query);
    return groupChatMessagesResponseSchema.parse(
      await this.chat.messages(auth.user.id, slug, channelSlug, input.limit, input.cursor),
    );
  }

  @Post('groups/:slug/channels/:channelSlug/messages')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async send(
    @Param('slug') slug: string,
    @Param('channelSlug') channelSlug: string,
    @Body(new ZodValidationPipe(sendGroupChatMessageSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = sendGroupChatMessageSchema.parse(body);
    return groupChatMessageResponseSchema.parse(
      await this.chat.send(auth.user.id, slug, channelSlug, input.body, input.replyToPublicId),
    );
  }

  @Post('groups/:slug/channels/:channelSlug/read')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async read(
    @Param('slug') slug: string,
    @Param('channelSlug') channelSlug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return groupChatOkResponseSchema.parse(
      await this.chat.markRead(auth.user.id, slug, channelSlug),
    );
  }

  @Delete('groups/:slug/channels/:channelSlug/messages/:publicId')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async moderate(
    @Param('slug') slug: string,
    @Param('channelSlug') channelSlug: string,
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return groupChatOkResponseSchema.parse(
      await this.chat.moderateMessage(auth.user.id, slug, channelSlug, publicId),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
