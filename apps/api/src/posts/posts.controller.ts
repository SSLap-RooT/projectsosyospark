import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpCode,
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
  createPostCommentRequestSchema,
  createPostCommentResponseSchema,
  createPostRequestSchema,
  createPostResponseSchema,
  deletePostCommentResponseSchema,
  deletePostResponseSchema,
  feedQuerySchema,
  feedResponseSchema,
  getPostResponseSchema,
  likePostResponseSchema,
  mentionSearchQuerySchema,
  mentionSearchResponseSchema,
  pollVoteRequestSchema,
  pollVoteResponseSchema,
  postBusinessTagOptionsResponseSchema,
  postEligibilityResponseSchema,
  postFriendTagOptionsResponseSchema,
  postTagSearchQuerySchema,
  postCommentsQuerySchema,
  postLikesQuerySchema,
  postLikesResponseSchema,
  postCommentsResponseSchema,
  unlikePostResponseSchema,
  updatePostCommentRequestSchema,
  updatePostCommentResponseSchema,
  uploadPostMediaQuerySchema,
  uploadPostMediaResponseSchema,
} from '@sosyospark/contracts';
import type { SessionUser } from '@sosyospark/contracts';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { LocationsService } from '../locations/locations.service.js';
import { PostsService } from './posts.service.js';

