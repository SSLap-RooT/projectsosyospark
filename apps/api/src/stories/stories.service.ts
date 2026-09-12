import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  MAX_ACTIVE_STORIES,
  groupStoriesIntoRings,
  type CreateStoryRequest,
  type Story,
  type StoryQuota,
  type StoryRing,
} from '@sosyospark/contracts';
import type { ApiEnv } from '@sosyospark/config';
import type { DatabaseClient } from '@sosyospark/database';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { validateAndCleanImage } from '../posts/image-safety.js';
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
  ) {}

  async uploadMedia(userId: string, body: Buffer, declaredMimeType?: string) {
    if (body.length > this.env.POST_MEDIA_MAX_BYTES) {
      throw storyError('MEDIA_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE, 'Media is too large');
    }
    let cleaned: ReturnType<typeof validateAndCleanImage>;
    try {
      cleaned = validateAndCleanImage(body);
    } catch (error) {
      throw storyError(
        error instanceof Error ? error.message : 'MEDIA_INVALID',
        HttpStatus.BAD_REQUEST,
        'Unsupported or invalid image',
      );
    }
    if (declaredMimeType?.toLowerCase() !== cleaned.mimeType) {
      throw storyError('MEDIA_MIME_MISMATCH', HttpStatus.BAD_REQUEST, 'Mime mismatch');
    }
    const key = this.storage.createStoryImageKey(userId, extensionForMime(cleaned.mimeType));
    await this.storage.putObject({ key, body: cleaned.buffer, mimeType: cleaned.mimeType });
    const [row] = await this.database.sql<{ id: string }[]>`
      insert into post_media_uploads (
        owner_user_id, storage_key, media_type, mime_type, width, height, size_bytes
      )
      values (
        ${userId}, ${key}, 'image', ${cleaned.mimeType}, ${cleaned.width},
        ${cleaned.height}, ${cleaned.buffer.length}
      )
      returning id
    `;
    return {
      mediaToken: row?.id,
      media: {
        mediaType: 'image',
        mimeType: cleaned.mimeType,
        width: cleaned.width,
        height: cleaned.height,
        sizeBytes: cleaned.buffer.length,
      },
    };
  }

  async create(scope: ViewerScope, input: CreateStoryRequest): Promise<Story> {
    await this.moderation.assertMutationAllowed(scope.userId, 'posting');
    const publicId = await this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtext(${`story-quota:${scope.userId}`}))`;
      const [row] = await sql<{ count: number }[]>`
        select count(*)::int as count
        from stories
        where user_id = ${scope.userId}
          and deleted_at is null
          and expires_at > now()
      `;
      if ((row?.count ?? 0) >= MAX_ACTIVE_STORIES) {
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
    const rows = await this.visibleRows(scope);
    const stories = rows.map((row) => toStory(row, scope.userId));
    const activeCount = await this.countActiveStories(scope.userId);
    return {
      stories,
      rings: groupStoriesIntoRings(stories, scope.userId),
      quota: { activeCount, maxActive: MAX_ACTIVE_STORIES },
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
    const story = await this.get(scope, publicId, markViewed);
    if (!story) return null;
    const rows = await this.visibleRows(scope, {
      authorUserId: story.author.userId,
      oldestFirst: true,
    });
    return {
      story,
      items: rows.map((row) => toStory(row, scope.userId)),
    };
  }

  async media(scope: ViewerScope, publicId: string, mediaId: string) {
    const [row] = await this.database.sql<{ storage_key: string; mime_type: string }[]>`
      select sm.storage_key, sm.mime_type
      from stories s
      join story_media sm on sm.story_id = s.id
      where s.public_id = ${publicId} and sm.id = ${mediaId}
        and ${visibleStoryWhere(this.database, scope)}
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
    options?: { publicId?: string; authorUserId?: string; oldestFirst?: boolean },
  ): Promise<StoryRow[]> {
    const publicId = options?.publicId ?? null;
    const authorUserId = options?.authorUserId ?? null;
    const limit = publicId ? 1 : authorUserId ? MAX_ACTIVE_STORIES : 40;
    return this.database.sql<StoryRow[]>`
      select s.id, s.public_id, s.user_id, up.username, up.first_name, up.last_name,
        up.hide_last_name, up.avatar_key, s.visibility, s.text,
        sm.id as media_id, sm.mime_type, sm.width, sm.height, sm.size_bytes,
        (select count(*)::int from story_views sv where sv.story_id = s.id) as viewer_count,
        exists(select 1 from story_views sv where sv.story_id = s.id and sv.viewer_user_id = ${scope.userId}) as viewed_by_viewer,
        s.created_at, s.expires_at
      from stories s
      join story_media sm on sm.story_id = s.id
      join user_profiles up on up.user_id = s.user_id
      where ${visibleStoryWhere(this.database, scope)}
        and (${publicId}::uuid is null or s.public_id = ${publicId}::uuid)
        and (${authorUserId}::uuid is null or s.user_id = ${authorUserId}::uuid)
      order by
        case when ${options?.oldestFirst ?? false} then s.created_at end asc,
        case when ${!(options?.oldestFirst ?? false)} then s.created_at end desc
      limit ${limit}
    `;
  }
}

function visibleStoryWhere(database: DatabaseClient, scope: ViewerScope) {
  return database.sql`
    s.deleted_at is null
    and s.expires_at > now()
    and s.province_id = ${scope.provinceId}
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

function extensionForMime(mime: 'image/jpeg' | 'image/png' | 'image/webp'): 'jpg' | 'png' | 'webp' {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/png') return 'png';
  return 'webp';
}

function storyError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}
