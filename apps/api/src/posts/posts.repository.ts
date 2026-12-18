import { HttpException, Inject, Injectable } from '@nestjs/common';
import {
  boostedPosts,
  districts,
  eventCheckIns,
  eventParticipations,
  eventPostQuotas,
  events,
  friendships,
  groupMemberships,
  groups,
  interests,
  organizationProfiles,
  organizations,
  postComments,
  postBusinessTags,
  postFriendTags,
  contentMentions,
  postPollOptions,
  postPolls,
  postPollVotes,
  postLikes,
  postMedia,
  postMediaUploads,
  posts,
  provinces,
  userInterests,
  userProfiles,
  userBlocks,
  users,
  type Database,
  type DatabaseClient,
} from '@sosyospark/database';
import {
  and,
  asc,
  gt,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import {
  EVENT_FEED_QUOTA_LIMIT,
  EVENT_POST_QUOTA_LIMIT,
  EVENT_POSTING_WINDOW_MS,
  postingClosesAt,
  remainingEventFeedPosts,
  remainingEventPosts,
} from './event-posting-policy.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { canAdminModeratePost } from './post-policy.js';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface PendingUpload {
  id: string;
  ownerUserId: string;
  storageKey: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
}

export interface PostRow {
  id: string;
  publicId: string;
  authorUserId: string;
  groupId: string | null;
  organizationId: string | null;
  organizationPublicId: string | null;
  organizationSlug: string | null;
  organizationName: string | null;
  organizationLogoKey: string | null;
  organizationVerified: boolean | null;
  eventId: string | null;
  eventPublicId: string | null;
  eventSlug: string | null;
  eventTitle: string | null;
  interestPublicId: string | null;
  interestSlug: string | null;
  interestName: string | null;
  showInFeed: boolean;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  provinceId: string;
  districtId: string | null;
  provinceSlug: string;
  districtSlug: string | null;
  scope: 'province' | 'district';
  visibility: 'public' | 'same_city' | 'friends' | 'members';
  kind: 'standard' | 'repost' | 'poll';
  originalPostId: string | null;
  status: 'published' | 'deleted' | 'hidden';
  body: string | null;
  publishedAt: Date;
  editedAt: Date | null;
  likeCount: number;
  commentCount: number;
  likedByViewer: boolean;
}

export interface PostMediaRow {
  id: string;
  postId: string;
  storageKey: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  position: number;
}

export interface PostCommentRow {
  id: string;
  publicId: string;
  postId: string;
  authorUserId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  body: string;
  status: 'published';
  editedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PollRow {
  postId: string;
  publicId: string;
  question: string | null;
  closesAt: Date | null;
  optionPublicId: string;
  optionBody: string;
  optionPosition: number;
  optionVoteCount: number;
  votedByViewer: boolean;
  viewerOptionPublicId: string | null;
}

export interface MentionRow {
  entityId: string;
  userId: string;
  username: string;
}

export interface MentionCandidateRow {
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
}

export interface FriendTagRow extends MentionCandidateRow {
  postId: string;
}

export interface BusinessTagRow {
  postId: string;
  profileId: string;
  publicId: string;
  slug: string;
  name: string;
  logoKey: string | null;
  verified: boolean;
}

@Injectable()
export class PostsRepository {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async listNewsForPosts(postIds: readonly string[]) {
    if (!postIds.length) return [];
    return this.database.sql<
      {
        postId: string;
        publicId: string;
        provinceName: string;
        isReporter: boolean;
        publicSlug: string | null;
        title: string | null;
        editorialSlug: string | null;
        editorialBody: string | null;
        imageGenerated: boolean | null;
      }[]
    >`
      select n.post_id as "postId", n.public_id as "publicId", p.name as "provinceName",
        exists (select 1 from local_reporters r join user_locations ul on ul.user_id = r.user_id and ul.is_active = true
          where r.user_id = n.author_user_id and r.province_id = n.province_id and r.status = 'active'
            and ul.province_id = r.province_id) as "isReporter", null::text as "editorialSlug",
        null::text as "editorialBody", null::boolean as "imageGenerated", publication.slug as "publicSlug", published.title
      from local_news n join provinces p on p.id = n.province_id
      left join local_news_revisions published on published.news_id=n.id and published.revision=n.published_revision
      left join public_news_publications publication on publication.origin = 'community' and publication.post_id = n.post_id
      where n.post_id in ${this.database.sql([...postIds])}
      union all
      select n.post_id, n.public_id, p.name, false, n.slug, n.title || chr(10) || chr(10) || n.body,
        n.image_storage_key is not null and n.image_generated, publication.slug, n.title
      from editorial_news n join provinces p on p.id = n.province_id
      left join public_news_publications publication on publication.origin = 'editorial' and publication.post_id = n.post_id
      where n.status = 'published' and n.post_id in ${this.database.sql([...postIds])}
    `;
  }

  transaction<T>(callback: (tx: Tx) => Promise<T>): Promise<T> {
    return this.database.db.transaction(callback);
  }

  async createPendingUpload(params: {
    ownerUserId: string;
    storageKey: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4' | 'video/webm';
    width: number | null;
    height: number | null;
    sizeBytes: number;
    hasAudio?: boolean;
  }): Promise<PendingUpload> {
    const rows = await this.database.db
      .insert(postMediaUploads)
      .values({
        ownerUserId: params.ownerUserId,
        storageKey: params.storageKey,
        mediaType: params.mimeType.startsWith('video/') ? 'video' : 'image',
        mimeType: params.mimeType,
        width: params.width,
        height: params.height,
        sizeBytes: params.sizeBytes,
        hasAudio: params.hasAudio ?? null,
      })
      .returning();
    return rows[0] as PendingUpload;
  }

  async findPendingUploadsForOwner(
    ownerUserId: string,
    uploadIds: readonly string[],
    tx: Tx,
  ): Promise<PendingUpload[]> {
    if (uploadIds.length === 0) {
      return [];
    }
    const rows = await tx
      .select()
      .from(postMediaUploads)
      .where(
        and(
          eq(postMediaUploads.ownerUserId, ownerUserId),
          eq(postMediaUploads.status, 'pending'),
          inArray(postMediaUploads.id, [...uploadIds]),
        ),
      );
    return rows as PendingUpload[];
  }

  async createPost(params: {
    tx: Tx;
    scope: ViewerScope;
    postScope: 'province' | 'district';
    visibility: 'public' | 'same_city' | 'friends';
    kind?: 'standard' | 'repost' | 'poll';
    originalPostId?: string | null;
    body: string | null;
    uploads: readonly PendingUpload[];
    groupId?: string;
    organizationId?: string;
    organizationLocation?: { provinceId: string; districtId: string };
    eventId?: string | null;
    interestId?: string | null;
    showInFeed?: boolean;
    now: Date;
  }): Promise<{ id: string; publicId: string }> {
    const rows = await params.tx
      .insert(posts)
      .values({
        authorUserId: params.scope.userId,
        groupId: params.groupId ?? null,
        organizationId: params.organizationId ?? null,
        eventId: params.eventId ?? null,
        interestId: params.interestId ?? null,
        showInFeed: params.showInFeed ?? true,
        provinceId: params.organizationLocation?.provinceId ?? params.scope.provinceId,
        districtId:
          params.postScope === 'district'
            ? (params.organizationLocation?.districtId ?? params.scope.districtId)
            : null,
        scope: params.postScope,
        visibility: params.visibility,
        kind: params.kind ?? 'standard',
        originalPostId: params.originalPostId ?? null,
        body: params.body,
        status: 'published',
        publishedAt: params.now,
        createdAt: params.now,
        updatedAt: params.now,
      })
      .returning({ id: posts.id, publicId: posts.publicId });
    const post = rows[0];
    if (!post) {
      throw new Error('Post insert failed');
    }

    if (params.uploads.length > 0) {
      await params.tx.insert(postMedia).values(
        params.uploads.map((upload, position) => ({
          postId: post.id,
          storageKey: upload.storageKey,
          mediaType: upload.mediaType,
          mimeType: upload.mimeType,
          width: upload.width,
          height: upload.height,
          sizeBytes: upload.sizeBytes,
          position,
          createdAt: params.now,
        })),
      );
      await params.tx
        .update(postMediaUploads)
        .set({ status: 'attached', attachedAt: params.now })
        .where(
          inArray(
            postMediaUploads.id,
            params.uploads.map((upload) => upload.id),
          ),
        );
    }

    return post;
  }

