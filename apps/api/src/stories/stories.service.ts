import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  MAX_ACTIVE_STORIES,
  createStoryRequestSchema,
  groupStoriesIntoRings,
  type CreateStoryRequest,
  type Story,
  type StoryArchiveResponse,
  type StoryLikeResponse,
  type StoryQuota,
  type StoryRing,
  type StorySaveResponse,
} from '@sosyospark/contracts';
import type { ApiEnv } from '@sosyospark/config';
import type { DatabaseClient } from '@sosyospark/database';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { PremiumService } from '../premium/premium.service.js';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';
import { sameImageMimeFamily } from '../posts/image-safety.js';
import { optimizeVideo, VIDEO_UPLOAD_MIME_TYPES } from '../posts/video-optimizer.js';
import { MediaAuditService } from '../posts/media-audit.service.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';

type StoryRow = {
  id: string;
  public_id: string;
  user_id: string;
  username: string;
  first_name: string;
  last_name: string;
  hide_last_name: boolean;
  avatar_key: string | null;
  visibility: 'public' | 'friends';
  text: string | null;
  media_id: string;
  mime_type: string;
  width: number | null;
  height: number | null;
  size_bytes: number;
  viewer_count: number;
  viewed_by_viewer: boolean;
  like_count: number;
  liked_by_viewer: boolean;
  saved_by_viewer: boolean;
  created_at: Date | string;
  expires_at: Date | string;
};

