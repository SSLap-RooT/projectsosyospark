import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  CreatePostRequest,
  CreateGroupPostRequest,
  CreatePostCommentRequest,
  FeedResponse,
  Post,
  PostComment,
  PostCommentsResponse,
  PostEligibilityResponse,
  SponsoredFeedItem,
  UpdatePostCommentRequest,
  UpdateOrganizationPostRequest,
  UploadPostMediaResponse,
} from '@sosyospark/contracts';
import {
  EVENT_FEED_QUOTA,
  EVENT_POST_QUOTA,
  EVENT_POSTING_WINDOW_DAYS,
  INTEREST_POST_DAILY_LIMIT,
} from '@sosyospark/contracts';
import { evaluateEventPostCreation } from './event-posting-policy.js';
import type { ApiEnv } from '@sosyospark/config';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { avatarUrl } from '../auth/avatar-url.js';
import { API_ENV } from '../tokens.js';
import { AdsService } from '../ads/ads.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PremiumService } from '../premium/premium.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { BadgesService } from '../badges/badges.service.js';
import { createOptimizedPlatformImage } from './image-derivatives.js';
import { sameImageMimeFamily } from './image-safety.js';
import { optimizeVideo, VIDEO_UPLOAD_MIME_TYPES } from './video-optimizer.js';
import { MediaAuditService } from './media-audit.service.js';
import { ObjectStorageService } from './object-storage.service.js';
import {
  PostsRepository,
  type MentionCandidateRow,
  type BusinessTagRow,
  type FriendTagRow,
  type PendingUpload,
  type PollRow,
  type PostCommentRow,
  type PostMediaRow,
  type PostRow,
} from './posts.repository.js';

const CURSOR_VERSION = 1;
const COMMENTS_CURSOR_VERSION = 1;

@Injectable()
export class PostsService {
  constructor(
    @Inject(PostsRepository) private readonly posts: PostsRepository,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(PremiumService) private readonly premium: PremiumService,
    @Inject(AdsService) private readonly ads: AdsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
    @Inject(BadgesService) private readonly badges: BadgesService,
    @Inject(MediaAuditService) private readonly mediaAudit: MediaAuditService,
  ) {}