  async hasCheckedInEventParticipation(userId: string): Promise<boolean> {
    const events = await this.listEligiblePostingEvents(userId, new Date());
    return events.length > 0;
  }

  async listEligiblePostingEvents(
    userId: string,
    now: Date,
  ): Promise<
    {
      eventId: string;
      publicId: string;
      slug: string;
      title: string;
      endsAt: Date;
      postingClosesAt: Date;
      usedPosts: number;
      remainingPosts: number;
      usedFeedPosts: number;
      remainingFeedPosts: number;
    }[]
  > {
    const windowStart = new Date(now.getTime() - EVENT_POSTING_WINDOW_MS);
    const rows = await this.database.db
      .select({
        eventId: events.id,
        publicId: events.publicId,
        slug: events.slug,
        title: events.title,
        endsAt: events.endsAt,
        usedPosts: eventPostQuotas.consumedPostCount,
        usedFeedPosts: eventPostQuotas.consumedFeedCount,
      })
      .from(eventCheckIns)
      .innerJoin(eventParticipations, eq(eventParticipations.id, eventCheckIns.participationId))
      .innerJoin(events, eq(events.id, eventCheckIns.eventId))
      .leftJoin(
        eventPostQuotas,
        and(
          eq(eventPostQuotas.userId, eventParticipations.userId),
          eq(eventPostQuotas.eventId, events.id),
        ),
      )
      .where(
        and(
          eq(eventParticipations.userId, userId),
          eq(eventCheckIns.attendanceLevel, 'verified'),
          inArray(events.status, ['published', 'completed']),
          gte(events.endsAt, windowStart),
          or(
            isNull(eventPostQuotas.consumedPostCount),
            lt(eventPostQuotas.consumedPostCount, EVENT_POST_QUOTA_LIMIT),
          ),
        ),
      )
      .orderBy(desc(events.endsAt), desc(events.publicId));
    return rows.flatMap((row) => {
      const endsAt = row.endsAt instanceof Date ? row.endsAt : new Date(row.endsAt);
      if (Number.isNaN(endsAt.getTime())) {
        return [];
      }
      const usedPosts = Number(row.usedPosts ?? 0);
      const usedFeedPosts = Number(row.usedFeedPosts ?? 0);
      return [
        {
          eventId: row.eventId,
          publicId: row.publicId,
          slug: row.slug,
          title: row.title,
          endsAt,
          postingClosesAt: postingClosesAt(endsAt),
          usedPosts,
          remainingPosts: remainingEventPosts(usedPosts),
          usedFeedPosts,
          remainingFeedPosts: remainingEventFeedPosts(usedFeedPosts),
        },
      ];
    });
  }

  async resolveEligibleFriendTags(
    tx: Tx,
    viewerUserId: string,
    requestedUserIds: readonly string[],
  ): Promise<MentionCandidateRow[]> {
    const userIds = [...new Set(requestedUserIds)];
    if (userIds.length === 0) return [];
    const rows = await tx
      .select({
        userId: userProfiles.userId,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
      })
      .from(userProfiles)
      .innerJoin(users, eq(users.id, userProfiles.userId))
      .innerJoin(
        friendships,
        or(
          and(
            eq(friendships.userLowId, viewerUserId),
            eq(friendships.userHighId, userProfiles.userId),
          ),
          and(
            eq(friendships.userHighId, viewerUserId),
            eq(friendships.userLowId, userProfiles.userId),
          ),
        ),
      )
      .where(
        and(
          inArray(userProfiles.userId, userIds),
          eq(users.status, 'active'),
          eq(users.accountKind, 'member'),
          sql`NOT EXISTS (
            SELECT 1 FROM ${userBlocks}
            WHERE (${userBlocks.blockerUserId} = ${viewerUserId} AND ${userBlocks.blockedUserId} = ${userProfiles.userId})
               OR (${userBlocks.blockerUserId} = ${userProfiles.userId} AND ${userBlocks.blockedUserId} = ${viewerUserId})
          )`,
        ),
      );
    return rows as MentionCandidateRow[];
  }

  async resolveEligibleBusinessTags(
    tx: Tx,
    provinceId: string,
    requestedPublicIds: readonly string[],
  ): Promise<Omit<BusinessTagRow, 'postId'>[]> {
    const publicIds = [...new Set(requestedPublicIds)];
    if (publicIds.length === 0) return [];
    const rows = await tx
      .select({
        profileId: organizationProfiles.id,
        publicId: organizationProfiles.publicId,
        slug: organizationProfiles.slug,
        name: organizationProfiles.displayName,
        logoKey: organizationProfiles.logoKey,
        verified: organizationProfiles.verified,
      })
      .from(organizationProfiles)
      .innerJoin(organizations, eq(organizations.id, organizationProfiles.organizationId))
      .where(
        and(
          inArray(organizationProfiles.publicId, publicIds),
          eq(organizationProfiles.provinceId, provinceId),
          eq(organizationProfiles.status, 'active'),
          eq(organizations.status, 'active'),
          eq(organizations.type, 'business'),
        ),
      );
    return rows as Omit<BusinessTagRow, 'postId'>[];
  }

  async insertEntityTags(params: {
    tx: Tx;
    postId: string;
    friendUserIds: readonly string[];
    businessProfileIds: readonly string[];
    now: Date;
  }): Promise<void> {
    if (params.friendUserIds.length > 0) {
      await params.tx.insert(postFriendTags).values(
        params.friendUserIds.map((taggedUserId) => ({
          postId: params.postId,
          taggedUserId,
          createdAt: params.now,
        })),
      );
    }
    if (params.businessProfileIds.length > 0) {
      await params.tx.insert(postBusinessTags).values(
        params.businessProfileIds.map((organizationProfileId) => ({
          postId: params.postId,
          organizationProfileId,
          createdAt: params.now,
        })),
      );
    }
  }

  async searchEligibleFriendTags(params: {
    viewerUserId: string;
    q: string;
    limit: number;
  }): Promise<MentionCandidateRow[]> {
    const pattern = `%${params.q.toLocaleLowerCase('tr')}%`;
    const rows = await this.database.db
      .select({
        userId: userProfiles.userId,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
      })
      .from(userProfiles)
      .innerJoin(users, eq(users.id, userProfiles.userId))
      .innerJoin(
        friendships,
        or(
          and(
            eq(friendships.userLowId, params.viewerUserId),
            eq(friendships.userHighId, userProfiles.userId),
          ),
          and(
            eq(friendships.userHighId, params.viewerUserId),
            eq(friendships.userLowId, userProfiles.userId),
          ),
        ),
      )
      .where(
        and(
          eq(users.status, 'active'),
          eq(users.accountKind, 'member'),
          or(
            sql`${userProfiles.normalizedUsername} LIKE ${pattern}`,
            sql`lower(${userProfiles.firstName}) LIKE ${pattern}`,
            sql`lower(${userProfiles.lastName}) LIKE ${pattern}`,
          ),
          sql`NOT EXISTS (
            SELECT 1 FROM ${userBlocks}
            WHERE (${userBlocks.blockerUserId} = ${params.viewerUserId} AND ${userBlocks.blockedUserId} = ${userProfiles.userId})
               OR (${userBlocks.blockerUserId} = ${userProfiles.userId} AND ${userBlocks.blockedUserId} = ${params.viewerUserId})
          )`,
        ),
      )
      .orderBy(userProfiles.normalizedUsername)
      .limit(params.limit);
    return rows as MentionCandidateRow[];
  }