@Injectable()
export class StoriesService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
    @Inject(MediaAuditService) private readonly mediaAudit: MediaAuditService,
    @Inject(PremiumService) private readonly premium: PremiumService,
  ) {}

  async uploadMedia(userId: string, body: Buffer, declaredMimeType?: string) {
    const declared = declaredMimeType?.toLowerCase();
    const isVideo = VIDEO_UPLOAD_MIME_TYPES.some((mime) => mime === declared);
    if (isVideo) {
      const maxBytes = this.env.STORY_VIDEO_MAX_BYTES;
      if (body.length > maxBytes) {
        throw storyError('MEDIA_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, 'Media is too large');
      }
      try {
        const video = await optimizeVideo(
          body,
          {
            maxSeconds: this.env.STORY_VIDEO_MAX_SECONDS,
            maxBytes,
          },
          declared!,
        );
        const key = this.storage.createStoryVideoKey(userId, 'mp4');
        await this.storage.putObject({ key, body: video.buffer, mimeType: video.mimeType });
        const [row] = await this.database.sql<{ id: string }[]>`
          insert into post_media_uploads (
            owner_user_id, storage_key, media_type, mime_type, width, height, size_bytes
          )
          values (
            ${userId}, ${key}, 'video', ${video.mimeType}, ${video.width},
            ${video.height}, ${video.buffer.length}
          )
          returning id
        `;
        return {
          mediaToken: row?.id,
          media: {
            mediaType: 'video',
            mimeType: video.mimeType,
            width: video.width,
            height: video.height,
            sizeBytes: video.buffer.length,
          },
        };
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'MEDIA_INVALID';
        await this.mediaAudit.recordInvalidMedia({
          userId,
          surface: 'story',
          reason,
          declaredMimeType,
          sizeBytes: body.length,
        });
        throw storyError(reason, HttpStatus.BAD_REQUEST, 'Unsupported or invalid video');
      }
    }
    if (body.length > this.env.POST_MEDIA_MAX_BYTES) {
      throw storyError('MEDIA_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, 'Media is too large');
    }
    let optimized: Awaited<ReturnType<typeof createOptimizedPlatformImage>>;
    try {
      optimized = await createOptimizedPlatformImage(body);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'MEDIA_INVALID';
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'story',
        reason,
        declaredMimeType,
        sizeBytes: body.length,
      });
      throw storyError(reason, HttpStatus.BAD_REQUEST, 'Unsupported or invalid image');
    }
    if (!sameImageMimeFamily(declaredMimeType?.toLowerCase() ?? '', optimized.source.mimeType)) {
      await this.mediaAudit.recordInvalidMedia({
        userId,
        surface: 'story',
        reason: 'MEDIA_MIME_MISMATCH',
        declaredMimeType,
        sizeBytes: body.length,
      });
      throw storyError('MEDIA_MIME_MISMATCH', HttpStatus.BAD_REQUEST, 'Mime mismatch');
    }
    const key = this.storage.createStoryImageKey(userId, 'webp');
    await this.storage.putObject({ key, body: optimized.webp, mimeType: 'image/webp' });
    const [row] = await this.database.sql<{ id: string }[]>`
      insert into post_media_uploads (
        owner_user_id, storage_key, media_type, mime_type, width, height, size_bytes
      )
      values (
        ${userId}, ${key}, 'image', 'image/webp', ${optimized.width},
        ${optimized.height}, ${optimized.webp.length}
      )
      returning id
    `;
    return {
      mediaToken: row?.id,
      media: {
        mediaType: 'image',
        mimeType: 'image/webp',
        width: optimized.width,
        height: optimized.height,
        sizeBytes: optimized.webp.length,
      },
    };
  }

  async create(scope: ViewerScope, input: CreateStoryRequest): Promise<Story> {
    input = createStoryRequestSchema.parse(input);
    await this.moderation.assertMutationAllowed(scope.userId, 'posting');
    const publicId = await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtext(${`story-quota:${scope.userId}`}))`;

      // Preserve the active window across midnight, including custom quotas above five.
      const entitlements = await this.premium.entitlements(scope.userId);
      const dailyLimit = entitlements.dailyStoryLimit;
      const [dailyRow] = await sql<{ count: number }[]>`
        select count(*)::int as count
        from stories
        where user_id = ${scope.userId}
          and deleted_at is null
          and created_at >= date_trunc('day', now())
      `;
      const dailyCount = dailyRow?.count ?? 0;
      if (dailyCount >= dailyLimit) {
        throw storyError(
          'STORY_DAILY_LIMIT_EXCEEDED',
          HttpStatus.FORBIDDEN,
          'Daily story limit exceeded',
        );
      }

      const [row] = await sql<{ count: number }[]>`
        select count(*)::int as count
        from stories
        where user_id = ${scope.userId}
          and deleted_at is null
          and expires_at > now()
      `;
      if ((row?.count ?? 0) >= Math.max(MAX_ACTIVE_STORIES, dailyLimit)) {
        throw storyError('STORY_LIMIT_REACHED', HttpStatus.CONFLICT, 'Active story limit reached');
      }
      const [created] = await sql<{ public_id: string }[]>`
        with upload as (
          update post_media_uploads
          set status = 'attached', attached_at = now()
          where id = ${input.mediaToken}
            and owner_user_id = ${scope.userId}
            and status = 'pending'
          returning *
        ), story as (
          insert into stories (
            user_id, province_id, district_id, visibility, text, expires_at
          )
          select ${scope.userId}, ${scope.provinceId}, ${scope.districtId},
            ${input.visibility}, ${normalizeText(input.text)}, now() + interval '24 hours'
          from upload
          returning id, public_id
        )
        insert into story_media (story_id, storage_key, media_type, mime_type, width, height, size_bytes)
        select story.id, upload.storage_key, upload.media_type::text::story_media_type, upload.mime_type,
          upload.width, upload.height, upload.size_bytes
        from story, upload
        returning (select public_id from story)
      `;
      if (!created?.public_id) {
        throw storyError('STORY_MEDIA_NOT_FOUND', HttpStatus.BAD_REQUEST, 'Story media not found');
      }
      return created.public_id;
    });
    this.emitInvalidated(scope.provinceId);
    const story = await this.get(scope, publicId, false);
    if (!story) throw new Error('Created story is not visible to creator');
    return story;
  }

  async list(
    scope: ViewerScope,
  ): Promise<{ stories: Story[]; rings: StoryRing[]; quota: StoryQuota }> {
    const [rows, activeCount, entitlements, dailyRows] = await Promise.all([
      this.visibleRows(scope),
      this.countActiveStories(scope.userId),
      this.premium.entitlements(scope.userId),
      this.database.sql<{ count: number }[]>`
        select count(*)::int as count
        from stories
        where user_id = ${scope.userId}
          and deleted_at is null
          and created_at >= date_trunc('day', now())
      `,
    ]);
    const stories = rows.map((row) => toStory(row, scope.userId));
    const dailyCount = dailyRows[0]?.count ?? 0;
    return {
      stories,
      rings: groupStoriesIntoRings(stories, scope.userId),
      quota: {
        activeCount,
        maxActive: Math.max(MAX_ACTIVE_STORIES, entitlements.dailyStoryLimit),
        dailyCount,
        dailyLimit: entitlements.dailyStoryLimit,
      },
    };
  }

  async get(scope: ViewerScope, publicId: string, markViewed = true): Promise<Story | null> {
    const rows = await this.visibleRows(scope, { publicId });
    const row = rows[0];
    if (!row) return null;
    if (markViewed && row.user_id !== scope.userId) {
      await this.database.sql`
        insert into story_views (story_id, viewer_user_id)
        values (${row.id}, ${scope.userId})
        on conflict (story_id, viewer_user_id) do nothing
      `;
    }
    return toStory(row, scope.userId);
  }

  async getSession(
    scope: ViewerScope,
    publicId: string,
    markViewed = true,
  ): Promise<{ story: Story; items: Story[] } | null> {
    const targetRows = await this.visibleRows(scope, { publicId, period: 'all' });
    const target = targetRows[0];
    if (!target) return null;
    const markViewedRequest =
      markViewed && target.user_id !== scope.userId
        ? this.database.sql`
            insert into story_views (story_id, viewer_user_id)
            values (${target.id}, ${scope.userId})
            on conflict (story_id, viewer_user_id) do nothing
          `
        : Promise.resolve();
    const [rows] = await Promise.all([
      this.visibleRows(scope, {
        authorUserId: target.user_id,
        oldestFirst: true,
        period: new Date(target.expires_at).getTime() <= Date.now() ? 'archive' : 'active',
      }),
      markViewedRequest,
    ]);
    return {
      story: toStory(target, scope.userId),
      items: (rows.some((row) => row.id === target.id) ? rows : [...rows, target])
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        .map((row) => toStory(row, scope.userId)),
    };
  }

  async media(scope: ViewerScope, publicId: string, mediaId: string) {
    const [row] = await this.database.sql<{ storage_key: string; mime_type: string }[]>`
      select sm.storage_key, sm.mime_type
      from stories s
      join story_media sm on sm.story_id = s.id
      where s.public_id = ${publicId} and sm.id = ${mediaId}
        and ${visibleStoryWhere(this.database, scope, 'all')}
      limit 1
    `;
    if (!row) throw storyError('STORY_NOT_FOUND', HttpStatus.NOT_FOUND, 'Story not found');
    return this.storage.getObject(row.storage_key);
  }

  async viewers(scope: ViewerScope, publicId: string) {
    const [story] = await this.database.sql<{ id: string }[]>`
      select id from stories where public_id = ${publicId} and user_id = ${scope.userId} limit 1
    `;
    if (!story) throw storyError('STORY_NOT_FOUND', HttpStatus.NOT_FOUND, 'Story not found');
    const rows = await this.database.sql<
      {
        user_id: string;
        username: string;
        first_name: string;
        last_name: string;
        hide_last_name: boolean;
        avatar_key: string | null;
        viewed_at: Date | string;
      }[]
    >`
      select up.user_id, up.username, up.first_name, up.last_name, up.hide_last_name,
        up.avatar_key, sv.created_at as viewed_at
      from story_views sv
      join user_profiles up on up.user_id = sv.viewer_user_id
      where sv.story_id = ${story.id}
      order by sv.created_at desc
    `;
    return {
      viewers: rows.map((row) => ({
        userId: row.user_id,
        username: row.username,
        displayName: row.hide_last_name ? row.first_name : `${row.first_name} ${row.last_name}`,
        avatarKey: null,
        viewedAt: toIso(row.viewed_at),
      })),
    };
  }

  async delete(scope: ViewerScope, publicId: string): Promise<void> {
    const [deleted] = await this.database.sql<{ public_id: string }[]>`
      update stories set deleted_at = coalesce(deleted_at, now()), updated_at = now()
      where public_id = ${publicId} and user_id = ${scope.userId} and deleted_at is null
      returning public_id
    `;
    if (!deleted) {
      throw storyError('STORY_NOT_FOUND', HttpStatus.NOT_FOUND, 'Story not found');
    }
    this.emitInvalidated(scope.provinceId);
  }

  async like(scope: ViewerScope, publicId: string): Promise<StoryLikeResponse> {
    const story = await this.requireStory(scope, publicId);
    await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtext(${`story-like:${story.id}`}))`;
      await sql`
        insert into story_likes (story_id, user_id)
        values (${story.id}, ${scope.userId})
        on conflict (story_id, user_id) do nothing
      `;
    });
    const [row] = await this.database.sql<{ count: number }[]>`
      select count(*)::int as count from story_likes where story_id = ${story.id}
    `;
    return { liked: true, likeCount: row?.count ?? 0 };
  }

  async unlike(scope: ViewerScope, publicId: string): Promise<StoryLikeResponse> {
    const story = await this.requireStory(scope, publicId);
    await this.database.sql`
      delete from story_likes
      where story_id = ${story.id} and user_id = ${scope.userId}
    `;
    const [row] = await this.database.sql<{ count: number }[]>`
      select count(*)::int as count from story_likes where story_id = ${story.id}
    `;
    return { liked: false, likeCount: row?.count ?? 0 };
  }

  async save(scope: ViewerScope, publicId: string): Promise<StorySaveResponse> {
    const story = await this.requireStory(scope, publicId);
    await this.database.sql`
      insert into saved_items (user_id, entity_type, entity_public_id)
      values (${scope.userId}, 'story', ${story.public_id})
      on conflict (user_id, entity_type, entity_public_id) do nothing
    `;
    return { saved: true };
  }

  async unsave(scope: ViewerScope, publicId: string): Promise<StorySaveResponse> {
    const story = await this.requireStory(scope, publicId);
    await this.database.sql`
      delete from saved_items
      where user_id = ${scope.userId}
        and entity_type = 'story'
        and entity_public_id = ${story.public_id}
    `;
    return { saved: false };
  }

  async shareDm(
    scope: ViewerScope,
    publicId: string,
    recipientUserId: string,
  ): Promise<{ ok: true }> {
    const story = await this.requireStory(scope, publicId);
    if (recipientUserId === scope.userId) {
      throw storyError(
        'STORY_SHARE_SELF',
        HttpStatus.BAD_REQUEST,
        'Cannot share a story with yourself',
      );
    }
    const [recipient] = await this.database.sql<{ id: string }[]>`
      select id from users where id = ${recipientUserId} and account_kind = 'member' and status = 'active'
      limit 1
    `;
    if (!recipient) {
      throw storyError(
        'STORY_SHARE_RECIPIENT_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Recipient not found',
      );
    }
    const blocked = await this.database.sql<{ count: number }[]>`
      select count(*)::int as count
      from user_blocks
      where (blocker_user_id = ${scope.userId} and blocked_user_id = ${recipientUserId})
         or (blocker_user_id = ${recipientUserId} and blocked_user_id = ${scope.userId})
    `;
    if ((blocked[0]?.count ?? 0) > 0) {
      throw storyError('STORY_SHARE_BLOCKED', HttpStatus.FORBIDDEN, 'Sharing is not allowed');
    }
    const conversation = await this.database.sql.begin(async (sql) => {
      const [existing] = await sql<{ id: string }[]>`
        select c.id
        from dm_conversations c
        join dm_participants me on me.conversation_id = c.id and me.user_id = ${scope.userId}
        join dm_participants peer on peer.conversation_id = c.id and peer.user_id = ${recipientUserId}
        where c.event_id is null
        limit 1
      `;
      if (existing) return existing.id;
      const [created] = await sql<{ id: string }[]>`
        insert into dm_conversations (user_low_id, user_high_id)
        values (
          least(${scope.userId}::uuid, ${recipientUserId}::uuid),
          greatest(${scope.userId}::uuid, ${recipientUserId}::uuid)
        )
        returning id
      `;
      if (!created) throw storyError('STORY_SHARE_FAILED', HttpStatus.CONFLICT, 'Share failed');
      await sql`
        insert into dm_participants (conversation_id, user_id)
        values (${created.id}, ${scope.userId}), (${created.id}, ${recipientUserId})
        on conflict do nothing
      `;
      return created.id;
    });
    const body = `Hikâyeyi paylaştım: /hikayeler/${story.public_id}`;
    await this.database.sql`
      insert into dm_messages (conversation_id, sender_user_id, body)
      values (${conversation}, ${scope.userId}, ${body})
    `;
    await this.database.sql`
      update dm_conversations
      set last_message_at = now(), last_message_preview = ${body.slice(0, 140)}, updated_at = now()
      where id = ${conversation}
    `;
    this.realtime.emit({
      channel: 'message',
      recipientUserId,
      type: 'message.created',
      payload: {},
    });
    return { ok: true };
  }

  async archive(scope: ViewerScope, username: string): Promise<StoryArchiveResponse> {
    const rows = await this.database.sql<StoryRow[]>`
      select s.id, s.public_id, s.user_id, up.username, up.first_name, up.last_name,
        up.hide_last_name, up.avatar_key, s.visibility, s.text,
        sm.id as media_id, sm.mime_type, sm.width, sm.height, sm.size_bytes,
        (select count(*)::int from story_views sv where sv.story_id = s.id) as viewer_count,
        exists(select 1 from story_views sv where sv.story_id = s.id and sv.viewer_user_id = ${scope.userId}) as viewed_by_viewer,
        (select count(*)::int from story_likes sl where sl.story_id = s.id) as like_count,
        exists(select 1 from story_likes sl where sl.story_id = s.id and sl.user_id = ${scope.userId}) as liked_by_viewer,
        exists(select 1 from saved_items si where si.user_id = ${scope.userId} and si.entity_type = 'story' and si.entity_public_id = s.public_id) as saved_by_viewer,
        s.created_at, s.expires_at
      from stories s
      join story_media sm on sm.story_id = s.id
      join user_profiles up on up.user_id = s.user_id
      where up.normalized_username = ${username.toLowerCase()}
        and ${visibleStoryWhere(this.database, scope, 'archive')}
      order by s.created_at desc
      limit 60
    `;
    const stories = rows.map((row) => toStory(row, scope.userId));
    return { stories, total: stories.length };
  }

  private async requireStory(
    scope: ViewerScope,
    publicId: string,
  ): Promise<{ id: string; public_id: string }> {
    const [row] = await this.database.sql<{ id: string; public_id: string }[]>`
      select s.id, s.public_id
      from stories s
      where s.public_id = ${publicId}
        and ${visibleStoryWhere(this.database, scope)}
      limit 1
    `;
    if (!row) {
      throw storyError('STORY_NOT_FOUND', HttpStatus.NOT_FOUND, 'Story not found');
    }
    return row;
  }

  private async countActiveStories(userId: string): Promise<number> {
    const [row] = await this.database.sql<{ count: number }[]>`
      select count(*)::int as count
      from stories
      where user_id = ${userId}
        and deleted_at is null
        and expires_at > now()
    `;
    return row?.count ?? 0;
  }

  private emitInvalidated(provinceId: string): void {
    this.realtime.emit({
      channel: 'story',
      provinceId,
      type: 'stories.invalidated',
      payload: {},
    });
  }

  private async visibleRows(
    scope: ViewerScope,
    options?: {
      publicId?: string;
      authorUserId?: string;
      oldestFirst?: boolean;
      period?: StoryPeriod;
    },
  ): Promise<StoryRow[]> {
    const publicId = options?.publicId ?? null;
    const authorUserId = options?.authorUserId ?? null;
    const limit = publicId ? 1 : options?.period === 'archive' ? 60 : 40;
    return this.database.sql<StoryRow[]>`
      select s.id, s.public_id, s.user_id, up.username, up.first_name, up.last_name,
        up.hide_last_name, up.avatar_key, s.visibility, s.text,
        sm.id as media_id, sm.mime_type, sm.width, sm.height, sm.size_bytes,
        (select count(*)::int from story_views sv where sv.story_id = s.id) as viewer_count,
        exists(select 1 from story_views sv where sv.story_id = s.id and sv.viewer_user_id = ${scope.userId}) as viewed_by_viewer,
        (select count(*)::int from story_likes sl where sl.story_id = s.id) as like_count,
        exists(select 1 from story_likes sl where sl.story_id = s.id and sl.user_id = ${scope.userId}) as liked_by_viewer,
        exists(select 1 from saved_items si where si.user_id = ${scope.userId} and si.entity_type = 'story' and si.entity_public_id = s.public_id) as saved_by_viewer,
        s.created_at, s.expires_at
      from stories s
      join story_media sm on sm.story_id = s.id
      join user_profiles up on up.user_id = s.user_id
      where ${visibleStoryWhere(this.database, scope, options?.period)}
        and (${publicId}::uuid is null or s.public_id = ${publicId}::uuid)
        and (${authorUserId}::uuid is null or s.user_id = ${authorUserId}::uuid)
      order by
        case when ${options?.oldestFirst ?? false} then s.created_at end asc,
        case when ${!(options?.oldestFirst ?? false)} then s.created_at end desc
      limit ${limit}
    `;
  }
}

