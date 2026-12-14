import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  adminActionOkResponseSchema,
  profileChangeQueueSchema,
  profileChangeDecisionSchema,
  adminUserBadgesResponseSchema,
  adminUserManagementResponseSchema,
  adminUserPostsQuerySchema,
  adminUserPostsResponseSchema,
  assignAdminUserBadgeSchema,
  grantAdminPremiumSchema,
  removeAdminUserPostSchema,
  revokeAdminPremiumSchema,
  sendAdminSystemMessageSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { AdminUsersService } from './admin-users.service.js';

@Controller('admin/users')
@UseGuards(SessionGuard)
export class AdminUsersController {
  constructor(
    @Inject(AdminUsersService) private readonly users: AdminUsersService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('profile-changes/pending')
  async changes(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return profileChangeQueueSchema.parse(
      await this.users.profileChanges(await this.locations.buildViewerScope(auth.user.id)),
    );
  }

  @Post('profile-changes/:id')
  @UseGuards(OriginGuard)
  async reviewChange(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(profileChangeDecisionSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    const { decision } = profileChangeDecisionSchema.parse(body);
    return this.users.reviewProfileChange(
      await this.locations.buildViewerScope(auth.user.id),
      id,
      decision,
    );
  }

  @Get(':userId/management')
  async detail(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return adminUserManagementResponseSchema.parse(
      await this.users.detail(await this.locations.buildViewerScope(auth.user.id), userId),
    );
  }

  @Post(':userId/system-messages')
  @UseGuards(OriginGuard)
  async message(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(sendAdminSystemMessageSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return adminActionOkResponseSchema.parse(
      await this.users.sendSystemMessage(
        await this.locations.buildViewerScope(auth.user.id),
        userId,
        sendAdminSystemMessageSchema.parse(body),
      ),
    );
  }

  @Post(':userId/premium')
  @UseGuards(OriginGuard)
  async grantPremium(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(grantAdminPremiumSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return adminActionOkResponseSchema.parse(
      await this.users.grantPremium(
        await this.locations.buildViewerScope(auth.user.id),
        userId,
        grantAdminPremiumSchema.parse(body),
      ),
    );
  }

  @Delete(':userId/premium')
  @UseGuards(OriginGuard)
  async revokePremium(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(revokeAdminPremiumSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return adminActionOkResponseSchema.parse(
      await this.users.revokePremium(
        await this.locations.buildViewerScope(auth.user.id),
        userId,
        revokeAdminPremiumSchema.parse(body),
      ),
    );
  }

  @Post(':userId/badges')
  @UseGuards(OriginGuard)
  async assignBadge(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body(new ZodValidationPipe(assignAdminUserBadgeSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return adminUserBadgesResponseSchema.parse(
      await this.users.assignBadge(
        await this.locations.buildViewerScope(auth.user.id),
        userId,
        assignAdminUserBadgeSchema.parse(body),
      ),
    );
  }

  @Delete(':userId/badges/:badgePublicId')
  @UseGuards(OriginGuard)
  async removeBadge(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Param('badgePublicId', new ParseUUIDPipe()) badgePublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return adminUserBadgesResponseSchema.parse(
      await this.users.removeBadge(
        await this.locations.buildViewerScope(auth.user.id),
        userId,
        badgePublicId,
      ),
    );
  }

  @Get(':userId/posts')
  async posts(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Query(new ZodValidationPipe(adminUserPostsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    const input = adminUserPostsQuerySchema.parse(query);
    return adminUserPostsResponseSchema.parse(
      await this.users.posts(
        await this.locations.buildViewerScope(auth.user.id),
        userId,
        input.limit,
        input.cursor,
      ),
    );
  }

  @Delete(':userId/posts/:postPublicId')
  @UseGuards(OriginGuard)
  async removePost(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Param('postPublicId', new ParseUUIDPipe()) postPublicId: string,
    @Body(new ZodValidationPipe(removeAdminUserPostSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    noStore(res);
    return adminActionOkResponseSchema.parse(
      await this.users.removePost(
        await this.locations.buildViewerScope(auth.user.id),
        userId,
        postPublicId,
        removeAdminUserPostSchema.parse(body),
      ),
    );
  }
}

function noStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}