@Controller('posts')
@UseGuards(SessionGuard)
export class PostsController {
  constructor(
    @Inject(PostsService) private readonly posts: PostsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Post('media')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async uploadMedia(
    @Query(new ZodValidationPipe(uploadPostMediaQuerySchema)) query: unknown,
    @Req() req: Request,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = uploadPostMediaQuerySchema.parse(query);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const result = await this.posts.uploadMedia(
      auth.user.id,
      body,
      req.header('content-type'),
      input.eventPublicId,
    );
    return uploadPostMediaResponseSchema.parse(result);
  }

  @Post()
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async create(
    @Body(new ZodValidationPipe(createPostRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = createPostRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    const post = await this.posts.createPost(scope, input);
    return createPostResponseSchema.parse({ post });
  }

  @Get('eligibility')
  @UseGuards(SessionGuard, MemberAccountGuard)
  async eligibility(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return postEligibilityResponseSchema.parse(
      await this.posts.getPostingEligibility(auth.user.id),
    );
  }

  @Get('tag-options/friends')
  @UseGuards(SessionGuard, MemberAccountGuard)
  async friendTagOptions(
    @Query(new ZodValidationPipe(postTagSearchQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = postTagSearchQuerySchema.parse(query);
    return postFriendTagOptionsResponseSchema.parse(
      await this.posts.searchFriendTagOptions(auth.user.id, input.q, input.limit),
    );
  }

  @Get('tag-options/businesses')
  @UseGuards(SessionGuard, MemberAccountGuard)
  async businessTagOptions(
    @Query(new ZodValidationPipe(postTagSearchQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = postTagSearchQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return postBusinessTagOptionsResponseSchema.parse(
      await this.posts.searchBusinessTagOptions(scope, input.q, input.limit),
    );
  }

  @Get('profile/:username')
  @UseGuards(SessionGuard)
  async profilePosts(
    @Param('username') username: string,
    @Query(new ZodValidationPipe(feedQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = feedQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const feed = await this.posts.getAuthorFeed(scope, username, input.limit, input.cursor);
    if (!feed) {
      throw new HttpException(
        { code: 'PROFILE_NOT_FOUND', message: 'Profile not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    return feedResponseSchema.parse(feed);
  }

  @Get(':publicId')
  @UseGuards(SessionGuard)
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const post = await this.posts.getPost(scope, publicId);
    if (!post) {
      throw new HttpException(
        { code: 'POST_NOT_FOUND', message: 'Post not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    return getPostResponseSchema.parse({ post });
  }

  @Get(':publicId/media/:mediaId')
  @UseGuards(SessionGuard)
  async media(
    @Param('publicId') publicId: string,
    @Param('mediaId') mediaId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.posts.getMedia(scope, publicId, mediaId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':publicId/likes')
  @UseGuards(SessionGuard)
  async likes(
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Query(new ZodValidationPipe(postLikesQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = postLikesQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.posts.getLikes(scope, publicId, input.limit, input.cursor);
    if (!result) throw postNotFound();
    return postLikesResponseSchema.parse(result);
  }

  @Post(':publicId/open-to-members')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async openToMembers(
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const post = await this.posts.openToMembers(
      await this.locations.buildViewerScope(auth.user.id),
      publicId,
    );
    if (!post) throw postNotFound();
    return getPostResponseSchema.parse({ post });
  }

  @Post(':publicId/like')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async like(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const post = await this.posts.likePost(scope, publicId);
    if (!post) {
      throw postNotFound();
    }
    return likePostResponseSchema.parse({ post });
  }

  @Post(':publicId/poll-vote')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async votePoll(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(pollVoteRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = pollVoteRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const post = await this.posts.votePoll(scope, publicId, input.optionPublicId);
    if (!post) {
      throw postNotFound();
    }
    return pollVoteResponseSchema.parse({ post });
  }

  @Delete(':publicId/like')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async unlike(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const post = await this.posts.unlikePost(scope, publicId);
    if (!post) {
      throw postNotFound();
    }
    return unlikePostResponseSchema.parse({ post });
  }

  @Get(':publicId/comments')
  @UseGuards(SessionGuard)
  async comments(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(postCommentsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = postCommentsQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const comments = await this.posts.getComments(scope, publicId, input.limit, input.cursor);
    if (!comments) {
      throw postNotFound();
    }
    return postCommentsResponseSchema.parse(comments);
  }

  @Post(':publicId/comments')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async createComment(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(createPostCommentRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = createPostCommentRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const result = await this.posts.createComment(scope, publicId, input);
    if (!result) {
      throw postNotFound();
    }
    return createPostCommentResponseSchema.parse(result);
  }

  @Patch(':publicId/comments/:commentPublicId')
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async updateComment(
    @Param('publicId') publicId: string,
    @Param('commentPublicId') commentPublicId: string,
    @Body(new ZodValidationPipe(updatePostCommentRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = updatePostCommentRequestSchema.parse(body);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const comment = await this.posts.updateComment(scope, publicId, commentPublicId, input);
    if (!comment) {
      throw postNotFound();
    }
    return updatePostCommentResponseSchema.parse({ comment });
  }

  @Delete(':publicId/comments/:commentPublicId')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async deleteComment(
    @Param('publicId') publicId: string,
    @Param('commentPublicId') commentPublicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const post = await this.posts.deleteComment(scope, publicId, commentPublicId);
    if (!post) {
      throw postNotFound();
    }
    return deletePostCommentResponseSchema.parse({ ok: true, post });
  }

  @Delete(':publicId')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard, MemberAccountGuard)
  async delete(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.posts.deletePost(await this.locations.buildViewerScope(auth.user.id), publicId);
    return deletePostResponseSchema.parse({ ok: true });
  }
}

@Controller('mentions')
@UseGuards(SessionGuard, MemberAccountGuard)
export class MentionsController {
  constructor(@Inject(PostsService) private readonly posts: PostsService) {}

  @Get('users')
  @UseGuards(SessionGuard)
  async users(
    @Query(new ZodValidationPipe(mentionSearchQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = mentionSearchQuerySchema.parse(query);
    return mentionSearchResponseSchema.parse(
      await this.posts.searchMentions(auth.user.id, input.q, input.limit),
    );
  }
}

@Controller('feed')
@UseGuards(SessionGuard, MemberAccountGuard)
export class FeedController {
  constructor(
    @Inject(PostsService) private readonly posts: PostsService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async feed(
    @Query(new ZodValidationPipe(feedQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = feedQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    const feed = await this.posts.getFeed(scope, input.limit, input.cursor);
    return feedResponseSchema.parse(feed);
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}

function postNotFound(): HttpException {
  return new HttpException(
    { code: 'POST_NOT_FOUND', message: 'Post not found' },
    HttpStatus.NOT_FOUND,
  );
}