  async searchEligibleBusinessTags(params: {
    provinceId: string;
    q: string;
    limit: number;
  }): Promise<Omit<BusinessTagRow, 'postId'>[]> {
    // Fold Turkish I variants consistently even on servers with a non-Turkish collation.
    const query = params.q.trim().replace(/^@/, '').normalize('NFC');
    const folded = sql`lower(translate(${query}::text,'İIıŞĞÜÖÇ','iiişğüöç'))`;
    const display = sql`lower(translate(${organizationProfiles.displayName},'İIıŞĞÜÖÇ','iiişğüöç'))`;
    const slug = sql`lower(${organizationProfiles.slug})`;
    const rows = await this.database.db
      .select({
        profileId: organizationProfiles.id,
        publicId: organizationProfiles.publicId,
        slug: organizationProfiles.slug,
        name: organizationProfiles.displayName,
        logoKey: organizationProfiles.logoKey,
        verified: organizationProfiles.verified,
      })
      .from(organizationProfiles)
      .innerJoin(organizations, eq(organizations.id, organizationProfiles.organizationId))
      .where(
        and(
          eq(organizationProfiles.provinceId, params.provinceId),
          eq(organizationProfiles.status, 'active'),
          eq(organizations.status, 'active'),
          eq(organizations.type, 'business'),
          or(sql`strpos(${display},${folded}) > 0`, sql`strpos(${slug},${folded}) > 0`),
        ),
      )
      .orderBy(
        sql`case when ${slug}=${folded} or ${display}=${folded} then 0
        when starts_with(${display},${folded}) or starts_with(${slug},${folded}) then 1 else 2 end`,
        organizationProfiles.displayName,
        organizationProfiles.id,
      )
      .limit(params.limit);
    return rows as Omit<BusinessTagRow, 'postId'>[];
  }

  async lockEventPostingQuota(
    tx: Tx,
    params: {
      userId: string;
      eventPublicId: string;
      now: Date;
    },
  ): Promise<{
    eventId: string;
    publicId: string;
    slug: string;
    title: string;
    endsAt: Date;
    attendanceEligible: boolean;
    consumedPosts: number;
    consumedFeedPosts: number;
  } | null> {
    const eventRows = await tx
      .select({
        id: events.id,
        publicId: events.publicId,
        slug: events.slug,
        title: events.title,
        endsAt: events.endsAt,
        status: events.status,
      })
      .from(events)
      .where(eq(events.publicId, params.eventPublicId))
      .limit(1);
    const event = eventRows[0];
    if (!event || (event.status !== 'published' && event.status !== 'completed')) {
      return null;
    }

    await tx
      .insert(eventPostQuotas)
      .values({
        userId: params.userId,
        eventId: event.id,
        consumedPostCount: 0,
        consumedFeedCount: 0,
        createdAt: params.now,
        updatedAt: params.now,
      })
      .onConflictDoNothing({ target: [eventPostQuotas.userId, eventPostQuotas.eventId] });

    const quotaRows = await tx
      .select({
        consumedPostCount: eventPostQuotas.consumedPostCount,
        consumedFeedCount: eventPostQuotas.consumedFeedCount,
      })
      .from(eventPostQuotas)
      .where(and(eq(eventPostQuotas.userId, params.userId), eq(eventPostQuotas.eventId, event.id)))
      .for('update');
    const quota = quotaRows[0];
    if (!quota) {
      throw new Error('Event post quota row missing after lock');
    }

    const attendance = await tx
      .select({ id: eventCheckIns.id })
      .from(eventCheckIns)
      .innerJoin(eventParticipations, eq(eventParticipations.id, eventCheckIns.participationId))
      .where(
        and(
          eq(eventParticipations.userId, params.userId),
          eq(eventCheckIns.eventId, event.id),
          eq(eventCheckIns.attendanceLevel, 'verified'),
        ),
      )
      .limit(1);

    return {
      eventId: event.id,
      publicId: event.publicId,
      slug: event.slug,
      title: event.title,
      endsAt: event.endsAt,
      attendanceEligible: attendance.length > 0,
      consumedPosts: quota.consumedPostCount,
      consumedFeedPosts: quota.consumedFeedCount,
    };
  }

  async consumeEventPostQuota(
    tx: Tx,
    params: {
      userId: string;
      eventId: string;
      showInFeed: boolean;
      now: Date;
    },
  ): Promise<void> {
    const updated = await tx
      .update(eventPostQuotas)
      .set({
        consumedPostCount: sql`${eventPostQuotas.consumedPostCount} + 1`,
        consumedFeedCount: params.showInFeed
          ? sql`${eventPostQuotas.consumedFeedCount} + 1`
          : eventPostQuotas.consumedFeedCount,
        updatedAt: params.now,
      })
      .where(
        and(
          eq(eventPostQuotas.userId, params.userId),
          eq(eventPostQuotas.eventId, params.eventId),
          lt(eventPostQuotas.consumedPostCount, EVENT_POST_QUOTA_LIMIT),
          params.showInFeed
            ? lt(eventPostQuotas.consumedFeedCount, EVENT_FEED_QUOTA_LIMIT)
            : sql`true`,
        ),
      )
      .returning({ userId: eventPostQuotas.userId });
    if (updated.length === 0) {
      throw new Error('Event post quota consume rejected');
    }
  }

  async lockInterestPostingQuota(
    tx: Tx,
    userId: string,
    interestPublicId: string,
    now: Date,
  ): Promise<{ interestId: string; eligible: boolean }> {
    // Serialize the daily check and insert for this member. Without this lock,
    // two simultaneous requests could both observe an unused allowance.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`${userId}:interest-post`}, 0))`,
    );
    const interestRows = await tx
      .select({ id: interests.id })
      .from(interests)
      .innerJoin(userInterests, eq(userInterests.interestId, interests.id))
      .where(
        and(
          eq(interests.publicId, interestPublicId),
          eq(userInterests.userId, userId),
          eq(interests.active, true),
        ),
      )
      .limit(1);
    const interest = interestRows[0];
    if (!interest) {
      return { interestId: '', eligible: false };
    }

    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const todayRows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
      .where(
        and(
          eq(posts.authorUserId, userId),
          isNotNull(posts.interestId),
          gte(posts.createdAt, dayStart),
          eq(posts.status, 'published'),
        ),
      );
    const count = Number(todayRows[0]?.count ?? 0);
    const dailyLimit = await this.interestPostingDailyLimit(userId, tx);
    return { interestId: interest.id, eligible: count < dailyLimit };
  }

  async interestPostingDailyLimit(
    userId: string,
    tx: Tx | DatabaseClient['db'] = this.database.db,
  ) {
    const rows = await tx.execute(sql`
      select case when exists (
        select 1 from user_premium_subscriptions ups
        where ups.user_id = ${userId}::uuid and ups.status = 'active'
          and ups.expires_at > now()
      ) then premium_interest_post_daily_limit else standard_interest_post_daily_limit end as daily_limit
      from premium_entitlement_settings where id = true
    `);
    if (!rows[0]) throw new Error('Interest posting settings unavailable');
    return Number(rows[0].daily_limit);
  }

  async listUserInterestOptions(
    userId: string,
  ): Promise<{ publicId: string; slug: string; name: string }[]> {
    const rows = await this.database.db
      .select({
        publicId: interests.publicId,
        slug: interests.slug,
        name: interests.name,
      })
      .from(userInterests)
      .innerJoin(interests, eq(interests.id, userInterests.interestId))
      .where(and(eq(userInterests.userId, userId), eq(interests.active, true)))
      .orderBy(interests.name);
    return rows;
  }

  async countInterestPostsToday(userId: string): Promise<number> {
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const rows = await this.database.db
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
      .where(
        and(
          eq(posts.authorUserId, userId),
          isNotNull(posts.interestId),
          gte(posts.createdAt, dayStart),
          eq(posts.status, 'published'),
        ),
      );
    return Number(rows[0]?.count ?? 0);
  }

  async listActiveBoostedPostIds(postIds: readonly string[]): Promise<Set<string>> {
    if (postIds.length === 0) return new Set();
    const rows = await this.database.db
      .select({ postId: boostedPosts.postId })
      .from(boostedPosts)
      .where(and(inArray(boostedPosts.postId, [...postIds]), eq(boostedPosts.active, true)));
    return new Set(rows.map((row) => row.postId));
  }

  async findEventIdBySlug(slug: string): Promise<string | null> {
    const rows = await this.database.db
      .select({ id: events.id })
      .from(events)
      .where(eq(events.slug, slug))
      .limit(1);
    return rows[0]?.id ?? null;
  }

  async findAuthorUserIdByUsername(username: string): Promise<string | null> {
    const rows = await this.database.db
      .select({ userId: userProfiles.userId })
      .from(userProfiles)
      .where(eq(userProfiles.username, username))
      .limit(1);
    return rows[0]?.userId ?? null;
  }