  async uploadMedia(
    userId: string,
    body: Buffer,
    declaredMimeType?: string,
    eventPublicId?: string,
  ): Promise<UploadPostMediaResponse> {
    if (eventPublicId) {
      await this.assertEventPostMediaUploadAllowed(userId, eventPublicId);
    }
    const declared = declaredMimeType?.toLowerCase();
    const isVideo = VIDEO_UPLOAD_MIME_TYPES.some((mime) => mime === declared);

    // Videos and images have separate raw ceilings: a video is transcoded to a
    // small MP4 and an image to a small WebP, so the source may be far larger
    // than what is stored.
    const rawLimit = isVideo ? this.env.POST_VIDEO_MAX_BYTES : this.env.POST_MEDIA_MAX_BYTES;
    if (body.length > rawLimit) {
      throw postError('MEDIA_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, 'Media is too large');
    }

    if (isVideo) {
      try {
        const video = await optimizeVideo(
          body,
          {
            maxSeconds: this.env.POST_VIDEO_MAX_SECONDS,
            maxBytes: this.env.POST_VIDEO_MAX_BYTES,
          },
          declared!,
        );
        const key = this.storage.createPostVideoKey(userId, 'mp4');
        try {
          await this.storage.putObject({
            key,
            body: video.buffer,
            mimeType: video.mimeType,
          });
          const upload = await this.posts.createPendingUpload({
            ownerUserId: userId,
            storageKey: key,
            mimeType: video.mimeType,
            width: video.width,
            height: video.height,
            sizeBytes: video.buffer.length,
            hasAudio: video.hasAudio,
          });
          return {
            mediaToken: upload.id,
            media: {
              mediaType: 'video',
              mimeType: video.mimeType,
              width: video.width,
              height: video.height,
              sizeBytes: video.buffer.length,
            },
          };
        } catch (error) {
          await this.deleteBestEffort(key);
          throw error;
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'MEDIA_INVALID';
        await this.mediaAudit.recordInvalidMedia({
          userId,
          surface: 'post',
          reason,
          declaredMimeType,
          sizeBytes: body.length,
        });
        throw postError(reason, HttpStatus.BAD_REQUEST, 'Unsupported or invalid video');
      }
    }

    let optimized: Awaited<ReturnType<typeof createOptimizedPlatformImage>>;
    try {
      optimized = await createOptimizedPlatformImage(body);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'MEDIA_INVALID';
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'post',
        reason,
        declaredMimeType,
        sizeBytes: body.length,
      });
      throw postError(reason, HttpStatus.BAD_REQUEST, 'Unsupported or invalid image');
    }
    if (!sameImageMimeFamily(declaredMimeType?.toLowerCase() ?? '', optimized.source.mimeType)) {
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'post',
        reason: 'MEDIA_MIME_MISMATCH',
        declaredMimeType,
        sizeBytes: body.length,
      });
      throw postError(
        'MEDIA_MIME_MISMATCH',
        HttpStatus.BAD_REQUEST,
        'Declared media type does not match file signature',
      );
    }

    const key = this.storage.createPostImageKey(userId, 'webp');
    try {
      await this.storage.putObject({
        key,
        body: optimized.webp,
        mimeType: 'image/webp',
      });
      const upload = await this.posts.createPendingUpload({
        ownerUserId: userId,
        storageKey: key,
        mimeType: 'image/webp',
        width: optimized.width,
        height: optimized.height,
        sizeBytes: optimized.webp.length,
      });

      return {
        mediaToken: upload.id,
        media: {
          mediaType: 'image',
          mimeType: 'image/webp',
          width: optimized.width,
          height: optimized.height,
          sizeBytes: optimized.webp.length,
        },
      };
    } catch (error) {
      await this.deleteBestEffort(key);
      throw error;
    }
  }

  private async assertEventPostMediaUploadAllowed(
    userId: string,
    eventPublicId: string,
  ): Promise<void> {
    await this.moderation.assertMutationAllowed(userId, 'posting');
    const now = new Date();
    await this.posts.transaction(async (tx) => {
      const quota = await this.posts.lockEventPostingQuota(tx, {
        userId,
        eventPublicId,
        now,
      });
      const decision = evaluateEventPostCreation({
        eventFound: Boolean(quota),
        attendanceEligible: quota?.attendanceEligible ?? false,
        endsAt: quota?.endsAt ?? null,
        now,
        consumedPosts: quota?.consumedPosts ?? 0,
        consumedFeedPosts: quota?.consumedFeedPosts ?? 0,
        showInFeed: false,
      });
      if (!decision.ok) {
        throw postingDenial(decision.code);
      }
    });
  }

  async createPost(scope: ViewerScope, input: CreatePostRequest): Promise<Post> {
    await this.moderation.assertMutationAllowed(scope.userId, 'posting');
    await this.premium.assertPostMediaLimit(scope.userId, input.mediaTokens.length);
    const body = normalizeBody(input.body);
    const mentioned = await this.posts.resolveMentionedUsers(scope.userId, extractMentions(body));
    const poll = normalizePoll(input.poll);
    const original = input.repostOfPublicId
      ? await this.posts.findVisiblePostByPublicId(scope, input.repostOfPublicId)
      : null;
    if (input.repostOfPublicId && !original) {
      throw postError('REPOST_ORIGINAL_NOT_FOUND', HttpStatus.NOT_FOUND, 'Original post not found');
    }
    const now = new Date();
    let publicId = '';
    let uploads: PendingUpload[] = [];
    let friendTags: MentionCandidateRow[] = [];
    let businessTags: Omit<BusinessTagRow, 'postId'>[] = [];

    try {
      publicId = await this.posts.transaction(async (tx) => {
        let eventId: string | null = null;
        let interestId: string | null = null;

        if (input.interestPublicId) {
          const quota = await this.posts.lockInterestPostingQuota(
            tx,
            scope.userId,
            input.interestPublicId,
            now,
          );
          if (!quota.eligible || !quota.interestId) {
            throw postError(
              'INTEREST_POST_DAILY_LIMIT_EXCEEDED',
              HttpStatus.FORBIDDEN,
              'Daily free interest post allowance unavailable or exhausted',
            );
          }
          interestId = quota.interestId;
        } else if (input.eventPublicId) {
          const quota = await this.posts.lockEventPostingQuota(tx, {
            userId: scope.userId,
            eventPublicId: input.eventPublicId,
            now,
          });
          const decision = evaluateEventPostCreation({
            eventFound: Boolean(quota),
            attendanceEligible: quota?.attendanceEligible ?? false,
            endsAt: quota?.endsAt ?? null,
            now,
            consumedPosts: quota?.consumedPosts ?? 0,
            consumedFeedPosts: quota?.consumedFeedPosts ?? 0,
            showInFeed: input.showInFeed,
          });
          if (!decision.ok) {
            throw postingDenial(decision.code);
          }
          if (!quota) {
            throw postingDenial('POSTING_EVENT_NOT_FOUND');
          }
          eventId = quota.eventId;
        } else {
          throw postError(
            'POST_TARGET_REQUIRED',
            HttpStatus.BAD_REQUEST,
            'Event or interest is required',
          );
        }

        const requestedFriendIds = [...new Set(input.friendTagUserIds)];
        friendTags = await this.posts.resolveEligibleFriendTags(
          tx,
          scope.userId,
          requestedFriendIds,
        );
        if (friendTags.length !== requestedFriendIds.length) {
          throw postError(
            'POST_FRIEND_TAG_NOT_ALLOWED',
            HttpStatus.BAD_REQUEST,
            'Every tagged member must be an active, unblocked friend',
          );
        }
        const requestedBusinessIds = [...new Set(input.businessTagPublicIds)];
        businessTags = await this.posts.resolveEligibleBusinessTags(
          tx,
          scope.provinceId,
          requestedBusinessIds,
        );
        if (businessTags.length !== requestedBusinessIds.length) {
          throw postError(
            'POST_BUSINESS_TAG_NOT_ALLOWED',
            HttpStatus.BAD_REQUEST,
            'Every tagged business must be active and in the same city',
          );
        }
        uploads = await this.posts.findPendingUploadsForOwner(scope.userId, input.mediaTokens, tx);
        if (uploads.length !== input.mediaTokens.length) {
          throw postError(
            'MEDIA_NOT_FOUND',
            HttpStatus.BAD_REQUEST,
            'Media upload is not available',
          );
        }
        const created = await this.posts.createPost({
          tx,
          scope,
          postScope: input.scope,
          visibility: input.visibility,
          kind: original ? 'repost' : poll ? 'poll' : 'standard',
          originalPostId: original?.id ?? null,
          body,
          uploads: sortUploadsByTokens(input.mediaTokens, uploads),
          eventId,
          interestId,
          showInFeed: interestId ? true : input.showInFeed,
          now,
        });
        if (eventId) {
          await this.posts.consumeEventPostQuota(tx, {
            userId: scope.userId,
            eventId,
            showInFeed: input.showInFeed,
            now,
          });
        }
        await this.posts.insertEntityTags({
          tx,
          postId: created.id,
          friendUserIds: friendTags.map((friend) => friend.userId),
          businessProfileIds: businessTags.map((business) => business.profileId),
          now,
        });
        if (poll) {
          await this.posts.createPollForPost({
            tx,
            postId: created.id,
            question: poll.question,
            options: poll.options,
            closesAt: poll.closesAt,
            now,
          });
        }
        await this.posts.replaceMentions({
          tx,
          entityType: 'post',
          entityId: created.id,
          createdByUserId: scope.userId,
          mentionedUserIds: mentioned.map((user) => user.userId),
          now,
        });
        return created.publicId;
      });
    } catch (error) {
      await Promise.all(uploads.map((upload) => this.deleteBestEffort(upload.storageKey)));
      await this.posts.abandonPendingUploads(
        uploads.map((upload) => upload.id),
        new Date(),
      );
      throw error;
    }

    const post = await this.getPost(scope, publicId);
    if (!post) {
      throw new Error('Created post is not visible to creator');
    }
    const notifiedUsers = [
      ...new Map(
        [...mentioned, ...friendTags].map((user) => [user.userId, user] as const),
      ).values(),
    ];
    const eligible = await this.posts.eligiblePostRecipients(
      scope,
      input.visibility,
      notifiedUsers.map((user) => user.userId),
    );
    await this.notifyMentions(
      scope.userId,
      notifiedUsers.filter((user) => eligible.has(user.userId)),
      'post_mentioned',
      publicId,
      `post:${publicId}:mention`,
    );
    this.realtime.emit({
      channel: 'feed',
      provinceId: scope.provinceId,
      type: 'feed.invalidated',
      payload: { postPublicId: publicId },
    });
    await this.badges.evaluateAfterPost(scope.userId);
    return post;
  }

  async createOrganizationPost(
    scope: ViewerScope,
    organizationId: string,
    organizationPublicId: string,
    organizationLocation: { provinceId: string; districtId: string },
    input: CreateGroupPostRequest,
  ): Promise<Post> {
    await this.moderation.assertMutationAllowed(scope.userId, 'posting');
    await this.premium.assertPostMediaLimit(scope.userId, input.mediaTokens.length);
    const body = normalizeBody(input.body);
    const now = new Date();
    let publicId = '';
    let uploads: PendingUpload[] = [];

    try {
      publicId = await this.posts.transaction(async (tx) => {
        uploads = await this.posts.findPendingUploadsForOwner(scope.userId, input.mediaTokens, tx);
        if (uploads.length !== input.mediaTokens.length) {
          throw postError(
            'MEDIA_NOT_FOUND',
            HttpStatus.BAD_REQUEST,
            'Media upload is not available',
          );
        }
        const created = await this.posts.createPost({
          tx,
          scope,
          postScope: input.scope,
          visibility: 'public',
          body,
          uploads: sortUploadsByTokens(input.mediaTokens, uploads),
          organizationId,
          organizationLocation,
          now,
        });
        return created.publicId;
      });
    } catch (error) {
      await Promise.all(uploads.map((upload) => this.deleteBestEffort(upload.storageKey)));
      await this.posts.abandonPendingUploads(
        uploads.map((upload) => upload.id),
        new Date(),
      );
      throw error;
    }

    return this.getManagedOrganizationPost(scope, organizationId, organizationPublicId, publicId);
  }

  async getOrganizationFeed(
    scope: ViewerScope,
    organizationId: string,
    limit: number,
    cursor?: string,
  ): Promise<FeedResponse> {
    const decoded = cursor ? decodeCursor(cursor) : undefined;
    const rows = await this.posts.listVisibleOrganizationFeed({
      scope,
      organizationId,
      limit: limit + 1,
      ...(decoded ? { cursor: decoded } : {}),
    });
    const pageRows = rows.slice(0, limit);
    const media = await this.posts.listMediaForPosts(pageRows.map((post) => post.id));
    const next = rows.length > limit ? encodeCursor(pageRows[pageRows.length - 1]) : null;
    return { posts: await this.hydratePosts(scope, pageRows, media), nextCursor: next };
  }

  async updateOrganizationPost(
    scope: ViewerScope,
    organizationId: string,
    organizationPublicId: string,
    publicId: string,
    input: UpdateOrganizationPostRequest,
  ): Promise<Post> {
    await this.moderation.assertMutationAllowed(scope.userId, 'posting');
    const current = await this.posts.findManagedOrganizationPostByPublicId(
      scope.userId,
      organizationId,
      publicId,
    );
    if (!current) {
      throw postError('POST_NOT_FOUND', HttpStatus.NOT_FOUND, 'Post not found');
    }
    const body = normalizeBody(input.body);
    if (!body && !(await this.posts.listMediaForPosts([current.id])).length) {
      throw postError('POST_CONTENT_REQUIRED', HttpStatus.BAD_REQUEST, 'Post content is required');
    }
    const updated = await this.posts.updateOrganizationPost({
      scope,
      organizationId,
      publicId,
      body,
      now: new Date(),
    });
    if (!updated) throw postError('POST_NOT_FOUND', HttpStatus.NOT_FOUND, 'Post not found');
    const post = await this.getManagedOrganizationPost(
      scope,
      organizationId,
      organizationPublicId,
      publicId,
    );
    this.realtime.emit({
      channel: 'feed',
      provinceId: post.provinceId,
      type: 'post.updated',
      payload: { postPublicId: publicId },
    });
    return post;
  }

  async getManagedOrganizationFeed(
    scope: ViewerScope,
    organizationId: string,
    organizationPublicId: string,
    limit: number,
    cursor?: string,
  ): Promise<FeedResponse> {
    const decoded = cursor ? decodeCursor(cursor) : undefined;
    const rows = await this.posts.listManagedOrganizationFeed({
      userId: scope.userId,
      organizationId,
      limit: limit + 1,
      ...(decoded ? { cursor: decoded } : {}),
    });
    const pageRows = rows.slice(0, limit);
    const media = await this.posts.listMediaForPosts(pageRows.map((post) => post.id));
    return {
      posts: (await this.hydratePosts(scope, pageRows, media)).map((post) =>
        withManagedOrganizationMedia(post, organizationPublicId),
      ),
      nextCursor: rows.length > limit ? encodeCursor(pageRows.at(-1)) : null,
    };
  }

  async getManagedOrganizationMedia(
    userId: string,
    organizationId: string,
    publicId: string,
    mediaId: string,
  ) {
    const post = await this.posts.findManagedOrganizationPostByPublicId(
      userId,
      organizationId,
      publicId,
    );
    if (!post) throw postError('POST_NOT_FOUND', HttpStatus.NOT_FOUND, 'Post not found');
    const media = await this.posts.listMediaForPosts([post.id]);
    const item = media.find((candidate) => candidate.id === mediaId);
    if (!item) throw postError('MEDIA_NOT_FOUND', HttpStatus.NOT_FOUND, 'Media not found');
    return this.storage.getObject(item.storageKey);
  }

  private async getManagedOrganizationPost(
    scope: ViewerScope,
    organizationId: string,
    organizationPublicId: string,
    publicId: string,
  ): Promise<Post> {
    const row = await this.posts.findManagedOrganizationPostByPublicId(
      scope.userId,
      organizationId,
      publicId,
    );
    if (!row) throw postError('POST_NOT_FOUND', HttpStatus.NOT_FOUND, 'Post not found');
    const media = await this.posts.listMediaForPosts([row.id]);
    const [post] = await this.hydratePosts(scope, [row], media);
    if (!post) throw postError('POST_NOT_FOUND', HttpStatus.NOT_FOUND, 'Post not found');
    return withManagedOrganizationMedia(post, organizationPublicId);
  }

  async createGroupPost(
    scope: ViewerScope,
    groupId: string,
    input: CreateGroupPostRequest,
    onCreated?: () => Promise<void>,
  ): Promise<Post> {
    await this.moderation.assertMutationAllowed(scope.userId, 'posting');
    await this.premium.assertPostMediaLimit(scope.userId, input.mediaTokens.length);
    const body = normalizeBody(input.body);
    const now = new Date();
    let publicId = '';
    let uploads: PendingUpload[] = [];

    try {
      publicId = await this.posts.transaction(async (tx) => {
        uploads = await this.posts.findPendingUploadsForOwner(scope.userId, input.mediaTokens, tx);
        if (uploads.length !== input.mediaTokens.length) {
          throw postError(
            'MEDIA_NOT_FOUND',
            HttpStatus.BAD_REQUEST,
            'Media upload is not available',
          );
        }
        const created = await this.posts.createPost({
          tx,
          scope,
          postScope: input.scope,
          visibility: 'public',
          body,
          uploads: sortUploadsByTokens(input.mediaTokens, uploads),
          groupId,
          now,
        });
        await onCreated?.();
        return created.publicId;
      });
    } catch (error) {
      await Promise.all(uploads.map((upload) => this.deleteBestEffort(upload.storageKey)));
      await this.posts.abandonPendingUploads(
        uploads.map((upload) => upload.id),
        new Date(),
      );
      throw error;
    }

    const post = await this.getPost(scope, publicId);
    if (!post) {
      throw new Error('Created group post is not visible to creator');
    }
    return post;
  }

  async canCreateFeedPost(userId: string): Promise<boolean> {
    return this.posts.hasCheckedInEventParticipation(userId);
  }

  async getPostingEligibility(userId: string): Promise<PostEligibilityResponse> {
    try {
      await this.moderation.assertMutationAllowed(userId, 'posting');
    } catch (error) {
      if (isActiveModerationRestriction(error)) {
        return emptyPostingEligibility('event_attendance_required');
      }
      throw error;
    }
    const events = await this.posts.listEligiblePostingEvents(userId, new Date());
    const [interests, interestPostsToday, interestPostsDailyLimit] = await Promise.all([
      this.posts.listUserInterestOptions(userId),
      this.posts.countInterestPostsToday(userId),
      this.posts.interestPostingDailyLimit(userId),
    ]);
    const canUseInterestAllowance =
      interests.length > 0 && interestPostsToday < interestPostsDailyLimit;
    return {
      canPost: events.length > 0 || canUseInterestAllowance,
      reason: events.length > 0 || canUseInterestAllowance ? null : 'event_attendance_required',
      postingWindowDays: EVENT_POSTING_WINDOW_DAYS,
      maxPostsPerEvent: EVENT_POST_QUOTA,
      maxFeedPostsPerEvent: EVENT_FEED_QUOTA,
      events: events.map((event) => ({
        publicId: event.publicId,
        slug: event.slug,
        title: event.title,
        endsAt: event.endsAt.toISOString(),
        postingClosesAt: event.postingClosesAt.toISOString(),
        usedPosts: event.usedPosts,
        remainingPosts: event.remainingPosts,
        usedFeedPosts: event.usedFeedPosts,
        remainingFeedPosts: event.remainingFeedPosts,
        maxPosts: EVENT_POST_QUOTA,
        maxFeedPosts: EVENT_FEED_QUOTA,
      })),
      interests,
      interestPostsToday,
      interestPostsDailyLimit,
    };
  }

  async searchFriendTagOptions(userId: string, q: string, limit: number) {
    const rows = await this.posts.searchEligibleFriendTags({ viewerUserId: userId, q, limit });
    return { friends: rows.map(toAuthor) };
  }

  async searchBusinessTagOptions(scope: ViewerScope, q: string, limit: number) {
    const rows = await this.posts.searchEligibleBusinessTags({
      provinceId: scope.provinceId,
      q,
      limit,
    });
    return { businesses: rows.map(toBusinessTag) };
  }

  async getAuthorFeed(
    scope: ViewerScope,
    username: string,
    limit: number,
    cursor?: string,
  ): Promise<FeedResponse | null> {
    const authorUserId = await this.posts.findAuthorUserIdByUsername(username);
    if (!authorUserId) {
      return null;
    }
    const decoded = cursor ? decodeCursor(cursor) : undefined;
    const rows = await this.posts.listVisibleAuthorPosts({
      scope,
      authorUserId,
      limit: limit + 1,
      ...(decoded ? { cursor: decoded } : {}),
    });
    const pageRows = rows.slice(0, limit);
    const media = await this.posts.listMediaForPosts(pageRows.map((post) => post.id));
    const next = rows.length > limit ? encodeCursor(pageRows[pageRows.length - 1]) : null;
    return { posts: await this.hydratePosts(scope, pageRows, media), nextCursor: next };
  }

  async getEventFeed(
    scope: ViewerScope,
    eventSlug: string,
    limit: number,
    cursor?: string,
  ): Promise<FeedResponse | null> {
    const eventId = await this.posts.findEventIdBySlug(eventSlug);
    if (!eventId) {
      return null;
    }
    const decoded = cursor ? decodeCursor(cursor) : undefined;
    const rows = await this.posts.listVisibleEventPosts({
      scope,
      eventId,
      limit: limit + 1,
      ...(decoded ? { cursor: decoded } : {}),
    });
    const pageRows = rows.slice(0, limit);
    const media = await this.posts.listMediaForPosts(pageRows.map((post) => post.id));
    const next = rows.length > limit ? encodeCursor(pageRows[pageRows.length - 1]) : null;
    return { posts: await this.hydratePosts(scope, pageRows, media), nextCursor: next };
  }

  async getFeed(scope: ViewerScope, limit: number, cursor?: string): Promise<FeedResponse> {
    const decoded = cursor ? decodeCursor(cursor) : undefined;
    const rows = await this.posts.listVisibleFeed({
      scope,
      limit: limit + 1,
      ...(decoded ? { cursor: decoded } : {}),
    });
    const pageRows = rows.slice(0, limit);
    const [media, sponsored] = await Promise.all([
      this.posts.listMediaForPosts(pageRows.map((post) => post.id)),
      this.ads.sponsoredForScope(scope),
    ]);
    const next = rows.length > limit ? encodeCursor(pageRows[pageRows.length - 1]) : null;
    const posts = await this.hydratePosts(scope, pageRows, media);
    return {
      posts,
      items: sponsored
        ? injectSponsored(posts, sponsored)
        : posts.map((post) => ({ type: 'post' as const, post })),
      nextCursor: next,
    };
  }

  async getGroupFeed(
    scope: ViewerScope,
    groupId: string,
    limit: number,
    cursor?: string,
  ): Promise<FeedResponse> {
    const decoded = cursor ? decodeCursor(cursor) : undefined;
    const rows = await this.posts.listVisibleGroupFeed({
      scope,
      groupId,
      limit: limit + 1,
      ...(decoded ? { cursor: decoded } : {}),
    });
    const pageRows = rows.slice(0, limit);
    const media = await this.posts.listMediaForPosts(pageRows.map((post) => post.id));
    const next = rows.length > limit ? encodeCursor(pageRows[pageRows.length - 1]) : null;
    return { posts: await this.hydratePosts(scope, pageRows, media), nextCursor: next };
  }

  async openToMembers(scope: ViewerScope, publicId: string) {
    await this.moderation.assertMutationAllowed(scope.userId, 'posting');
    if (!(await this.posts.openToMembers(scope, publicId))) return null;
    const post = await this.getPost(scope, publicId);
    if (post)
      this.realtime.emit({
        channel: 'feed',
        provinceId: post.provinceId,
        type: 'feed.invalidated',
        payload: { postPublicId: publicId },
      });
    return post;
  }

  async getPost(scope: ViewerScope, publicId: string): Promise<Post | null> {
    const row = await this.posts.findVisiblePostByPublicId(scope, publicId);
    if (!row) {
      return null;
    }
    const media = await this.posts.listMediaForPosts([row.id]);
    return (await this.hydratePosts(scope, [row], media))[0] ?? null;
  }

  async getPostsByPublicIds(scope: ViewerScope, publicIds: readonly string[]): Promise<Post[]> {
    const rows = await this.posts.findVisiblePostsByPublicIds(scope, publicIds);
    if (rows.length === 0) {
      return [];
    }
    const media = await this.posts.listMediaForPosts(rows.map((row) => row.id));
    return this.hydratePosts(scope, rows, media);
  }

  async getLikes(scope: ViewerScope, publicId: string, limit: number, cursor?: string) {
    const post = await this.posts.findVisiblePostByPublicId(scope, publicId);
    if (!post) return null;
    const rows = await this.posts.listPostLikes(scope, publicId, limit + 1, cursor);
    const page = rows.slice(0, limit);
    return {
      users: page.map((row) => ({
        username: row.username,
        displayName: row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`,
        avatarUrl: avatarUrl(row.userId, row.avatarKey),
      })),
      nextCursor: rows.length > limit ? (page.at(-1)?.cursor ?? null) : null,
    };
  }

  async likePost(scope: ViewerScope, publicId: string): Promise<Post | null> {
    const visible = await this.posts.likeVisiblePost(scope, publicId, new Date());
    if (!visible) {
      return null;
    }
    const post = await this.getPost(scope, publicId);
    if (post) {
      await this.notifications.create({
        recipientUserId: post.author.userId,
        actorUserId: scope.userId,
        type: 'post_liked',
        entityType: 'post',
        entityPublicId: post.publicId,
        dedupeKey: `post_liked:${post.publicId}:${scope.userId}`,
      });
      this.realtime.emit({
        channel: 'feed',
        provinceId: post.provinceId,
        type: 'post.counts_invalidated',
        payload: { postPublicId: post.publicId },
      });
    }
    return post;
  }

  async unlikePost(scope: ViewerScope, publicId: string): Promise<Post | null> {
    const visible = await this.posts.unlikeVisiblePost(scope, publicId, new Date());
    if (!visible) {
      return null;
    }
    const post = await this.getPost(scope, publicId);
    if (post)
      this.realtime.emit({
        channel: 'feed',
        provinceId: post.provinceId,
        type: 'post.counts_invalidated',
        payload: { postPublicId: publicId },
      });
    return post;
  }

  async getComments(
    scope: ViewerScope,
    publicId: string,
    limit: number,
    cursor?: string,
  ): Promise<PostCommentsResponse | null> {
    const post = await this.posts.findVisiblePostByPublicId(scope, publicId);
    if (!post) {
      return null;
    }
    const decoded = cursor ? decodeCommentsCursor(cursor) : undefined;
    const rows = await this.posts.listVisibleComments({
      scope,
      publicId,
      limit: limit + 1,
      ...(decoded ? { cursor: decoded } : {}),
    });
    const pageRows = rows.slice(0, limit);
    return {
      comments: toComments(pageRows, scope.userId),
      nextCursor: rows.length > limit ? encodeCommentsCursor(pageRows[pageRows.length - 1]) : null,
    };
  }

  async createComment(
    scope: ViewerScope,
    publicId: string,
    input: CreatePostCommentRequest,
  ): Promise<{ comment: PostComment; post: Post } | null> {
    await this.moderation.assertMutationAllowed(scope.userId, 'commenting');
    const mentioned = await this.posts.resolveMentionedUsers(
      scope.userId,
      extractMentions(input.body),
    );
    const comment = await this.posts.createComment({
      scope,
      publicId,
      body: normalizeBody(input.body) ?? '',
      now: new Date(),
      ...(input.clientMutationId ? { clientMutationId: input.clientMutationId } : {}),
    });
    const post = await this.getPost(scope, publicId);
    if (!comment || !post) {
      return null;
    }
    await this.posts.transaction((tx) =>
      this.posts.replaceMentions({
        tx,
        entityType: 'comment',
        entityId: comment.id,
        createdByUserId: scope.userId,
        mentionedUserIds: mentioned.map((user) => user.userId),
        now: new Date(),
      }),
    );
    await this.notifications.create({
      recipientUserId: post.author.userId,
      actorUserId: scope.userId,
      type: 'post_commented',
      entityType: 'post',
      entityPublicId: post.publicId,
      dedupeKey: `post_commented:${post.publicId}:${comment.publicId}`,
    });
    await this.notifyMentions(
      scope.userId,
      mentioned,
      'comment_mentioned',
      comment.publicId,
      `comment:${comment.publicId}:mention`,
    );
    this.realtime.emit({
      channel: 'feed',
      provinceId: post.provinceId,
      type: 'post.counts_invalidated',
      payload: { postPublicId: post.publicId },
    });
    return { comment: toComment(comment, scope.userId), post };
  }

  async updateComment(
    scope: ViewerScope,
    publicId: string,
    commentPublicId: string,
    input: UpdatePostCommentRequest,
  ): Promise<PostComment | null> {
    const comment = await this.posts.updateOwnComment({
      scope,
      publicId,
      commentPublicId,
      body: normalizeBody(input.body) ?? '',
      now: new Date(),
    });
    return comment ? toComment(comment, scope.userId) : null;
  }

  async deleteComment(
    scope: ViewerScope,
    publicId: string,
    commentPublicId: string,
  ): Promise<Post | null> {
    const removed = await this.posts.deleteComment({
      scope,
      publicId,
      commentPublicId,
      now: new Date(),
    });
    if (!removed) return null;
    const visible = await this.getPost(scope, publicId);
    if (visible) return visible;
    const moderated = await this.posts.findPostByPublicIdForModeration(scope, publicId);
    if (!moderated) return null;
    const media = await this.posts.listMediaForPosts([moderated.id]);
    return (await this.hydratePosts(scope, [moderated], media))[0] ?? null;
  }

  async deletePost(scope: ViewerScope, publicId: string): Promise<void> {
    await this.posts.softDeleteAccessiblePost(scope, publicId, new Date());
  }

  async hideGroupPost(groupId: string, publicId: string): Promise<boolean> {
    return this.posts.hideGroupPost({ groupId, publicId, now: new Date() });
  }

  async votePoll(
    scope: ViewerScope,
    publicId: string,
    optionPublicId: string,
  ): Promise<Post | null> {
    const ok = await this.posts.votePoll({
      scope,
      postPublicId: publicId,
      optionPublicId,
      now: new Date(),
    });
    return ok ? this.getPost(scope, publicId) : null;
  }

  async searchMentions(userId: string, q: string, limit: number) {
    const rows = await this.posts.searchMentionCandidates({ viewerUserId: userId, q, limit });
    return { users: rows.map(toAuthor) };
  }

  async getMedia(scope: ViewerScope, publicId: string, mediaId: string) {
    const post = await this.posts.findVisiblePostByPublicId(scope, publicId);
    if (!post) {
      throw postError('POST_NOT_FOUND', HttpStatus.NOT_FOUND, 'Post not found');
    }
    const media = await this.posts.listMediaForPosts([post.id]);
    const item = media.find((candidate) => candidate.id === mediaId);
    if (!item) {
      throw postError('MEDIA_NOT_FOUND', HttpStatus.NOT_FOUND, 'Media not found');
    }
    return this.storage.getObject(item.storageKey);
  }

  private async deleteBestEffort(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch {
      // Cleanup best effort: the database state remains authoritative.
    }
  }

  private async hydratePosts(
    scope: ViewerScope,
    rows: readonly PostRow[],
    media: readonly PostMediaRow[],
  ): Promise<Post[]> {
    if (rows.length === 0) return [];
    const rowIds = rows.map((row) => row.id);
    const originalIds = [
      ...new Set(rows.flatMap((row) => (row.originalPostId ? [row.originalPostId] : []))),
    ];
    const [polls, mentions, friendTags, businessTags, originals, boostedIds, newsRows] =
      await Promise.all([
        this.posts.listPollsForPosts(rowIds, scope.userId),
        this.posts.listMentions('post', rowIds),
        this.posts.listFriendTags(rowIds),
        this.posts.listBusinessTags(rowIds),
        this.posts.findVisiblePostsByIds(scope, originalIds),
        this.posts.listActiveBoostedPostIds(rowIds),
        this.posts.listNewsForPosts(rowIds),
      ]);
    const originalMedia = await this.posts.listMediaForPosts(originals.map((row) => row.id));
    const hydratedOriginals = await this.hydratePosts(scope, originals, originalMedia);
    const originalsById = new Map(
      originals.map((row, index) => [row.id, hydratedOriginals[index] ?? null] as const),
    );
    const newsByPostId = new Map(
      newsRows.map(
        ({ postId, editorialSlug, editorialBody, publicSlug, imageGenerated, title, ...news }) => [
          postId,
          {
            metadata: {
              ...news,
              ...(title ? { title } : {}),
              ...(publicSlug ? { publicSlug } : {}),
              ...(editorialSlug ? { editorialSlug, imageGenerated: imageGenerated === true } : {}),
            },
            editorialBody,
          },
        ],
      ),
    );
    return rows.map((row) => {
      const news = newsByPostId.get(row.id);
      return {
        ...toPost(
          row,
          media.filter((item) => item.postId === row.id),
          scope.userId,
          polls.filter((poll) => poll.postId === row.id),
          mentions.filter((mention) => mention.entityId === row.id),
          friendTags.filter((tag) => tag.postId === row.id),
          businessTags.filter((tag) => tag.postId === row.id),
          row.originalPostId ? (originalsById.get(row.originalPostId) ?? null) : null,
          boostedIds.has(row.id),
        ),
        ...(news?.editorialBody ? { body: news.editorialBody } : {}),
        news: news?.metadata ?? null,
      };
    });
  }

  private async notifyMentions(
    actorUserId: string,
    users: readonly MentionCandidateRow[],
    type: 'post_mentioned' | 'comment_mentioned',
    entityPublicId: string,
    dedupePrefix: string,
  ): Promise<void> {
    await Promise.all(
      users.map((user) =>
        this.notifications.create({
          recipientUserId: user.userId,
          actorUserId,
          type,
          entityType: type === 'post_mentioned' ? 'post' : 'comment',
          entityPublicId,
          dedupeKey: `${dedupePrefix}:${user.userId}`,
        }),
      ),
    );
  }
}

function withManagedOrganizationMedia(post: Post, organizationPublicId: string): Post {
  return {
    ...post,
    organization: post.organization
      ? {
          ...post.organization,
          logoUrl: post.organization.logoUrl
            ? `/api/v1/organizations/${organizationPublicId}/logo`
            : null,
        }
      : null,
    media: post.media.map((item) => ({
      ...item,
      url: `/api/v1/organizations/${organizationPublicId}/posts/${post.publicId}/media/${item.id}`,
    })),
  };
}

function emptyPostingEligibility(
  reason: PostEligibilityResponse['reason'],
): PostEligibilityResponse {
  return {
    canPost: false,
    reason,
    postingWindowDays: EVENT_POSTING_WINDOW_DAYS,
    maxPostsPerEvent: EVENT_POST_QUOTA,
    maxFeedPostsPerEvent: EVENT_FEED_QUOTA,
    events: [],
    interests: [],
    interestPostsToday: 0,
    interestPostsDailyLimit: INTEREST_POST_DAILY_LIMIT,
  };
}

function isActiveModerationRestriction(error: unknown): boolean {
  if (!(error instanceof HttpException)) return false;
  const response = error.getResponse();
  return (
    typeof response === 'object' &&
    response !== null &&
    'code' in response &&
    response.code === 'MODERATION_SANCTION_ACTIVE'
  );
}

function normalizeBody(body: string | null | undefined): string | null {
  const trimmed = typeof body === 'string' ? body.trim().replace(/\r\n/g, '\n') : '';
  return trimmed.length > 0 ? trimmed : null;
}

function sortUploadsByTokens(tokens: readonly string[], uploads: readonly PendingUpload[]) {
  return tokens.map((token) => {
    const upload = uploads.find((item) => item.id === token);
    if (!upload) {
      throw new Error('Missing upload after validation');
    }
    return upload;
  });
}

function normalizePoll(input: CreatePostRequest['poll']) {
  if (!input) return null;
  const closesAt = input.closesAt ? new Date(input.closesAt) : null;
  if (closesAt && closesAt <= new Date()) {
    throw postError('POLL_CLOSE_TIME_INVALID', HttpStatus.BAD_REQUEST, 'Poll close time invalid');
  }
  return {
    question: normalizeBody(input.question) ?? null,
    options: input.options.map((option) => option.trim()),
    closesAt,
  };
}

function extractMentions(body: string | null | undefined): string[] {
  if (!body) return [];
  return [...body.matchAll(/(^|[^\w])@([a-zA-Z0-9_]{3,32})\b/g)]
    .map((match) => match[2] ?? '')
    .filter(Boolean);
}

function toPost(
  row: PostRow,
  media: readonly PostMediaRow[],
  viewerUserId: string,
  polls: readonly PollRow[],
  mentions: readonly { userId: string; username: string }[],
  friendTags: readonly FriendTagRow[],
  businessTags: readonly BusinessTagRow[],
  originalPost: Post | null,
  boosted = false,
): Post {
  const displayName = row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`;
  const organization =
    row.organizationId && row.organizationPublicId && row.organizationSlug && row.organizationName
      ? {
          publicId: row.organizationPublicId,
          slug: row.organizationSlug,
          name: row.organizationName,
          logoUrl: row.organizationLogoKey
            ? `/api/v1/organizations/${row.organizationSlug}/media/logo`
            : null,
          verified: Boolean(row.organizationVerified),
        }
      : null;
  const poll = polls[0]
    ? {
        publicId: polls[0].publicId,
        question: polls[0].question,
        closesAt: polls[0].closesAt?.toISOString() ?? null,
        totalVotes: polls.reduce((sum, item) => sum + item.optionVoteCount, 0),
        viewerOptionPublicId: polls[0].viewerOptionPublicId,
        options: polls.map((item) => ({
          publicId: item.optionPublicId,
          body: item.optionBody,
          position: item.optionPosition,
          voteCount: item.optionVoteCount,
          votedByViewer: item.votedByViewer,
        })),
      }
    : null;
  return {
    publicId: row.publicId,
    author: {
      userId: row.authorUserId,
      username: row.username,
      displayName,
      avatarKey: null,
      avatarUrl: avatarUrl(row.authorUserId, row.avatarKey),
    },
    organization,
    scope: row.scope,
    // Keep the existing wire enum readable by older Android builds.
    visibility: row.visibility === 'members' ? 'public' : row.visibility,
    ...(row.visibility === 'members' ? { membersOnly: true } : {}),
    status: row.status,
    kind: row.kind,
    provinceId: row.provinceId,
    districtId: row.districtId,
    provinceSlug: row.provinceSlug,
    districtSlug: row.districtSlug,
    body: row.body,
    publishedAt: row.publishedAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    media: media.map((item) => ({
      id: item.id,
      mediaType: item.mediaType,
      mimeType: item.mimeType,
      width: item.width,
      height: item.height,
      sizeBytes: item.sizeBytes,
      position: item.position,
      url: `/api/v1/posts/${row.publicId}/media/${item.id}`,
    })),
    likeCount: row.likeCount,
    commentCount: row.commentCount,
    likedByViewer: row.likedByViewer,
    viewerCanDelete: row.authorUserId === viewerUserId,
    originalPost,
    poll,
    mentions: mentions.map((mention) => ({
      userId: mention.userId,
      username: mention.username,
    })),
    friendTags: friendTags.map(toAuthor),
    businessTags: businessTags.map(toBusinessTag),
    event:
      row.eventPublicId && row.eventSlug && row.eventTitle
        ? {
            publicId: row.eventPublicId,
            slug: row.eventSlug,
            title: row.eventTitle,
          }
        : null,
    interest:
      row.interestPublicId && row.interestSlug && row.interestName
        ? { publicId: row.interestPublicId, slug: row.interestSlug, name: row.interestName }
        : null,
    showInFeed: row.showInFeed,
    boosted,
  };
}

function toBusinessTag(row: Omit<BusinessTagRow, 'postId'>) {
  return {
    publicId: row.publicId,
    slug: row.slug,
    name: row.name,
    logoUrl: row.logoKey ? `/api/v1/organizations/${row.slug}/media/logo` : null,
    verified: row.verified,
  };
}

function toAuthor(row: MentionCandidateRow) {
  return {
    userId: row.userId,
    username: row.username,
    displayName: row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`,
    avatarKey: null,
    avatarUrl: avatarUrl(row.userId, row.avatarKey),
  };
}

function toComments(rows: readonly PostCommentRow[], viewerUserId: string): PostComment[] {
  return rows.map((row) => toComment(row, viewerUserId));
}

function toComment(row: PostCommentRow, viewerUserId: string): PostComment {
  const displayName = row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`;
  const viewerOwnsComment = row.authorUserId === viewerUserId;
  return {
    publicId: row.publicId,
    author: {
      userId: row.authorUserId,
      username: row.username,
      displayName,
      avatarKey: null,
      avatarUrl: avatarUrl(row.authorUserId, row.avatarKey),
    },
    body: row.body,
    status: 'published',
    editedAt: row.editedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    viewerCanEdit: viewerOwnsComment,
    viewerCanDelete: viewerOwnsComment,
  };
}

function encodeCursor(row: PostRow | undefined): string | null {
  if (!row) {
    return null;
  }
  return Buffer.from(
    JSON.stringify({
      v: CURSOR_VERSION,
      publishedAt: row.publishedAt.toISOString(),
      publicId: row.publicId,
    }),
  ).toString('base64url');
}

function decodeCursor(cursor: string): { publishedAt: Date; publicId: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      v?: unknown;
      publishedAt?: unknown;
      publicId?: unknown;
    };
    if (
      parsed.v !== CURSOR_VERSION ||
      typeof parsed.publishedAt !== 'string' ||
      typeof parsed.publicId !== 'string'
    ) {
      throw new Error('Invalid cursor');
    }
    return { publishedAt: new Date(parsed.publishedAt), publicId: parsed.publicId };
  } catch {
    throw postError('FEED_CURSOR_INVALID', HttpStatus.BAD_REQUEST, 'Feed cursor is invalid');
  }
}

function encodeCommentsCursor(row: PostCommentRow | undefined): string | null {
  if (!row) {
    return null;
  }
  return Buffer.from(
    JSON.stringify({
      v: COMMENTS_CURSOR_VERSION,
      createdAt: row.createdAt.toISOString(),
      publicId: row.publicId,
    }),
  ).toString('base64url');
}

function decodeCommentsCursor(cursor: string): { createdAt: Date; publicId: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      v?: unknown;
      createdAt?: unknown;
      publicId?: unknown;
    };
    if (
      parsed.v !== COMMENTS_CURSOR_VERSION ||
      typeof parsed.createdAt !== 'string' ||
      typeof parsed.publicId !== 'string'
    ) {
      throw new Error('Invalid cursor');
    }
    return { createdAt: new Date(parsed.createdAt), publicId: parsed.publicId };
  } catch {
    throw postError(
      'COMMENTS_CURSOR_INVALID',
      HttpStatus.BAD_REQUEST,
      'Comments cursor is invalid',
    );
  }
}

function injectSponsored(posts: Post[], sponsored: SponsoredFeedItem) {
  const items = posts.map((post) => ({ type: 'post' as const, post }));
  const index = Math.min(3, items.length);
  return [...items.slice(0, index), sponsored, ...items.slice(index)];
}

function postingDenial(
  code:
    | 'POSTING_EVENT_NOT_FOUND'
    | 'POSTING_EVENT_ATTENDANCE_REQUIRED'
    | 'POSTING_EVENT_WINDOW_EXPIRED'
    | 'POSTING_EVENT_QUOTA_EXHAUSTED'
    | 'POSTING_EVENT_FEED_QUOTA_EXHAUSTED',
): HttpException {
  const messages: Record<typeof code, string> = {
    POSTING_EVENT_NOT_FOUND: 'Event not found',
    POSTING_EVENT_ATTENDANCE_REQUIRED: 'Mark yourself present at this event before creating a post',
    POSTING_EVENT_WINDOW_EXPIRED: 'The posting window for this event has ended',
    POSTING_EVENT_QUOTA_EXHAUSTED: 'All posting rights for this event have been used',
    POSTING_EVENT_FEED_QUOTA_EXHAUSTED: 'All home feed rights for this event have been used',
  };
  const status = code === 'POSTING_EVENT_NOT_FOUND' ? HttpStatus.NOT_FOUND : HttpStatus.FORBIDDEN;
  return postError(code, status, messages[code]);
}

function postError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}