type StoryPeriod = 'active' | 'archive' | 'all';

function visibleStoryWhere(
  database: DatabaseClient,
  scope: ViewerScope,
  period: StoryPeriod = 'active',
) {
  return database.sql`
    s.deleted_at is null
    and (${period} = 'all' or (${period} = 'active' and s.expires_at > now())
      or (${period} = 'archive' and s.expires_at <= now()))
    and (s.province_id = ${scope.provinceId}
      or (${period} <> 'active' and s.expires_at <= now() and s.user_id = ${scope.userId}))
    and (
      s.user_id = ${scope.userId}
      or s.visibility = 'public'
      or (
        s.visibility = 'friends'
        and exists (
          select 1 from friendships f
          where (f.user_low_id = least(s.user_id, ${scope.userId}::uuid)
            and f.user_high_id = greatest(s.user_id, ${scope.userId}::uuid))
        )
      )
    )
    and not exists (
      select 1 from user_blocks ub
      where (ub.blocker_user_id = ${scope.userId} and ub.blocked_user_id = s.user_id)
         or (ub.blocker_user_id = s.user_id and ub.blocked_user_id = ${scope.userId})
    )
  `;
}

function toStory(row: StoryRow, viewerUserId: string): Story {
  return {
    publicId: row.public_id,
    author: {
      userId: row.user_id,
      username: row.username,
      displayName: row.hide_last_name ? row.first_name : `${row.first_name} ${row.last_name}`,
      avatarKey: null,
    },
    visibility: row.visibility,
    text: row.text,
    media: {
      id: row.media_id,
      mimeType: row.mime_type,
      width: row.width,
      height: row.height,
      sizeBytes: row.size_bytes,
      url: `/api/v1/stories/${row.public_id}/media/${row.media_id}`,
    },
    viewerCount: row.viewer_count,
    viewedByViewer: row.viewed_by_viewer || row.user_id === viewerUserId,
    viewerCanDelete: row.user_id === viewerUserId,
    likeCount: row.like_count,
    likedByViewer: row.liked_by_viewer,
    savedByViewer: row.saved_by_viewer,
    createdAt: toIso(row.created_at),
    expiresAt: toIso(row.expires_at),
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function normalizeText(text: string | null | undefined): string | null {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

function storyError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}
