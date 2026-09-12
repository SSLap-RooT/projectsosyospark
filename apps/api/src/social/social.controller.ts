import {
  Controller,
  Delete,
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
  friendRequestResponseSchema,
  friendRequestsResponseSchema,
  friendsResponseSchema,
  getPublicUserProfileResponseSchema,
  peopleDiscoverQuerySchema,
  peopleDiscoverResponseSchema,
  profileEventsResponseSchema,
  profileGroupsResponseSchema,
  socialCursorQuerySchema,
  socialOkResponseSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SocialService } from './social.service.js';

@Controller()
@UseGuards(SessionGuard, MemberAccountGuard)
export class SocialController {
  constructor(@Inject(SocialService) private readonly social: SocialService) {}

  @Get('users/:username')
  @UseGuards(SessionGuard)
  async profile(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const user = await this.social.getPublicProfile(auth.user.id, username);
    return getPublicUserProfileResponseSchema.parse({ user });
  }

  @Post('users/:username/friend-request')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async friendRequest(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const request = await this.social.sendFriendRequest(auth.user.id, username);
    return friendRequestResponseSchema.parse({ request });
  }

  @Delete('friend-requests/:publicId')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async cancelRequest(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.cancelRequest(auth.user.id, publicId);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Post('friend-requests/:publicId/accept')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async acceptRequest(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.acceptRequest(auth.user.id, publicId);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Post('friend-requests/:publicId/reject')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async rejectRequest(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.rejectRequest(auth.user.id, publicId);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Get('friends')
  @UseGuards(SessionGuard)
  async friends(
    @Query(new ZodValidationPipe(socialCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = socialCursorQuerySchema.parse(query);
    return friendsResponseSchema.parse(
      await this.social.listOwnFriends(auth.user.id, input.limit, input.cursor),
    );
  }

  @Get('friend-requests/incoming')
  @UseGuards(SessionGuard)
  async incoming(
    @Query(new ZodValidationPipe(socialCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = socialCursorQuerySchema.parse(query);
    return friendRequestsResponseSchema.parse(
      await this.social.listRequests('incoming', auth.user.id, input.limit, input.cursor),
    );
  }

  @Get('friend-requests/outgoing')
  @UseGuards(SessionGuard)
  async outgoing(
    @Query(new ZodValidationPipe(socialCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = socialCursorQuerySchema.parse(query);
    return friendRequestsResponseSchema.parse(
      await this.social.listRequests('outgoing', auth.user.id, input.limit, input.cursor),
    );
  }

  @Delete('friends/:username')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async removeFriend(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.removeFriend(auth.user.id, username);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Post('users/:username/block')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async block(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.blockUser(auth.user.id, username);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Delete('users/:username/block')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async unblock(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.unblockUser(auth.user.id, username);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Post('users/:username/mute')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async mute(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.muteUser(auth.user.id, username);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Delete('users/:username/mute')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async unmute(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.social.unmuteUser(auth.user.id, username);
    return socialOkResponseSchema.parse({ ok: true });
  }

  @Get('users/:username/friends')
  @UseGuards(SessionGuard)
  async userFriends(
    @Param('username') username: string,
    @Query(new ZodValidationPipe(socialCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = socialCursorQuerySchema.parse(query);
    return friendsResponseSchema.parse(
      await this.social.listUserFriends(auth.user.id, username, input.limit, input.cursor),
    );
  }

  @Get('users/:username/groups')
  @UseGuards(SessionGuard)
  async userGroups(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return profileGroupsResponseSchema.parse(
      await this.social.publicGroups(auth.user.id, username, 30),
    );
  }

  @Get('users/:username/events')
  @UseGuards(SessionGuard)
  async userEvents(
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return profileEventsResponseSchema.parse(
      await this.social.publicEvents(auth.user.id, username, 30),
    );
  }
}

@Controller('people')
@UseGuards(SessionGuard, MemberAccountGuard)
export class PeopleController {
  constructor(@Inject(SocialService) private readonly social: SocialService) {}

  @Get('discover')
  @UseGuards(SessionGuard)
  async discover(
    @Query(new ZodValidationPipe(peopleDiscoverQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = peopleDiscoverQuerySchema.parse(query);
    return peopleDiscoverResponseSchema.parse(
      await this.social.discover(auth.user.id, input.filter, input.limit, input.cursor),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