  async findVisiblePostByPublicId(scope: ViewerScope, publicId: string): Promise<PostRow | null> {
    const rows = await this.baseVisibleQuery(scope.userId)
      .where(and(eq(posts.publicId, publicId), this.visibleWhere(scope, 'direct')))
      .limit(1);
    return (rows[0] as PostRow | undefined) ?? null;
  }

  async updateOrganizationPost(params: {
    scope: ViewerScope;
    organizationId: string;
    publicId: string;
    body: string | null;
    now: Date;
  }): Promise<boolean> {
    const updated = await this.database.db
      .update(posts)
      .set({ body: params.body, editedAt: params.now, updatedAt: params.now })
      .where(
        and(
          eq(posts.publicId, params.publicId),
          this.managedOrganizationWhere(params.scope.userId, params.organizationId),
          or(
            sql`${params.body}::text IS NOT NULL`,
            sql`EXISTS (SELECT 1 FROM ${postMedia} WHERE ${postMedia.postId} = ${posts.id})`,
          ),
        ),
      )
      .returning({ id: posts.id });
    return updated.length > 0;
  }

  async findManagedOrganizationPostByPublicId(
    userId: string,
    organizationId: string,
    publicId: string,
  ): Promise<PostRow | null> {
    const rows = await this.baseVisibleQuery(userId)
      .where(
        and(eq(posts.publicId, publicId), this.managedOrganizationWhere(userId, organizationId)),
      )
      .limit(1);
    return (rows[0] as PostRow | undefined) ?? null;
  }

  async listManagedOrganizationFeed(params: {
    userId: string;
    organizationId: string;
    limit: number;
    cursor?: { publishedAt: Date; publicId: string };
  }): Promise<PostRow[]> {
    const cursorWhere = params.cursor
      ? or(
          lt(posts.publishedAt, params.cursor.publishedAt),
          and(
            eq(posts.publishedAt, params.cursor.publishedAt),
            lt(posts.publicId, params.cursor.publicId),
          ),
        )
      : undefined;
    const rows = await this.baseVisibleQuery(params.userId)
      .where(and(this.managedOrganizationWhere(params.userId, params.organizationId), cursorWhere))
      .orderBy(desc(posts.publishedAt), desc(posts.publicId))
      .limit(params.limit);
    return rows as PostRow[];
  }

  async findPostByPublicIdForModeration(
    scope: ViewerScope,
    publicId: string,
  ): Promise<PostRow | null> {
    const rows = await this.baseVisibleQuery(scope.userId)
      .where(and(eq(posts.publicId, publicId), eq(posts.status, 'published')))
      .limit(1);
    const post = (rows[0] as PostRow | undefined) ?? null;
    return post && canAdminModeratePost(scope, post) ? post : null;
  }

  async findVisiblePostsByPublicIds(
    scope: ViewerScope,
    publicIds: readonly string[],
  ): Promise<PostRow[]> {
    if (publicIds.length === 0) {
      return [];
    }
    const rows = await this.baseVisibleQuery(scope.userId).where(
      and(inArray(posts.publicId, [...publicIds]), this.visibleWhere(scope, 'read')),
    );
    return rows as PostRow[];
  }

  async findVisiblePostById(scope: ViewerScope, postId: string): Promise<PostRow | null> {
    const rows = await this.baseVisibleQuery(scope.userId)
      .where(and(eq(posts.id, postId), this.visibleWhere(scope, 'read')))
      .limit(1);
    return (rows[0] as PostRow | undefined) ?? null;
  }

  async findVisiblePostsByIds(scope: ViewerScope, postIds: readonly string[]): Promise<PostRow[]> {
    if (postIds.length === 0) return [];
    const rows = await this.baseVisibleQuery(scope.userId).where(
      and(inArray(posts.id, [...postIds]), this.visibleWhere(scope, 'read')),
    );
    return rows as PostRow[];
  }

  async listVisibleFeed(params: {
    scope: ViewerScope;
    limit: number;
    cursor?: { publishedAt: Date; publicId: string };
  }): Promise<PostRow[]> {
    const cursorWhere = params.cursor
      ? or(
          lt(posts.publishedAt, params.cursor.publishedAt),
          and(
            eq(posts.publishedAt, params.cursor.publishedAt),
            lt(posts.publicId, params.cursor.publicId),
          ),
        )
      : undefined;
    const where = cursorWhere
      ? and(this.visibleWhere(params.scope, 'feed'), cursorWhere)
      : this.visibleWhere(params.scope, 'feed');
    const rows = await this.baseVisibleQuery(params.scope.userId)
      .where(where)
      .orderBy(desc(posts.publishedAt), desc(posts.publicId))
      .limit(params.limit);
    return rows as PostRow[];
  }

  async listVisibleAuthorPosts(params: {
    scope: ViewerScope;
    authorUserId: string;
    limit: number;
    cursor?: { publishedAt: Date; publicId: string };
  }): Promise<PostRow[]> {
    const cursorWhere = params.cursor
      ? or(
          lt(posts.publishedAt, params.cursor.publishedAt),
          and(
            eq(posts.publishedAt, params.cursor.publishedAt),
            lt(posts.publicId, params.cursor.publicId),
          ),
        )
      : undefined;
    const filters = [
      eq(posts.authorUserId, params.authorUserId),
      sql`${posts.organizationId} IS NULL`,
      // Group content on a person's profile requires active membership of the
      // viewer, an active group and its regional scope. No author/admin bypass.
      // Existing audience, interest and block checks remain mandatory below.
      or(
        isNull(posts.groupId),
        sql`EXISTS (
          SELECT 1 FROM ${groups}
          INNER JOIN ${groupMemberships}
            ON ${groupMemberships.groupId} = ${groups.id}
          WHERE ${groups.id} = ${posts.groupId}
            AND ${groups.status} = 'active'
            AND ${groupMemberships.userId} = ${params.scope.userId}
            AND ${groupMemberships.status} = 'active'
            AND ${groups.provinceId} = ${params.scope.provinceId}
            AND (
              ${groups.scope} = 'province'
              OR (${groups.scope} = 'district' AND ${groups.districtId} = ${params.scope.districtId})
            )
        )`,
      ),
      this.visibleWhere(params.scope, 'read'),
    ];
    const where = cursorWhere ? and(...filters, cursorWhere) : and(...filters);
    const rows = await this.baseVisibleQuery(params.scope.userId)
      .where(where)
      .orderBy(desc(posts.publishedAt), desc(posts.publicId))
      .limit(params.limit);
    return rows as PostRow[];
  }

  async listVisibleEventPosts(params: {
    scope: ViewerScope;
    eventId: string;
    limit: number;
    cursor?: { publishedAt: Date; publicId: string };
  }): Promise<PostRow[]> {
    const cursorWhere = params.cursor
      ? or(
          lt(posts.publishedAt, params.cursor.publishedAt),
          and(
            eq(posts.publishedAt, params.cursor.publishedAt),
            lt(posts.publicId, params.cursor.publicId),
          ),
        )
      : undefined;
    const filters = [eq(posts.eventId, params.eventId), this.visibleWhere(params.scope, 'read')];
    const where = cursorWhere ? and(...filters, cursorWhere) : and(...filters);
    const rows = await this.baseVisibleQuery(params.scope.userId)
      .where(where)
      .orderBy(desc(posts.publishedAt), desc(posts.publicId))
      .limit(params.limit);
    return rows as PostRow[];
  }

  async listPostLikes(scope: ViewerScope, publicId: string, limit: number, cursor?: string) {
    return this.database.db
      .select({
        userId: users.id,
        username: userProfiles.username,
        cursor: userProfiles.normalizedUsername,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
      })
      .from(postLikes)
      .innerJoin(posts, eq(posts.id, postLikes.postId))
      .innerJoin(users, eq(users.id, postLikes.userId))
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(
        and(
          eq(posts.publicId, publicId),
          this.visibleWhere(scope, 'direct'),
          eq(users.status, 'active'),
          cursor ? gt(userProfiles.normalizedUsername, cursor) : undefined,
          sql`NOT EXISTS (SELECT 1 FROM ${userBlocks}
          WHERE (${userBlocks.blockerUserId} = ${scope.userId} AND ${userBlocks.blockedUserId} = ${users.id})
             OR (${userBlocks.blockerUserId} = ${users.id} AND ${userBlocks.blockedUserId} = ${scope.userId}))`,
        ),
      )
      .orderBy(asc(userProfiles.normalizedUsername))
      .limit(limit);
  }

