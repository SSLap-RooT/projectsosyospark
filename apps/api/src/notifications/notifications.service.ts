import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  Notification,
  NotificationPreferences,
  NotificationType,
} from '@sosyospark/contracts';
import type { DatabaseClient, PublicationNotification, TransactionSql } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { avatarUrl } from '../auth/avatar-url.js';

type NotificationRow = {
  public_id: string;
  type: NotificationType;
  entity_type: Notification['entityType'];
  entity_public_id: string | null;
  title_key: string;
  message_key: string;
  metadata_json: Record<string, unknown>;
  read_at: Date | string | null;
  created_at: Date | string;
  actor_user_id: string | null;
  actor_username: string | null;
  actor_first_name: string | null;
  actor_last_name: string | null;
  actor_hide_last_name: boolean | null;
  actor_avatar_key: string | null;
};

const preferenceColumns = {
  friend_request_received: 'friendRequestReceived',
  friend_request_accepted: 'friendRequestAccepted',
  post_liked: 'postLiked',
  post_commented: 'postCommented',
  post_mentioned: 'postMentioned',
  comment_mentioned: 'commentMentioned',
  group_membership: 'groupMembership',
  event_update: 'eventUpdate',
  event_reminder: 'eventUpdate',
  organization_approval: 'organizationApproval',
  organization_announcement: 'organizationUpdates',
  organization_campaign: 'organizationUpdates',
  ad_approval: 'adApproval',
  auction_result: 'auctionResult',
  eft_update: 'eftUpdate',
  premium_update: 'premiumUpdate',
  moderation_update: 'moderationUpdate',
} as const satisfies Record<
  Exclude<NotificationType, 'system_message'>,
  keyof NotificationPreferences
