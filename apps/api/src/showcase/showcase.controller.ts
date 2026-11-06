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
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  createShowcaseConversationRequestSchema,
  createShowcaseItemRequestSchema,
  myShowcaseItemsResponseSchema,
  sendShowcaseMessageRequestSchema,
  showcaseConversationsResponseSchema,
  showcaseItemResponseSchema,
  showcaseItemsResponseSchema,
  showcaseMessagesResponseSchema,
  showcaseOkResponseSchema,
  updateShowcaseItemRequestSchema,
} from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { ShowcaseConversationService } from './showcase-conversation.service.js';
import { ShowcaseService } from './showcase.service.js';

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

@Controller('showcase')
@UseGuards(SessionGuard, MemberAccountGuard)
export class ShowcaseController {
  constructor(
    @Inject(ShowcaseService) private readonly showcase: ShowcaseService,
    @Inject(ShowcaseConversationService)
    private readonly conversations: ShowcaseConversationService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get(['items/my', 'items/mine'])
  async myItems(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.getMyItems(scope);
    return myShowcaseItemsResponseSchema.parse(result);
  }

  @Get('items/user/:username')
  async userItems(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.getPublicItems(scope, username);
    return showcaseItemsResponseSchema.parse(result);
  }

  @Get('items/:publicId')
  async getItem(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.getItemDetail(scope, publicId);
    return showcaseItemResponseSchema.parse(result);
  }

  @Post('items')
  @HttpCode(201)
  @UseGuards(OriginGuard)
  async createItem(
    @Body(new ZodValidationPipe(createShowcaseItemRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = createShowcaseItemRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.createItem(scope, input);
    return showcaseItemResponseSchema.parse(result);
  }

  @Patch('items/:publicId')
  @UseGuards(OriginGuard)
  async updateItem(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(updateShowcaseItemRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = updateShowcaseItemRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.updateItem(scope, publicId, input);
    return showcaseItemResponseSchema.parse(result);
  }

  @Post('items/:publicId/publish')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async publishItem(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.publishItem(scope, publicId);
    return showcaseItemResponseSchema.parse(result);
  }

  @Post('items/:publicId/reserve')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async reserveItem(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.reserveItem(scope, publicId);
    return showcaseItemResponseSchema.parse(result);
  }

  @Post('items/:publicId/sold')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async soldItem(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.soldItem(scope, publicId);
    return showcaseItemResponseSchema.parse(result);
  }

  @Post('items/:publicId/archive')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async archiveItem(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.archiveItem(scope, publicId);
    return showcaseItemResponseSchema.parse(result);
  }

  @Delete('items/:publicId')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async deleteItem(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.deleteItem(scope, publicId);
    return showcaseOkResponseSchema.parse(result);
  }

  @Post('items/:publicId/images')
  @HttpCode(201)
  @UseGuards(OriginGuard)
  async uploadImage(
    @Param('publicId') publicId: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return this.showcase.addImage(scope, publicId, body, req.header('content-type'));
  }

  @Delete('items/:publicId/images/:imageId')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async deleteImage(
    @Param('publicId') publicId: string,
    @Param('imageId') imageId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.deleteImage(scope, publicId, imageId);
    return showcaseOkResponseSchema.parse(result);
  }

  @Get('items/:publicId/images/:imageId')
  async getImage(
    @CurrentAuth() auth: { user: { id: string } },
    @Param('publicId') publicId: string,
    @Param('imageId') imageId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.showcase.getImageObject(scope, publicId, imageId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Post('conversations')
  @HttpCode(201)
  @UseGuards(OriginGuard)
  async createConversation(
    @Body(new ZodValidationPipe(createShowcaseConversationRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = createShowcaseConversationRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return this.conversations.createOrGetConversation(scope, input);
  }

  @Get('conversations')
  async listConversations(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.conversations.listConversations(scope);
    return showcaseConversationsResponseSchema.parse(result);
  }

  @Get('conversations/:publicId')
  async getConversation(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.conversations.getConversationMessages(scope, publicId);
    return showcaseMessagesResponseSchema.parse(result);
  }

  @Post('conversations/:publicId/messages')
  @HttpCode(201)
  @UseGuards(OriginGuard)
  async sendMessage(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(sendShowcaseMessageRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = sendShowcaseMessageRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return this.conversations.sendMessage(scope, publicId, input);
  }

  @Post('conversations/:publicId/read')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async markRead(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.conversations.markRead(scope, publicId);
    return showcaseOkResponseSchema.parse(result);
  }
}