  async likeVisiblePost(scope: ViewerScope, publicId: string, now: Date): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      const post = await this.findInteractablePostByPublicIdInTx(tx, scope, publicId);
      if (!post) {
        return false;
      }
      const inserted = await tx
        .insert(postLikes)
        .values({ postId: post.id, userId: scope.userId, createdAt: now })
        .onConflictDoNothing()
        .returning({ id: postLikes.id });
      if (inserted.length > 0) {
        await tx
          .update(posts)
          .set({
            likeCount: sql`${posts.likeCount} + 1`,
            updatedAt: now,
          })
          .where(eq(posts.id, post.id));
      }
      return true;
    });
  }

  async unlikeVisiblePost(scope: ViewerScope, publicId: string, now: Date): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      const post = await this.findInteractablePostByPublicIdInTx(tx, scope, publicId);
      if (!post) {
        return false;
      }
      const deleted = await tx
        .delete(postLikes)
        .where(and(eq(postLikes.postId, post.id), eq(postLikes.userId, scope.userId)))
        .returning({ id: postLikes.id });
      if (deleted.length > 0) {
        await tx
          .update(posts)
          .set({
            likeCount: sql`GREATEST(${posts.likeCount} - 1, 0)`,
            updatedAt: now,
          })
          .where(eq(posts.id, post.id));
      }
      return true;
    });
  }

  async createComment(params: {
    scope: ViewerScope;
    publicId: string;
    body: string;
    clientMutationId?: string;
    now: Date;
  }): Promise<PostCommentRow | null> {
    let commentPublicId: string | null = null;
    await this.database.db.transaction(async (tx) => {
      const post = await this.findInteractablePostByPublicIdInTx(tx, params.scope, params.publicId);
      if (!post) {
        return;
      }
      const inserted = await tx
        .insert(postComments)
        .values({
          postId: post.id,
          authorUserId: params.scope.userId,
          clientMutationId: params.clientMutationId,
          body: params.body,
          status: 'published',
          createdAt: params.now,
          updatedAt: params.now,
        })
        .onConflictDoNothing()
        .returning({ publicId: postComments.publicId });
      if (inserted[0]) {
        commentPublicId = inserted[0].publicId;
        await tx
          .update(posts)
          .set({
            commentCount: sql`${posts.commentCount} + 1`,
            updatedAt: params.now,
          })
          .where(eq(posts.id, post.id));
        return;
      }
      if (params.clientMutationId) {
        const existing = await tx
          .select({ publicId: postComments.publicId })
          .from(postComments)
          .where(
            and(
              eq(postComments.postId, post.id),
              eq(postComments.authorUserId, params.scope.userId),
              eq(postComments.clientMutationId, params.clientMutationId),
            ),
          )
          .limit(1);
        commentPublicId = existing[0]?.publicId ?? null;
      }
    });
    return commentPublicId
      ? this.findVisibleCommentByPublicId(params.scope, params.publicId, commentPublicId)
      : null;
  }

  async updateOwnComment(params: {
    scope: ViewerScope;
    publicId: string;
    commentPublicId: string;
    body: string;
    now: Date;
  }): Promise<PostCommentRow | null> {
    const post = await this.findVisiblePostByPublicId(params.scope, params.publicId);
    if (!post) {
      return null;
    }
    const updated = await this.database.db
      .update(postComments)
      .set({ body: params.body, editedAt: params.now, updatedAt: params.now })
      .where(
        and(
          eq(postComments.postId, post.id),
          eq(postComments.publicId, params.commentPublicId),
          eq(postComments.authorUserId, params.scope.userId),
          eq(postComments.status, 'published'),
        ),
      )
      .returning({ publicId: postComments.publicId });
    if (updated.length === 0) {
      return null;
    }
    return this.findVisibleCommentByPublicId(params.scope, params.publicId, params.commentPublicId);
  }

  async deleteComment(params: {
    scope: ViewerScope;
    publicId: string;
    commentPublicId: string;
    now: Date;
  }): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      const [post] = await this.baseVisibleQuery(params.scope.userId, tx)
        .where(and(eq(posts.publicId, params.publicId), eq(posts.status, 'published')))
        .limit(1);
      if (!post) {
        return false;
      }
      const canModerate = canAdminModeratePost(params.scope, post);
      const [comment] = await tx
        .select({ authorUserId: postComments.authorUserId })
        .from(postComments)
        .where(
          and(
            eq(postComments.postId, post.id),
            eq(postComments.publicId, params.commentPublicId),
            eq(postComments.status, 'published'),
          ),
        )
        .limit(1);
      if (!comment || (comment.authorUserId !== params.scope.userId && !canModerate)) {
        return false;
      }
      const updated = await tx
        .update(postComments)
        .set({ status: 'deleted', deletedAt: params.now, updatedAt: params.now })
        .where(
          and(
            eq(postComments.postId, post.id),
            eq(postComments.publicId, params.commentPublicId),
            eq(postComments.status, 'published'),
          ),
        )
        .returning({ id: postComments.id });
      if (updated.length > 0) {
        await tx
          .update(posts)
          .set({
            commentCount: sql`GREATEST(${posts.commentCount} - 1, 0)`,
            updatedAt: params.now,
          })
          .where(eq(posts.id, post.id));
        if (comment.authorUserId !== params.scope.userId) {
          await tx.execute(sql`
            insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
            values (${params.scope.userId}, 'comment.remove', 'comment', ${params.commentPublicId}, ${JSON.stringify({ postPublicId: params.publicId, targetUserId: comment.authorUserId })}::jsonb, ${auditScopeColumns(sql, params.scope.userId)})
          `);
        }
        return true;
      }
      return false;
    });
  }

  async listVisibleComments(params: {
    scope: ViewerScope;
    publicId: string;
    limit: number;
    cursor?: { createdAt: Date; publicId: string };
  }): Promise<PostCommentRow[]> {
    const post = await this.findVisiblePostByPublicId(params.scope, params.publicId);
    if (!post) {
      return [];
    }
    const cursorWhere = params.cursor
      ? or(
          lt(postComments.createdAt, params.cursor.createdAt),
          and(
            eq(postComments.createdAt, params.cursor.createdAt),
            lt(postComments.publicId, params.cursor.publicId),
          ),
        )
      : undefined;
    const where = cursorWhere
      ? and(eq(postComments.postId, post.id), eq(postComments.status, 'published'), cursorWhere)
      : and(eq(postComments.postId, post.id), eq(postComments.status, 'published'));
    const rows = await this.commentBaseQuery()
      .where(where)
      .orderBy(desc(postComments.createdAt), desc(postComments.publicId))
      .limit(params.limit);
    return rows as PostCommentRow[];
  }

  async listVisibleGroupFeed(params: {
    scope: ViewerScope;
    groupId: string;
    limit: number;
    cursor?: { publishedAt: Date; publicId: string };
  }): Promise<PostRow[]> {
    const cursorWhere = params.cursor
      ? or(
          lt(posts.publishedAt, params.cursor.publishedAt),
          and(
            eq(posts.publishedAt, params.cursor.publishedAt),
            lt(posts.publicId, params.cursor.publicId),
          ),
        )
      : undefined;
    const where = cursorWhere
      ? and(
          eq(posts.groupId, params.groupId),
          this.visibleWhere(params.scope, 'group_read'),
          cursorWhere,
        )
      : and(eq(posts.groupId, params.groupId), this.visibleWhere(params.scope, 'group_read'));
    const rows = await this.baseVisibleQuery(params.scope.userId)
      .where(where)
      .orderBy(desc(posts.publishedAt), desc(posts.publicId))
      .limit(params.limit);
    return rows as PostRow[];
  }

  async listVisibleOrganizationFeed(params: {
    scope: ViewerScope;
    organizationId: string;
    limit: number;
    cursor?: { publishedAt: Date; publicId: string };
  }): Promise<PostRow[]> {
    const cursorWhere = params.cursor
      ? or(
          lt(posts.publishedAt, params.cursor.publishedAt),
          and(
            eq(posts.publishedAt, params.cursor.publishedAt),
            lt(posts.publicId, params.cursor.publicId),
          ),
        )
      : undefined;
    const where = cursorWhere
      ? and(
          eq(posts.organizationId, params.organizationId),
          this.visibleWhere(params.scope, 'read'),
          cursorWhere,
        )
      : and(
          eq(posts.organizationId, params.organizationId),
          this.visibleWhere(params.scope, 'read'),
        );
    const rows = await this.baseVisibleQuery(params.scope.userId)
      .where(where)
      .orderBy(desc(posts.publishedAt), desc(posts.publicId))
      .limit(params.limit);
    return rows as PostRow[];
  }

  async hideGroupPost(params: { groupId: string; publicId: string; now: Date }): Promise<boolean> {
    const updated = await this.database.db
      .update(posts)
      .set({ status: 'hidden', updatedAt: params.now })
      .where(
        and(
          eq(posts.groupId, params.groupId),
          eq(posts.publicId, params.publicId),
          eq(posts.status, 'published'),
        ),
      )
      .returning({ id: posts.id });
    return updated.length > 0;
  }

  async listMediaForPosts(postIds: readonly string[]): Promise<PostMediaRow[]> {
    if (postIds.length === 0) {
      return [];
    }
    const rows = await this.database.db
      .select()
      .from(postMedia)
      .where(inArray(postMedia.postId, [...postIds]))
      .orderBy(postMedia.position);
    return rows as PostMediaRow[];
  }

  async createPollForPost(params: {
    tx: Tx;
    postId: string;
    question: string | null;
    options: readonly string[];
    closesAt: Date | null;
    now: Date;
  }): Promise<void> {
    const inserted = await params.tx
      .insert(postPolls)
      .values({
        postId: params.postId,
        question: params.question,
        closesAt: params.closesAt,
        createdAt: params.now,
      })
      .returning({ id: postPolls.id });
    const poll = inserted[0];
    if (!poll) throw new Error('Poll insert failed');
    await params.tx.insert(postPollOptions).values(
      params.options.map((body, position) => ({
        pollId: poll.id,
        body,
        position,
        createdAt: params.now,
      })),
    );
  }

  async listPollsForPosts(postIds: readonly string[], viewerUserId: string): Promise<PollRow[]> {
    if (postIds.length === 0) return [];
    const rows = await this.database.db
      .select({
        postId: postPolls.postId,
        publicId: postPolls.publicId,
        question: postPolls.question,
        closesAt: postPolls.closesAt,
        optionPublicId: postPollOptions.publicId,
        optionBody: postPollOptions.body,
        optionPosition: postPollOptions.position,
        optionVoteCount: postPollOptions.voteCount,
        votedByViewer: sql<boolean>`EXISTS (
          SELECT 1 FROM ${postPollVotes}
          WHERE ${postPollVotes.pollId} = ${postPolls.id}
            AND ${postPollVotes.optionId} = ${postPollOptions.id}
            AND ${postPollVotes.userId} = ${viewerUserId}
        )`,
        viewerOptionPublicId: sql<string | null>`(
          SELECT ppo.public_id FROM ${postPollVotes} ppv
          JOIN ${postPollOptions} ppo ON ppo.id = ppv.option_id
          WHERE ppv.poll_id = ${postPolls.id} AND ppv.user_id = ${viewerUserId}
          LIMIT 1
        )`,
      })
      .from(postPolls)
      .innerJoin(postPollOptions, eq(postPollOptions.pollId, postPolls.id))
      .where(inArray(postPolls.postId, [...postIds]))
      .orderBy(postPollOptions.position);
    return rows as PollRow[];
  }

  async votePoll(params: {
    scope: ViewerScope;
    postPublicId: string;
    optionPublicId: string;
    now: Date;
  }): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      const post = await this.findInteractablePostByPublicIdInTx(
        tx,
        params.scope,
        params.postPublicId,
      );
      if (!post) return false;
      const options = await tx
        .select({
          pollId: postPolls.id,
          closesAt: postPolls.closesAt,
          optionId: postPollOptions.id,
        })
        .from(postPolls)
        .innerJoin(postPollOptions, eq(postPollOptions.pollId, postPolls.id))
        .where(
          and(eq(postPolls.postId, post.id), eq(postPollOptions.publicId, params.optionPublicId)),
        )
        .limit(1);
      const option = options[0];
      if (!option) return false;
      if (option.closesAt && option.closesAt <= params.now) return false;
      const existing = await tx
        .select({ id: postPollVotes.id, optionId: postPollVotes.optionId })
        .from(postPollVotes)
        .where(
          and(
            eq(postPollVotes.pollId, option.pollId),
            eq(postPollVotes.userId, params.scope.userId),
          ),
        )
        .limit(1);
      const previous = existing[0];
      if (!previous) {
        await tx.insert(postPollVotes).values({
          pollId: option.pollId,
          optionId: option.optionId,
          userId: params.scope.userId,
          createdAt: params.now,
          updatedAt: params.now,
        });
        await tx
          .update(postPollOptions)
          .set({ voteCount: sql`${postPollOptions.voteCount} + 1` })
          .where(eq(postPollOptions.id, option.optionId));
        return true;
      }
      if (previous.optionId === option.optionId) return true;
      await tx
        .update(postPollVotes)
        .set({ optionId: option.optionId, updatedAt: params.now })
        .where(eq(postPollVotes.id, previous.id));
      await tx
        .update(postPollOptions)
        .set({ voteCount: sql`GREATEST(${postPollOptions.voteCount} - 1, 0)` })
        .where(eq(postPollOptions.id, previous.optionId));
      await tx
        .update(postPollOptions)
        .set({ voteCount: sql`${postPollOptions.voteCount} + 1` })
        .where(eq(postPollOptions.id, option.optionId));
      return true;
    });
  }

  async replaceMentions(params: {
    tx: Tx;
    entityType: 'post' | 'comment';
    entityId: string;
    createdByUserId: string;
    mentionedUserIds: readonly string[];
    now: Date;
  }): Promise<void> {
    await params.tx
      .delete(contentMentions)
      .where(
        and(
          eq(contentMentions.entityType, params.entityType),
          eq(contentMentions.entityId, params.entityId),
        ),
      );
    const unique = [...new Set(params.mentionedUserIds)].filter(
      (userId) => userId !== params.createdByUserId,
    );
    if (unique.length === 0) return;
    await params.tx
      .insert(contentMentions)
      .values(
        unique.map((mentionedUserId) => ({
          entityType: params.entityType,
          entityId: params.entityId,
          mentionedUserId,
          createdByUserId: params.createdByUserId,
          createdAt: params.now,
        })),
      )
      .onConflictDoNothing();
  }

  async resolveMentionedUsers(
    viewerUserId: string,
    usernames: readonly string[],
  ): Promise<MentionCandidateRow[]> {
    const normalized = [...new Set(usernames.map((username) => username.toLocaleLowerCase('tr')))];
    if (normalized.length === 0) return [];
    const rows = await this.database.db
      .select({
        userId: userProfiles.userId,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
      })
      .from(userProfiles)
      .where(
        and(
          inArray(userProfiles.normalizedUsername, normalized),
          sql`NOT EXISTS (
            SELECT 1 FROM ${userBlocks}
            WHERE (${userBlocks.blockerUserId} = ${viewerUserId} AND ${userBlocks.blockedUserId} = ${userProfiles.userId})
               OR (${userBlocks.blockerUserId} = ${userProfiles.userId} AND ${userBlocks.blockedUserId} = ${viewerUserId})
          )`,
        ),
      );
    return rows as MentionCandidateRow[];
  }

  async searchMentionCandidates(params: {
    viewerUserId: string;
    q: string;
    limit: number;
  }): Promise<MentionCandidateRow[]> {
    const q = `${params.q.toLocaleLowerCase('tr')}%`;
    const rows = await this.database.db
      .select({
        userId: userProfiles.userId,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
      })
      .from(userProfiles)
      .where(
        and(
          sql`${userProfiles.normalizedUsername} LIKE ${q}`,
          sql`${userProfiles.userId} <> ${params.viewerUserId}`,
          sql`NOT EXISTS (
            SELECT 1 FROM ${userBlocks}
            WHERE (${userBlocks.blockerUserId} = ${params.viewerUserId} AND ${userBlocks.blockedUserId} = ${userProfiles.userId})
               OR (${userBlocks.blockerUserId} = ${userProfiles.userId} AND ${userBlocks.blockedUserId} = ${params.viewerUserId})
          )`,
        ),
      )
      .orderBy(userProfiles.normalizedUsername)
      .limit(params.limit);
    return rows as MentionCandidateRow[];
  }

  async listMentions(
    entityType: 'post' | 'comment',
    entityIds: readonly string[],
  ): Promise<MentionRow[]> {
    if (entityIds.length === 0) return [];
    const rows = await this.database.db
      .select({
        entityId: contentMentions.entityId,
        userId: userProfiles.userId,
        username: userProfiles.username,
      })
      .from(contentMentions)
      .innerJoin(userProfiles, eq(userProfiles.userId, contentMentions.mentionedUserId))
      .where(
        and(
          eq(contentMentions.entityType, entityType),
          inArray(contentMentions.entityId, [...entityIds]),
        ),
      );
    return rows as MentionRow[];
  }

  async listFriendTags(postIds: readonly string[]): Promise<FriendTagRow[]> {
    if (postIds.length === 0) return [];
    const rows = await this.database.db
      .select({
        postId: postFriendTags.postId,
        userId: userProfiles.userId,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
      })
      .from(postFriendTags)
      .innerJoin(userProfiles, eq(userProfiles.userId, postFriendTags.taggedUserId))
      .where(inArray(postFriendTags.postId, [...postIds]))
      .orderBy(userProfiles.firstName, userProfiles.username);
    return rows as FriendTagRow[];
  }

  async listBusinessTags(postIds: readonly string[]): Promise<BusinessTagRow[]> {
    if (postIds.length === 0) return [];
    const rows = await this.database.db
      .select({
        postId: postBusinessTags.postId,
        profileId: organizationProfiles.id,
        publicId: organizationProfiles.publicId,
        slug: organizationProfiles.slug,
        name: organizationProfiles.displayName,
        logoKey: organizationProfiles.logoKey,
        verified: organizationProfiles.verified,
      })
      .from(postBusinessTags)
      .innerJoin(
        organizationProfiles,
        eq(organizationProfiles.id, postBusinessTags.organizationProfileId),
      )
      .where(inArray(postBusinessTags.postId, [...postIds]))
      .orderBy(organizationProfiles.displayName);
    return rows as BusinessTagRow[];
  }

  async softDeleteAccessiblePost(scope: ViewerScope, publicId: string, now: Date): Promise<void> {
    const [news] = await this.database.sql`select 1 from posts p where p.public_id = ${publicId}
      and (exists (select 1 from local_news where post_id = p.id)
        or exists (select 1 from editorial_news where post_id = p.id))`;
    if (news)
      throw new HttpException(
        {
          code: 'NEWS_REASON_REQUIRED',
          message: 'Use news management to remove a news post with a reason.',
        },
        409,
      );
    await this.database.db.transaction(async (tx) => {
      const [post] = await tx
        .select({
          authorUserId: posts.authorUserId,
          provinceId: posts.provinceId,
          districtId: posts.districtId,
          scope: posts.scope,
        })
        .from(posts)
        .where(and(eq(posts.publicId, publicId), ne(posts.status, 'deleted')))
        .limit(1);
      if (!post || (post.authorUserId !== scope.userId && !canAdminModeratePost(scope, post))) {
        return;
      }
      const removed = await this.softDeletePost(tx, post.authorUserId, publicId, now);
      if (removed && post.authorUserId !== scope.userId) {
        await tx.execute(sql`
          insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (${scope.userId}, 'post.remove', 'post', ${publicId}, ${JSON.stringify({ targetUserId: post.authorUserId })}::jsonb, ${auditScopeColumns(sql, scope.userId)})
        `);
      }
    });
  }

  async softDeletePost(
    tx: Tx | DatabaseClient['db'],
    userId: string,
    publicId: string,
    now: Date,
  ): Promise<boolean> {
    const removed = await tx
      .update(posts)
      .set({ status: 'deleted', deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(posts.publicId, publicId),
          eq(posts.authorUserId, userId),
          ne(posts.status, 'deleted'),
        ),
      )
      .returning({ id: posts.id });
    return removed.length > 0;
  }

  async abandonPendingUploads(uploadIds: readonly string[], now: Date): Promise<void> {
    if (uploadIds.length === 0) {
      return;
    }
    await this.database.db
      .update(postMediaUploads)
      .set({ status: 'abandoned', attachedAt: now })
      .where(
        and(eq(postMediaUploads.status, 'pending'), inArray(postMediaUploads.id, [...uploadIds])),
      );
  }

  private async findInteractablePostByPublicIdInTx(
    tx: Tx,
    scope: ViewerScope,
    publicId: string,
  ): Promise<PostRow | null> {
    const rows = await this.baseVisibleQuery(scope.userId, tx)
      .where(and(eq(posts.publicId, publicId), this.visibleWhere(scope, 'interact')))
      .limit(1);
    const post = (rows[0] as PostRow | undefined) ?? null;
    if (!post?.groupId) {
      return post;
    }
    const membership = await tx
      .select({ id: groupMemberships.id })
      .from(groupMemberships)
      .innerJoin(groups, eq(groups.id, groupMemberships.groupId))
      .where(
        and(
          eq(groupMemberships.groupId, post.groupId),
          eq(groupMemberships.userId, scope.userId),
          eq(groupMemberships.status, 'active'),
          eq(groups.status, 'active'),
        ),
      )
      .limit(1);
    return membership.length > 0 ? post : null;
  }

  private async findVisibleCommentByPublicId(
    scope: ViewerScope,
    publicId: string,
    commentPublicId: string,
  ): Promise<PostCommentRow | null> {
    const post = await this.findVisiblePostByPublicId(scope, publicId);
    if (!post) {
      return null;
    }
    const rows = await this.commentBaseQuery()
      .where(
        and(
          eq(postComments.postId, post.id),
          eq(postComments.publicId, commentPublicId),
          eq(postComments.status, 'published'),
        ),
      )
      .limit(1);
    return (rows[0] as PostCommentRow | undefined) ?? null;
  }

  private baseVisibleQuery(viewerUserId: string, tx: Tx | DatabaseClient['db'] = this.database.db) {
    return tx
      .select({
        id: posts.id,
        publicId: posts.publicId,
        authorUserId: posts.authorUserId,
        groupId: posts.groupId,
        organizationId: posts.organizationId,
        organizationPublicId: organizationProfiles.publicId,
        organizationSlug: organizationProfiles.slug,
        organizationName: organizationProfiles.displayName,
        organizationLogoKey: organizationProfiles.logoKey,
        organizationVerified: organizationProfiles.verified,
        eventId: posts.eventId,
        eventPublicId: events.publicId,
        eventSlug: events.slug,
        eventTitle: events.title,
        interestPublicId: interests.publicId,
        interestSlug: interests.slug,
        interestName: interests.name,
        showInFeed: posts.showInFeed,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
        provinceId: posts.provinceId,
        districtId: posts.districtId,
        provinceSlug: provinces.slug,
        districtSlug: districts.slug,
        scope: posts.scope,
        visibility: posts.visibility,
        kind: posts.kind,
        originalPostId: posts.originalPostId,
        status: posts.status,
        body: posts.body,
        publishedAt: posts.publishedAt,
        editedAt: posts.editedAt,
        likeCount: posts.likeCount,
        commentCount: posts.commentCount,
        likedByViewer: sql<boolean>`EXISTS (
          SELECT 1 FROM ${postLikes}
          WHERE ${postLikes.postId} = ${posts.id}
            AND ${postLikes.userId} = ${viewerUserId}
        )`,
      })
      .from(posts)
      .innerJoin(userProfiles, eq(userProfiles.userId, posts.authorUserId))
      .innerJoin(provinces, eq(provinces.id, posts.provinceId))
      .leftJoin(districts, eq(districts.id, posts.districtId))
      .leftJoin(events, eq(events.id, posts.eventId))
      .leftJoin(interests, eq(interests.id, posts.interestId))
      .leftJoin(
        organizationProfiles,
        eq(organizationProfiles.organizationId, posts.organizationId),
      );
  }

  private commentBaseQuery() {
    return this.database.db
      .select({
        id: postComments.id,
        publicId: postComments.publicId,
        postId: postComments.postId,
        authorUserId: postComments.authorUserId,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        avatarKey: userProfiles.avatarKey,
        body: postComments.body,
        status: postComments.status,
        editedAt: postComments.editedAt,
        createdAt: postComments.createdAt,
        updatedAt: postComments.updatedAt,
      })
      .from(postComments)
      .innerJoin(userProfiles, eq(userProfiles.userId, postComments.authorUserId));
  }

  private managedOrganizationWhere(userId: string, organizationId: string) {
    return and(
      eq(posts.organizationId, organizationId),
      eq(posts.status, 'published'),
      sql`EXISTS (
        SELECT 1 FROM organization_memberships om
        WHERE om.organization_id = ${posts.organizationId}
          AND om.user_id = ${userId}::uuid
          AND om.status = 'active'
          AND om.role IN ('owner', 'admin')
      )`,
    );
  }

  async eligiblePostRecipients(
    scope: ViewerScope,
    visibility: 'same_city' | 'friends',
    ids: readonly string[],
  ) {
    if (!ids.length) return new Set<string>();
    const rows = await this.database.sql<{ user_id: string }[]>`
      select l.user_id from user_locations l join users u on u.id=l.user_id and u.status='active'
      where l.is_active and l.user_id=any(${ids}::uuid[])
      and ((${visibility}::text='same_city' and l.province_id=${scope.provinceId})
        or exists(select 1 from friendships f where f.user_low_id=least(l.user_id,${scope.userId}::uuid)
          and f.user_high_id=greatest(l.user_id,${scope.userId}::uuid)))`;
    return new Set(rows.map((row) => row.user_id));
  }

  async openToMembers(scope: ViewerScope, publicId: string): Promise<boolean> {
    const changed = await this.database.db
      .update(posts)
      .set({ visibility: 'members', updatedAt: new Date() })
      .where(
        and(
          eq(posts.publicId, publicId),
          eq(posts.authorUserId, scope.userId),
          eq(posts.visibility, 'friends'),
          eq(posts.status, 'published'),
          lte(posts.publishedAt, new Date()),
          isNull(posts.groupId),
          isNull(posts.organizationId),
        ),
      )
      .returning({ id: posts.id });
    return changed.length === 1;
  }

  private visibleWhere(
    scope: ViewerScope,
    mode: 'feed' | 'read' | 'group_read' | 'interact' | 'direct',
  ) {
    const interestAudience = or(
      eq(posts.visibility, 'members'),
      isNull(posts.interestId),
      eq(posts.authorUserId, scope.userId),
      sql`EXISTS (
        SELECT 1 FROM ${userInterests}
        INNER JOIN ${interests} ON ${interests.id} = ${userInterests.interestId}
        WHERE ${userInterests.userId} = ${scope.userId}::uuid
          AND ${userInterests.interestId} = ${posts.interestId}
          AND ${interests.active} = true
      )`,
    );
    const notBlocked = sql`NOT EXISTS (
      SELECT 1 FROM user_blocks ub
      WHERE (ub.blocker_user_id = ${scope.userId}::uuid AND ub.blocked_user_id = posts.author_user_id)
         OR (ub.blocker_user_id = posts.author_user_id AND ub.blocked_user_id = ${scope.userId}::uuid)
    )`;

    const friend = sql`EXISTS (
      SELECT 1 FROM ${friendships}
      WHERE ${friendships.userLowId} = least(${scope.userId}::uuid, ${posts.authorUserId})
        AND ${friendships.userHighId} = greatest(${scope.userId}::uuid, ${posts.authorUserId})
    )`;
    // Only the original author's explicit post tags count, never comment mentions,
    // notification metadata, or an identifier supplied by a client.
    const explicitTag = or(
      sql`EXISTS (SELECT 1 FROM ${contentMentions}
          WHERE ${contentMentions.entityType}='post' AND ${contentMentions.entityId}=${posts.id}
            AND ${contentMentions.createdByUserId}=${posts.authorUserId}
            AND ${contentMentions.mentionedUserId}=${scope.userId}::uuid)`,
      sql`EXISTS (SELECT 1 FROM ${postFriendTags}
          WHERE ${postFriendTags.postId}=${posts.id} AND ${postFriendTags.taggedUserId}=${scope.userId}::uuid)`,
    );
    const personal = and(
      isNull(posts.groupId),
      isNull(posts.organizationId),
      lte(posts.publishedAt, new Date()),
    );
    const sameCity = eq(posts.provinceId, scope.provinceId);
    const friendAudience = and(
      personal,
      friend,
      or(
        inArray(posts.visibility, ['friends', 'members']),
        and(eq(posts.visibility, 'same_city'), or(sameCity, explicitTag)),
      ),
    );
    const tagged =
      mode === 'direct' || mode === 'interact'
        ? and(personal, eq(posts.visibility, 'same_city'), sameCity, explicitTag)
        : undefined;

    if (mode === 'feed') {
      return and(
        eq(posts.status, 'published'),
        lte(posts.publishedAt, new Date()),
        notBlocked,
        or(
          and(eq(posts.showInFeed, true), friendAudience),
          and(
            interestAudience,
            or(
              // 1. Eligible Member posts in the viewer's province (all districts)
              and(
                isNull(posts.groupId),
                isNull(posts.organizationId),
                eq(posts.showInFeed, true),
                eq(posts.provinceId, scope.provinceId),
                or(
                  inArray(posts.visibility, ['public', 'same_city', 'members']),
                  eq(posts.authorUserId, scope.userId),
                ),
              ),
              // 2. Eligible posts from followed active businesses
              and(
                isNull(posts.groupId),
                sql`${posts.organizationId} IS NOT NULL`,
                inArray(posts.visibility, ['public', 'same_city']),
                sql`EXISTS (
              SELECT 1 FROM organization_follows ofl
              INNER JOIN organization_profiles op ON op.id = ofl.organization_profile_id
              INNER JOIN organizations org ON org.id = op.organization_id
              WHERE op.organization_id = posts.organization_id
                AND ofl.user_id = ${scope.userId}::uuid
                AND org.status = 'active'
                AND op.status = 'active'
            )`,
              ),
              // Group managers also see their own published group posts in their feed.
              and(
                eq(posts.authorUserId, scope.userId),
                eq(posts.provinceId, scope.provinceId),
                sql`EXISTS (
              SELECT 1 FROM ${groupMemberships}
              INNER JOIN ${groups} ON ${groups.id} = ${groupMemberships.groupId}
              WHERE ${groupMemberships.groupId} = ${posts.groupId}
                AND ${groupMemberships.userId} = ${scope.userId}::uuid
                AND ${groupMemberships.status} = 'active'
                AND ${groupMemberships.role} IN ('owner', 'admin')
                AND ${groups.status} = 'active'
            )`,
              ),
            ),
          ),
        ),
      );
    }

    if (mode === 'group_read') {
      return and(
        eq(posts.status, 'published'),
        sql`${posts.groupId} IS NOT NULL`,
        notBlocked,
        interestAudience,
      );
    }

    return and(
      eq(posts.status, 'published'),
      notBlocked,
      or(
        isNull(posts.groupId),
        mode === 'interact'
          ? sql`EXISTS (
              SELECT 1 FROM ${groupMemberships}
              INNER JOIN ${groups} ON ${groups.id} = ${groupMemberships.groupId}
              WHERE ${groupMemberships.groupId} = ${posts.groupId}
                AND ${groupMemberships.userId} = ${scope.userId}
                AND ${groupMemberships.status} = 'active'
                AND ${groups.status} = 'active'
            )`
          : sql`EXISTS (
              SELECT 1 FROM ${groups}
              WHERE ${groups.id} = ${posts.groupId}
                AND ${groups.status} = 'active'
            )`,
      ),
      or(
        isNull(posts.organizationId),
        sql`EXISTS (
          SELECT 1 FROM ${organizations}
          WHERE ${organizations.id} = ${posts.organizationId}
            AND ${organizations.status} = 'active'
        )`,
      ),
      or(
        tagged,
        friendAudience,
        and(
          interestAudience,
          or(
            eq(posts.authorUserId, scope.userId),
            inArray(posts.visibility, ['public', 'members']),
            and(eq(posts.visibility, 'same_city'), eq(posts.provinceId, scope.provinceId)),
            and(eq(posts.visibility, 'friends'), friend),
          ),
        ),
      ),
    );
  }
}
