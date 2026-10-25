import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  banGroupMemberRequestSchema,
  adminGroupUpdateSchema,
  adminGroupsQuerySchema,
  adminGroupRemoveSchema,
  adminGroupReactivateSchema,
  createGroupPostRequestSchema,
  createGroupRequestSchema,
  createGroupCategoryRequestSchema,
  createPostResponseSchema,
  groupCategoriesResponseSchema,
  adminGroupCategoriesResponseSchema,
  groupBansResponseSchema,
  groupDecisionRequestSchema,
  groupManagedCommentsResponseSchema,
  groupManagedEventsResponseSchema,
  groupMembersQuerySchema,
  groupMembersResponseSchema,
  groupModerationReasonRequestSchema,
  groupModerationResponseSchema,
  groupOkResponseSchema,
  groupPostsResponseSchema,
  groupResponseSchema,
  groupsCursorQuerySchema,
  groupsResponseSchema,
  updateGroupCategoryRequestSchema,
  updateGroupMemberRoleRequestSchema,
  updateGroupRequestSchema,
} from '@sosyospark/contracts';
import type { SessionUser } from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { GroupsService } from './groups.service.js';

@Controller('groups')
@UseGuards(SessionGuard, MemberAccountGuard)
export class GroupsController {
  constructor(
    @Inject(GroupsService) private readonly groups: GroupsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('categories')
  @UseGuards(SessionGuard)
  async categories(@Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    return groupCategoriesResponseSchema.parse(await this.groups.categories());
  }

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @Query(new ZodValidationPipe(groupsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = groupsCursorQuerySchema.parse(query);
    return groupsResponseSchema.parse(
      await this.groups.mine(auth.user.id, input.limit, input.cursor),
    );
  }

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(groupsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = groupsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return groupsResponseSchema.parse(
      await this.groups.list(scope, input.limit, input.cursor, input.category, input.recommended),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createGroupRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.create(scope, createGroupRequestSchema.parse(body)),
    });
  }

  @Get(':slug')
  @UseGuards(SessionGuard)
  async get(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const group = await this.groups.get(scope, slug);
    if (!group) throw notFound();
    return groupResponseSchema.parse({ group });
  }

  @Patch(':slug')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(updateGroupRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const group = await this.groups.update(scope, slug, updateGroupRequestSchema.parse(body));
    if (!group) throw notFound();
    return groupResponseSchema.parse({ group });
  }

  @Post(':slug/submit')
  @UseGuards(OriginGuard, SessionGuard)
  async submit(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({ group: await this.groups.submit(scope, slug) });
  }

  @Post(':slug/join')
  @UseGuards(OriginGuard, SessionGuard)
  async join(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({ group: await this.groups.join(scope, slug) });
  }

  @Delete(':slug/membership')
  @UseGuards(OriginGuard, SessionGuard)
  async leave(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.groups.leave(scope, slug);
    return groupOkResponseSchema.parse({ ok: true });
  }

  @Get(':slug/members')
  @UseGuards(SessionGuard)
  async members(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(groupMembersQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = groupMembersQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupMembersResponseSchema.parse(
      await this.groups.members(scope, slug, input.limit, input.cursor, input.filter, input.q),
    );
  }

  @Patch(':slug/members/:username/role')
  @UseGuards(OriginGuard, SessionGuard)
  async role(
    @Param('slug') slug: string,
    @Param('username') username: string,
    @Body(new ZodValidationPipe(updateGroupMemberRoleRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.changeRole(
        scope,
        slug,
        username,
        updateGroupMemberRoleRequestSchema.parse(body),
      ),
    });
  }

  @Delete(':slug/members/:username')
  @UseGuards(OriginGuard, SessionGuard)
  async remove(
    @Param('slug') slug: string,
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.groups.removeMember(scope, slug, username);
    return groupOkResponseSchema.parse({ ok: true });
  }

  @Get(':slug/posts')
  @UseGuards(SessionGuard)
  async posts(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(groupsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = groupsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupPostsResponseSchema.parse(
      await this.groups.postsForGroup(scope, slug, input.limit, input.cursor),
    );
  }

  @Post(':slug/posts')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createPost(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(createGroupPostRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = createGroupPostRequestSchema.parse(body);
    const post = await this.groups.createPost(scope, slug, input);
    return createPostResponseSchema.parse({ post });
  }

  @Patch(':slug/posts/:publicId/hide')
  @UseGuards(OriginGuard, SessionGuard)
  async hidePost(
    @Param('slug') slug: string,
    @Param('publicId') publicId: string,
    @Body() body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = groupModerationReasonRequestSchema.parse(body ?? {});
    await this.groups.hidePost(scope, slug, publicId, input);
    return groupOkResponseSchema.parse({ ok: true });
  }

  @Get(':slug/avatar')
  @UseGuards(SessionGuard)
  async avatar(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.groups.appearanceContent(scope, slug, 'avatar');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Post(':slug/avatar')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadAvatar(
    @Param('slug') slug: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return groupResponseSchema.parse({
      group: await this.groups.uploadAppearance(
        scope,
        slug,
        'avatar',
        body,
        req.header('content-type'),
      ),
    });
  }

  @Delete(':slug/avatar')
  @UseGuards(OriginGuard, SessionGuard)
  async clearAvatar(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.clearAppearance(scope, slug, 'avatar'),
    });
  }

  @Get(':slug/cover')
  @UseGuards(SessionGuard)
  async cover(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.groups.appearanceContent(scope, slug, 'cover');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Post(':slug/cover')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OriginGuard, SessionGuard)
  async uploadCover(
    @Param('slug') slug: string,
    @Req() req: Request,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return groupResponseSchema.parse({
      group: await this.groups.uploadAppearance(
        scope,
        slug,
        'cover',
        body,
        req.header('content-type'),
      ),
    });
  }

  @Delete(':slug/cover')
  @UseGuards(OriginGuard, SessionGuard)
  async clearCover(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.clearAppearance(scope, slug, 'cover'),
    });
  }

  @Post(':slug/members/:username/ban')
  @UseGuards(OriginGuard, SessionGuard)
  async ban(
    @Param('slug') slug: string,
    @Param('username') username: string,
    @Body(new ZodValidationPipe(banGroupMemberRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.groups.banMember(scope, slug, username, banGroupMemberRequestSchema.parse(body));
    return groupOkResponseSchema.parse({ ok: true });
  }

  @Post(':slug/members/:username/unban')
  @UseGuards(OriginGuard, SessionGuard)
  async unban(
    @Param('slug') slug: string,
    @Param('username') username: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.groups.unbanMember(scope, slug, username);
    return groupOkResponseSchema.parse({ ok: true });
  }

  @Get(':slug/bans')
  @UseGuards(SessionGuard)
  async bans(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupBansResponseSchema.parse(await this.groups.bans(scope, slug));
  }

  @Get(':slug/comments')
  @UseGuards(SessionGuard)
  async comments(
    @Param('slug') slug: string,
    @Query(new ZodValidationPipe(groupsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = groupsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupManagedCommentsResponseSchema.parse(
      await this.groups.managedComments(scope, slug, input.limit, input.cursor),
    );
  }

  @Patch(':slug/comments/:publicId/hide')
  @UseGuards(OriginGuard, SessionGuard)
  async hideComment(
    @Param('slug') slug: string,
    @Param('publicId') publicId: string,
    @Body() body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const input = groupModerationReasonRequestSchema.parse(body ?? {});
    await this.groups.hideComment(scope, slug, publicId, input);
    return groupOkResponseSchema.parse({ ok: true });
  }

  @Get(':slug/events')
  @UseGuards(SessionGuard)
  async events(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupManagedEventsResponseSchema.parse(await this.groups.managedEvents(scope, slug));
  }

  @Get(':slug/moderation')
  @UseGuards(SessionGuard)
  async moderation(
    @Param('slug') slug: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupModerationResponseSchema.parse(await this.groups.moderation(scope, slug));
  }
}

@Controller('admin/groups')
export class AdminGroupsController {
  constructor(
    @Inject(GroupsService) private readonly groups: GroupsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(adminGroupsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupsResponseSchema.parse(
      await this.groups.adminList(scope, adminGroupsQuerySchema.parse(query)),
    );
  }

  @Get('pending')
  @UseGuards(SessionGuard)
  async pending(
    @Query(new ZodValidationPipe(groupsCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = groupsCursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupsResponseSchema.parse(await this.groups.pending(scope, input.limit, input.cursor));
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async detail(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({ group: await this.groups.adminGet(scope, publicId) });
  }

  @Patch(':publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(adminGroupUpdateSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.adminUpdate(scope, publicId, adminGroupUpdateSchema.parse(body)),
    });
  }

  @Delete(':publicId')
  @UseGuards(OriginGuard, SessionGuard)
  async remove(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(adminGroupRemoveSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.adminRemove(
        scope,
        publicId,
        adminGroupRemoveSchema.parse(body).reason,
      ),
    });
  }

  @Post(':publicId/reactivate')
  @UseGuards(OriginGuard, SessionGuard)
  async reactivate(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(adminGroupReactivateSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.adminReactivate(
        scope,
        publicId,
        adminGroupReactivateSchema.parse(body).reason,
      ),
    });
  }

  @Post(':publicId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approve(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(groupDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.adminDecision(
        scope,
        publicId,
        'approve',
        groupDecisionRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async reject(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(groupDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.adminDecision(
        scope,
        publicId,
        'reject',
        groupDecisionRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/request-changes')
  @UseGuards(OriginGuard, SessionGuard)
  async requestChanges(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(groupDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return groupResponseSchema.parse({
      group: await this.groups.adminDecision(
        scope,
        publicId,
        'request-changes',
        groupDecisionRequestSchema.parse(body),
      ),
    });
  }
}

@Controller('admin/group-categories')
export class AdminGroupCategoriesController {
  constructor(
    @Inject(GroupsService) private readonly groups: GroupsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminGroupCategoriesResponseSchema.parse(await this.groups.adminCategories(scope));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createGroupCategoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminGroupCategoriesResponseSchema.parse(
      await this.groups.createCategory(scope, createGroupCategoryRequestSchema.parse(body)),
    );
  }

  @Patch(':slug')
  @UseGuards(OriginGuard, SessionGuard)
  async update(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(updateGroupCategoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminGroupCategoriesResponseSchema.parse(
      await this.groups.updateCategory(scope, slug, updateGroupCategoryRequestSchema.parse(body)),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}

function notFound() {
  return new HttpException(
    { code: 'GROUP_NOT_FOUND', message: 'Group not found' },
    HttpStatus.NOT_FOUND,
  );
}