>;

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  async list(userId: string, limit: number, cursor?: string) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    const cursorWhere = decoded
      ? this.database.sql`
        and (
          n.created_at < ${decoded.createdAt.toISOString()}
          or (n.created_at = ${decoded.createdAt.toISOString()} and n.public_id < ${decoded.publicId}::uuid)
        )
      `
      : this.database.sql``;
    const rows = await this.database.sql<NotificationRow[]>`
      select n.public_id, n.type, n.entity_type, n.entity_public_id, n.title_key, n.message_key,
        case
          when n.type = 'friend_request_received' and split_part(n.dedupe_key, ':', 2) ~* '^[0-9a-f-]{36}$'
            then n.metadata_json || jsonb_build_object('requestId', split_part(n.dedupe_key, ':', 2))
          when n.type = 'system_message' then n.metadata_json || jsonb_strip_nulls(jsonb_build_object(
            'subject', sm.subject,
            'body', sm.body,
            'senderLabel', sm.sender_label,
            'ctaPath', sm.cta_path
          ))
          else n.metadata_json
        end as metadata_json,
        n.read_at, n.created_at,
        up.user_id as actor_user_id, up.username as actor_username, up.first_name as actor_first_name,
        up.last_name as actor_last_name, up.hide_last_name as actor_hide_last_name,
        up.avatar_key as actor_avatar_key
      from notifications n
      left join user_profiles up on up.user_id = n.actor_user_id
      left join system_messages sm
        on n.type = 'system_message' and sm.public_id = n.entity_public_id
      where n.recipient_user_id = ${userId}
        ${cursorWhere}
      order by n.created_at desc, n.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      notifications: page.map(toNotification),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null,
    };
  }

  async unreadCount(userId: string) {
    const [row] = await this.database.sql<{ count: number }[]>`
      select count(*)::int from notifications
      where recipient_user_id = ${userId} and read_at is null
    `;
    return { unreadCount: row?.count ?? 0 };
  }

  async markRead(userId: string, publicId: string): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      const updated = await sql<{ id: string }[]>`
      update notifications
      set read_at = coalesce(read_at, now())
      where recipient_user_id = ${userId} and public_id = ${publicId}
      returning id
    `;
      if (updated.length === 0) {
        throw new HttpException(
          { code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' },
          HttpStatus.NOT_FOUND,
        );
      }
      await sql`
      update system_messages sm set read_at = coalesce(sm.read_at, now())
      from notifications n
      where n.public_id = ${publicId} and n.recipient_user_id = ${userId}
        and n.type = 'system_message' and n.entity_type = 'system_message'
        and sm.public_id = n.entity_public_id and sm.recipient_user_id = ${userId}
    `;
    });
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: userId,
      type: 'notification.unread_count_invalidated',
      payload: {},
    });
  }

  async readAll(userId: string): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      await sql`
      update notifications set read_at = coalesce(read_at, now())
      where recipient_user_id = ${userId} and read_at is null
    `;
      await sql`
      update system_messages set read_at = coalesce(read_at, now())
      where recipient_user_id = ${userId} and read_at is null
    `;
    });
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: userId,
      type: 'notification.unread_count_invalidated',
      payload: {},
    });
  }

  async preferences(userId: string) {
    const [row] = await this.database.sql<Record<string, boolean>[]>`
      insert into notification_preferences (user_id)
      values (${userId})
      on conflict (user_id) do update set user_id = excluded.user_id
      returning *
    `;
    return { preferences: toPreferences(row ?? {}) };
  }

  async updatePreferences(
    userId: string,
    patch: { [K in keyof NotificationPreferences]?: NotificationPreferences[K] | undefined },
  ) {
    const current = (await this.preferences(userId)).preferences;
    const cleanPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => typeof value === 'boolean'),
    ) as Partial<NotificationPreferences>;
    const next = { ...current, ...cleanPatch };
    const [row] = await this.database.sql<Record<string, boolean>[]>`
      update notification_preferences
      set
        friend_request_received = ${next.friendRequestReceived},
        friend_request_accepted = ${next.friendRequestAccepted},
        post_liked = ${next.postLiked},
        post_commented = ${next.postCommented},
        post_mentioned = ${next.postMentioned},
        comment_mentioned = ${next.commentMentioned},
        group_membership = ${next.groupMembership},
        event_update = ${next.eventUpdate},
        organization_approval = ${next.organizationApproval},
        organization_updates = ${next.organizationUpdates},
        ad_approval = ${next.adApproval},
        auction_result = ${next.auctionResult},
        eft_update = ${next.eftUpdate},
        premium_update = ${next.premiumUpdate},
        moderation_update = ${next.moderationUpdate},
        updated_at = now()
      where user_id = ${userId}
      returning *
    `;
    return { preferences: toPreferences(row ?? {}) };
  }

  announceCommitted(rows: readonly PublicationNotification[]): void {
    for (const recipientUserId of new Set(rows.map((row) => row.recipient_user_id))) {
      this.realtime.emit({
        channel: 'notification',
        recipientUserId,
        type: 'notification.unread_count_invalidated',
        payload: {},
      });
    }
  }

  /** Mandatory review decisions are persisted atomically with the reviewed entity. */
  async createDecisionInTransaction(
    sql: TransactionSql,
    params: {
      recipientUserIds: readonly string[];
      actorUserId: string;
      type: NotificationType;
      entityType: NonNullable<Notification['entityType']>;
      entityPublicId: string;
      decision: string;
      reason: string | null;
      title: string;
      targetPath: string;
      dedupeKey: string;
    },
  ): Promise<PublicationNotification[]> {
    const recipients = [...new Set(params.recipientUserIds)];
    if (!recipients.length) return [];
    return sql<PublicationNotification[]>`
      insert into notifications (
        recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
        title_key, message_key, metadata_json, dedupe_key
      )
      select u.id, ${params.actorUserId}, ${params.type}, ${params.entityType},
        ${params.entityPublicId}, 'notifications.review.title', 'notifications.review.message',
        ${JSON.stringify({ reviewDecision: params.decision, reason: params.reason, title: params.title, targetPath: params.targetPath })}::jsonb,
        ${params.dedupeKey}
      from users u where u.id in ${sql(recipients)} and u.status = 'active'
      on conflict (recipient_user_id, dedupe_key) do nothing
      returning public_id, recipient_user_id
    `;
  }

  async create(params: {
    recipientUserId: string;
    actorUserId?: string | null;
    type: NotificationType;
    entityType?: Notification['entityType'];
    entityPublicId?: string | null;
    metadata?: Record<string, unknown>;
    dedupeKey: string;
  }): Promise<boolean> {
    if (params.actorUserId === params.recipientUserId) return false;
    if (params.type !== 'system_message') {
      const prefs = (await this.preferences(params.recipientUserId)).preferences;
      if (!prefs[preferenceColumns[params.type]]) return false;
    }
    const inserted = await this.database.sql<{ public_id: string }[]>`
      insert into notifications (
        recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
        title_key, message_key, metadata_json, dedupe_key
      )
      values (
        ${params.recipientUserId}, ${params.actorUserId ?? null}, ${params.type},
        ${params.entityType ?? null}, ${params.entityPublicId ?? null},
        ${`notifications.${params.type}.title`}, ${`notifications.${params.type}.message`},
        ${JSON.stringify(params.metadata ?? {})}::jsonb, ${params.dedupeKey}
      )
      on conflict (recipient_user_id, dedupe_key) do nothing
      returning public_id
    `;
    if (inserted.length === 0) return false;
    const count = await this.unreadCount(params.recipientUserId);
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: params.recipientUserId,
      type: 'notification.created',
      payload: { publicId: inserted[0]?.public_id, unreadCount: count.unreadCount },
    });
    return true;
  }
}

function toNotification(row: NotificationRow): Notification {
  const actor =
    row.actor_user_id && row.actor_username && row.actor_first_name && row.actor_last_name
      ? {
          userId: row.actor_user_id,
          username: row.actor_username,
          displayName: row.actor_hide_last_name
            ? row.actor_first_name
            : `${row.actor_first_name} ${row.actor_last_name}`,
          avatarKey: avatarUrl(row.actor_user_id, row.actor_avatar_key),
        }
      : null;
  return {
    publicId: row.public_id,
    type: row.type,
    entityType: row.entity_type,
    entityPublicId: row.entity_public_id,
    titleKey: row.title_key,
    messageKey: row.message_key,
    metadata: row.metadata_json,
    actor,
    readAt: row.read_at ? toIso(row.read_at) : null,
    createdAt: toIso(row.created_at),
  };
}

function toPreferences(row: Record<string, unknown>): NotificationPreferences {
  return {
    friendRequestReceived: Boolean(row.friend_request_received ?? true),
    friendRequestAccepted: Boolean(row.friend_request_accepted ?? true),
    postLiked: Boolean(row.post_liked ?? true),
    postCommented: Boolean(row.post_commented ?? true),
    postMentioned: Boolean(row.post_mentioned ?? true),
    commentMentioned: Boolean(row.comment_mentioned ?? true),
    groupMembership: Boolean(row.group_membership ?? true),
    eventUpdate: Boolean(row.event_update ?? true),
    organizationApproval: Boolean(row.organization_approval ?? true),
    organizationUpdates: Boolean(row.organization_updates ?? true),
    adApproval: Boolean(row.ad_approval ?? true),
    auctionResult: Boolean(row.auction_result ?? true),
    eftUpdate: Boolean(row.eft_update ?? true),
    premiumUpdate: Boolean(row.premium_update ?? true),
    moderationUpdate: Boolean(row.moderation_update ?? true),
  };
}

function encodeCursor(row: NotificationRow | undefined): string | null {
  if (!row) return null;
  return Buffer.from(
    JSON.stringify({ createdAt: toIso(row.created_at), publicId: row.public_id }),
  ).toString('base64url');
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function decodeCursor(cursor: string): { createdAt: Date; publicId: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      createdAt?: unknown;
      publicId?: unknown;
    };
    if (typeof parsed.createdAt !== 'string' || typeof parsed.publicId !== 'string') {
      throw new Error('bad cursor');
    }
    return { createdAt: new Date(parsed.createdAt), publicId: parsed.publicId };
  } catch {
    throw new HttpException(
      { code: 'NOTIFICATION_CURSOR_INVALID', message: 'Notification cursor is invalid' },
      HttpStatus.BAD_REQUEST,
    );
  }
}
