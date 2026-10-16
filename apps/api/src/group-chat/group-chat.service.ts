import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  GroupChannel,
  GroupChatMember,
  GroupChatMessage,
  GroupChatRoom,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { avatarUrl } from '../auth/avatar-url.js';
import { canEditGroup, canModeratePosts } from '../groups/group-policy.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { ChatSafetyService } from '../chat-safety/chat-safety.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

const PREVIEW_MAX = 140;
const CURSOR_VERSION = 1;
const PRESENT_WINDOW_MS = 5 * 60 * 1000;

type MembershipRow = {
  group_id: string;
  group_slug: string;
  group_name: string;
  group_status: string;
  role: 'owner' | 'admin' | 'moderator' | 'member';
};

type ChannelRow = {
  slug: string;
  name: string;
  topic: string | null;
  is_default: boolean;
  status: 'active' | 'archived';
  last_message_preview: string | null;
  last_message_at: Date | string | null;
  created_at: Date | string;
  unread_count: string | number;
};

type MessageRow = {
  public_id: string;
  sender_username: string;
  sender_user_id: string;
  body: string;
  created_at: Date | string;
  deleted_at: Date | string | null;
  reply_public_id: string | null;
  reply_sender_username: string | null;
  reply_body: string | null;
  reply_deleted_at: Date | string | null;
  reply_visible: boolean | null;
};

type MemberRow = {
  username: string;
  first_name: string;
  last_name: string;
  hide_last_name: boolean;
  avatar_key: string | null;
  user_id: string;
  role: 'owner' | 'admin' | 'moderator' | 'member';
  last_seen_at: Date | string | null;
};

@Injectable()
export class GroupChatService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
    @Inject(ChatSafetyService) private readonly chatSafety: ChatSafetyService,
  ) {}

  async unreadCount(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from group_channel_messages m
      join group_channels c on c.id = m.channel_id and c.status = 'active'
      join groups g on g.id = c.group_id
        and g.status not in ('suspended', 'archived', 'rejected')
      join group_memberships gm
        on gm.group_id = g.id and gm.user_id = ${userId} and gm.status = 'active'
      left join group_channel_reads r
        on r.channel_id = c.id and r.user_id = ${userId}
      where m.deleted_at is null
        and m.sender_user_id <> ${userId}
        and (r.last_read_at is null or m.created_at > r.last_read_at)
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_user_id = ${userId} and b.blocked_user_id = m.sender_user_id)
             or (b.blocker_user_id = m.sender_user_id and b.blocked_user_id = ${userId})
        )
        and not exists (
          select 1 from user_mutes mu
          where mu.muter_user_id = ${userId} and mu.muted_user_id = m.sender_user_id
        )
    `;
    return Number(rows[0]?.count ?? 0);
  }

  async listRooms(userId: string): Promise<{ rooms: GroupChatRoom[] }> {
    const rows = await this.database.sql<
      {
        group_slug: string;
        group_name: string;
        channel_slug: string;
        last_message_preview: string | null;
        last_message_at: Date | string | null;
        unread_count: string | number;
      }[]
    >`
      select distinct on (g.id)
        g.slug as group_slug,
        g.name as group_name,
        c.slug as channel_slug,
        latest.last_message_preview,
        latest.last_message_at,
        (
          select count(*) from group_channel_messages m
          left join group_channel_reads r on r.channel_id = c.id and r.user_id = ${userId}
          where m.channel_id = c.id
            and m.deleted_at is null
            and m.sender_user_id <> ${userId}
            and (r.last_read_at is null or m.created_at > r.last_read_at)
            and not exists (
              select 1 from user_blocks b
              where (b.blocker_user_id = ${userId} and b.blocked_user_id = m.sender_user_id)
                 or (b.blocker_user_id = m.sender_user_id and b.blocked_user_id = ${userId})
            )
            and not exists (
              select 1 from user_mutes mu
              where mu.muter_user_id = ${userId} and mu.muted_user_id = m.sender_user_id
            )
        ) as unread_count
      from group_memberships gm
      join groups g on g.id = gm.group_id
      join group_channels c on c.group_id = g.id and c.status = 'active'
      ${this.visiblePreviewJoin(userId)}
      where gm.user_id = ${userId}
        and gm.status = 'active'
        and g.status not in ('suspended', 'archived', 'rejected')
      order by g.id, coalesce(latest.last_message_at, c.created_at) desc, c.is_default desc
    `;
    const rooms = rows
      .map((row) => ({
        groupSlug: row.group_slug,
        groupName: row.group_name,
        channelSlug: row.channel_slug,
        lastMessagePreview: row.last_message_preview,
        lastMessageAt: row.last_message_at ? iso(row.last_message_at) : null,
        unreadCount: Number(row.unread_count ?? 0),
      }))
      .sort((a, b) => {
        const aTime = a.lastMessageAt ?? '';
        const bTime = b.lastMessageAt ?? '';
        return bTime.localeCompare(aTime);
      });
    return { rooms };
  }

  async listChannels(userId: string, groupSlug: string) {
    const membership = await this.requireMembership(userId, groupSlug);
    await this.ensureDefaultChannel(membership.group_id, userId);
    const channels = await this.database.sql<ChannelRow[]>`
      select c.slug, c.name, c.topic, c.is_default, c.status, latest.last_message_preview,
        latest.last_message_at, c.created_at,
        (
          select count(*) from group_channel_messages m
          left join group_channel_reads r on r.channel_id = c.id and r.user_id = ${userId}
          where m.channel_id = c.id
            and m.deleted_at is null
            and m.sender_user_id <> ${userId}
            and (r.last_read_at is null or m.created_at > r.last_read_at)
            and not exists (
              select 1 from user_blocks b
              where (b.blocker_user_id = ${userId} and b.blocked_user_id = m.sender_user_id)
                 or (b.blocker_user_id = m.sender_user_id and b.blocked_user_id = ${userId})
            )
            and not exists (
              select 1 from user_mutes mu
              where mu.muter_user_id = ${userId} and mu.muted_user_id = m.sender_user_id
            )
        ) as unread_count
      from group_channels c
      ${this.visiblePreviewJoin(userId)}
      where c.group_id = ${membership.group_id}
        and (
          c.status = 'active'
          or ${canEditGroup({ viewerUserId: userId, membershipRole: membership.role })}
        )
      order by c.is_default desc, c.created_at asc
    `;
    const members = await this.members(membership.group_id);
    return {
      groupSlug: membership.group_slug,
      groupName: membership.group_name,
      viewerRole: membership.role,
      viewerCanCreateChannel: canEditGroup({
        viewerUserId: userId,
        membershipRole: membership.role,
      }),
      viewerCanModerate: canModeratePosts({
        viewerUserId: userId,
        membershipRole: membership.role,
      }),
      channels: channels.map(toChannel),
      members,
    };
  }

  async createChannel(userId: string, groupSlug: string, slug: string, topic: string | null) {
    const membership = await this.requireMembership(userId, groupSlug);
    if (!canEditGroup({ viewerUserId: userId, membershipRole: membership.role })) {
      throw chatForbidden();
    }
    try {
      await this.database.sql`
        insert into group_channels (group_id, slug, name, topic, created_by_user_id)
        values (${membership.group_id}, ${slug}, ${slug}, ${topic}, ${userId})
      `;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw chatError('GROUP_CHANNEL_EXISTS', HttpStatus.CONFLICT, 'Channel already exists');
      }
      throw error;
    }
    const listed = await this.listChannels(userId, groupSlug);
    const channel = listed.channels.find((item) => item.slug === slug);
    if (!channel) throw chatNotFound();
    return { channel };
  }

  async updateChannel(
    userId: string,
    groupSlug: string,
    channelSlug: string,
    input: { topic?: string | null; status?: 'active' | 'archived' },
  ) {
    const membership = await this.requireMembership(userId, groupSlug);
    if (input.status && !canEditGroup({ viewerUserId: userId, membershipRole: membership.role })) {
      throw chatForbidden();
    }
    if (!canModeratePosts({ viewerUserId: userId, membershipRole: membership.role })) {
      throw chatForbidden();
    }
    const channel = (
      await this.database.sql<{ slug: string; is_default: boolean }[]>`
        select slug, is_default from group_channels
        where group_id = ${membership.group_id} and slug = ${channelSlug}
        limit 1
      `
    )[0];
    if (!channel) throw chatNotFound();
    if (input.status === 'archived' && channel.is_default) {
      throw chatError(
        'GROUP_DEFAULT_CHANNEL',
        HttpStatus.CONFLICT,
        'Default channel cannot be archived',
      );
    }
    const updated = await this.database.sql<{ slug: string }[]>`
      update group_channels
      set
        topic = case when ${input.topic !== undefined} then ${input.topic ?? null} else topic end,
        status = coalesce(${input.status ?? null}::group_channel_status, status),
        updated_at = now()
      where group_id = ${membership.group_id} and slug = ${channelSlug}
      returning slug
    `;
    if (!updated[0]) throw chatNotFound();
    const listed = await this.listChannels(userId, groupSlug);
    const next = listed.channels.find((item) => item.slug === channelSlug);
    if (!next) throw chatNotFound();
    return { channel: next };
  }

  async messages(
    userId: string,
    groupSlug: string,
    channelSlug: string,
    limit: number,
    cursor?: string,
  ) {
    const channelId = await this.requireChannel(userId, groupSlug, channelSlug);
    const decoded = decodeMessageCursor(cursor);
    const rows = await this.database.sql<MessageRow[]>`
      select m.public_id, up.username as sender_username, m.sender_user_id, m.body,
        m.created_at, m.deleted_at,
        reply.public_id as reply_public_id,
        reply_profile.username as reply_sender_username,
        reply.body as reply_body,
        reply.deleted_at as reply_deleted_at,
        case when reply.id is null then null else (
          not exists (
            select 1 from user_blocks reply_block
            where (reply_block.blocker_user_id = ${userId} and reply_block.blocked_user_id = reply.sender_user_id)
               or (reply_block.blocker_user_id = reply.sender_user_id and reply_block.blocked_user_id = ${userId})
          )
          and not exists (
            select 1 from user_mutes reply_mute
            where reply_mute.muter_user_id = ${userId} and reply_mute.muted_user_id = reply.sender_user_id
          )
        ) end as reply_visible
      from group_channel_messages m
      join user_profiles up on up.user_id = m.sender_user_id
      left join group_channel_messages reply on reply.id = m.reply_to_message_id
      left join user_profiles reply_profile on reply_profile.user_id = reply.sender_user_id
      where m.channel_id = ${channelId}
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_user_id = ${userId} and b.blocked_user_id = m.sender_user_id)
             or (b.blocker_user_id = m.sender_user_id and b.blocked_user_id = ${userId})
        )
        and not exists (
          select 1 from user_mutes mu
          where mu.muter_user_id = ${userId} and mu.muted_user_id = m.sender_user_id
        )
        and (
          ${decoded?.createdAt ?? null}::timestamptz is null
          or m.created_at < ${decoded?.createdAt ?? null}::timestamptz
          or (m.created_at = ${decoded?.createdAt ?? null}::timestamptz and m.public_id < ${decoded?.publicId ?? null}::uuid)
        )
      order by m.created_at desc, m.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      messages: page.map((row) => toMessage(row, userId)).reverse(),
      nextCursor: rows.length > limit ? encodeMessageCursor(page.at(-1)!) : null,
    };
  }

  async send(
    userId: string,
    groupSlug: string,
    channelSlug: string,
    body: string,
    replyToPublicId?: string | null,
  ) {
    await this.rateLimit.assertUserAction(userId, 'group_chat.send', 40, 60);
    await this.moderation.assertMutationAllowed(userId, 'messaging');
    const membership = await this.requireMembership(userId, groupSlug);
    const channelId = await this.requireChannel(userId, groupSlug, channelSlug);
    const trimmed = body.trim();
    await this.chatSafety.assertSendable(userId, trimmed);
    const reply = replyToPublicId
      ? (
          await this.database.sql<
            {
              id: string;
              public_id: string;
              sender_username: string;
              body: string;
              deleted_at: Date | string | null;
            }[]
          >`
            select reply.id, reply.public_id, reply_profile.username as sender_username,
              reply.body, reply.deleted_at
            from group_channel_messages reply
            join user_profiles reply_profile on reply_profile.user_id = reply.sender_user_id
            where reply.public_id = ${replyToPublicId}
              and reply.channel_id = ${channelId}
              and reply.deleted_at is null
              and not exists (
                select 1 from user_blocks b
                where (b.blocker_user_id = ${userId} and b.blocked_user_id = reply.sender_user_id)
                   or (b.blocker_user_id = reply.sender_user_id and b.blocked_user_id = ${userId})
              )
              and not exists (
                select 1 from user_mutes mu
                where mu.muter_user_id = ${userId} and mu.muted_user_id = reply.sender_user_id
              )
            limit 1
          `
        )[0]
      : null;
    if (replyToPublicId && !reply) {
      throw chatError('GROUP_CHAT_REPLY_NOT_FOUND', HttpStatus.NOT_FOUND, 'Reply target not found');
    }
    const inserted = (
      await this.database.sql<{ public_id: string; created_at: Date | string; username: string }[]>`
        insert into group_channel_messages (channel_id, sender_user_id, reply_to_message_id, body)
        values (${channelId}, ${userId}, ${reply?.id ?? null}, ${trimmed})
        returning public_id, created_at,
          (select username from user_profiles where user_id = ${userId}) as username
      `
    )[0];
    if (!inserted) throw chatNotFound();
    const preview = trimmed.length > PREVIEW_MAX ? `${trimmed.slice(0, PREVIEW_MAX)}…` : trimmed;
    await this.database.sql`
      update group_channels
      set last_message_at = now(), last_message_preview = ${preview}, updated_at = now()
      where id = ${channelId}
    `;
    const message: GroupChatMessage = {
      publicId: inserted.public_id,
      senderUsername: inserted.username,
      body: trimmed,
      deleted: false,
      mine: true,
      replyTo: reply
        ? {
            publicId: reply.public_id,
            senderUsername: reply.sender_username,
            body: reply.body,
            deleted: false,
          }
        : null,
      createdAt: iso(inserted.created_at),
    };
    await this.emitToMembers(membership.group_id, userId, {
      type: 'group_chat.message.created',
      payload: {
        groupSlug,
        channelSlug,
        message: { ...message, mine: false },
      },
    });
    return { message };
  }

  async markRead(userId: string, groupSlug: string, channelSlug: string) {
    const channelId = await this.requireChannel(userId, groupSlug, channelSlug);
    await this.database.sql`
      insert into group_channel_reads (channel_id, user_id, last_read_at)
      values (${channelId}, ${userId}, now())
      on conflict (channel_id, user_id) do update set last_read_at = now()
    `;
    this.realtime.emit({
      channel: 'message',
      recipientUserId: userId,
      type: 'unread_count.updated',
      payload: {},
    });
    return { ok: true as const };
  }

  async moderateMessage(
    userId: string,
    groupSlug: string,
    channelSlug: string,
    messagePublicId: string,
  ) {
    const membership = await this.requireMembership(userId, groupSlug);
    const channelId = await this.requireChannel(userId, groupSlug, channelSlug);
    const row = (
      await this.database.sql<{ sender_user_id: string; deleted_at: Date | string | null }[]>`
        select sender_user_id, deleted_at
        from group_channel_messages
        where public_id = ${messagePublicId} and channel_id = ${channelId}
        limit 1
      `
    )[0];
    if (!row) throw chatNotFound();
    const canModerate = canModeratePosts({
      viewerUserId: userId,
      membershipRole: membership.role,
    });
    if (!canModerate && row.sender_user_id !== userId) throw chatForbidden();
    if (row.deleted_at) return { ok: true as const };
    await this.database.sql`
      update group_channel_messages
      set deleted_at = now(), deleted_by_user_id = ${userId}
      where public_id = ${messagePublicId} and channel_id = ${channelId} and deleted_at is null
    `;
    await this.emitToMembers(membership.group_id, null, {
      type: 'group_chat.message.created',
      payload: {
        groupSlug,
        channelSlug,
        message: {
          publicId: messagePublicId,
          senderUsername: '',
          body: null,
          deleted: true,
          mine: false,
          replyTo: null,
          createdAt: new Date().toISOString(),
        },
      },
    });
    return { ok: true as const };
  }

  // Match message visibility instead of exposing stale, shared channel previews.
  private visiblePreviewJoin(userId: string) {
    return this.database.sql`
      left join lateral (
        select case when length(m.body) > ${PREVIEW_MAX}
          then left(m.body, ${PREVIEW_MAX}) || '…' else m.body end as last_message_preview,
          m.created_at as last_message_at
        from group_channel_messages m
        where m.channel_id = c.id and m.deleted_at is null
          and not exists (
            select 1 from user_blocks b
            where (b.blocker_user_id = ${userId} and b.blocked_user_id = m.sender_user_id)
               or (b.blocker_user_id = m.sender_user_id and b.blocked_user_id = ${userId})
          )
          and not exists (
            select 1 from user_mutes mu
            where mu.muter_user_id = ${userId} and mu.muted_user_id = m.sender_user_id
          )
        order by m.created_at desc, m.public_id desc
        limit 1
      ) latest on true
    `;
  }

  async ensureDefaultChannel(groupId: string, actorUserId: string): Promise<void> {
    await this.database.sql`
      insert into group_channels (group_id, slug, name, is_default, created_by_user_id)
      values (${groupId}, 'genel', 'genel', true, ${actorUserId})
      on conflict (group_id, slug) do nothing
    `;
  }

  private async requireMembership(userId: string, groupSlug: string): Promise<MembershipRow> {
    const row = (
      await this.database.sql<MembershipRow[]>`
        select g.id as group_id, g.slug as group_slug, g.name as group_name, g.status as group_status,
          gm.role
        from groups g
        join group_memberships gm
          on gm.group_id = g.id and gm.user_id = ${userId} and gm.status = 'active'
        where g.slug = ${groupSlug}
        limit 1
      `
    )[0];
    if (!row || ['suspended', 'archived', 'rejected'].includes(row.group_status)) {
      throw chatForbidden();
    }
    return row;
  }

  private async requireChannel(
    userId: string,
    groupSlug: string,
    channelSlug: string,
  ): Promise<string> {
    const membership = await this.requireMembership(userId, groupSlug);
    await this.ensureDefaultChannel(membership.group_id, userId);
    const row = (
      await this.database.sql<{ id: string }[]>`
        select id from group_channels
        where group_id = ${membership.group_id} and slug = ${channelSlug} and status = 'active'
        limit 1
      `
    )[0];
    if (!row) throw chatNotFound();
    return row.id;
  }

  private async members(groupId: string): Promise<GroupChatMember[]> {
    const rows = await this.database.sql<MemberRow[]>`
      select up.username, up.first_name, up.last_name, up.hide_last_name, up.avatar_key,
        gm.user_id, gm.role,
        (
          select max(r.last_read_at)
          from group_channel_reads r
          join group_channels c on c.id = r.channel_id
          where c.group_id = ${groupId} and r.user_id = gm.user_id
        ) as last_seen_at
      from group_memberships gm
      join user_profiles up on up.user_id = gm.user_id
      where gm.group_id = ${groupId} and gm.status = 'active'
      order by
        case gm.role
          when 'owner' then 0
          when 'admin' then 1
          when 'moderator' then 2
          else 3
        end,
        up.username
    `;
    const now = Date.now();
    return rows.map((row) => ({
      username: row.username,
      displayName: row.hide_last_name ? row.first_name : `${row.first_name} ${row.last_name}`,
      avatarUrl: avatarUrl(row.user_id, row.avatar_key),
      role: row.role,
      present: row.last_seen_at
        ? now - new Date(row.last_seen_at).getTime() < PRESENT_WINDOW_MS
        : false,
    }));
  }

  private async emitToMembers(
    groupId: string,
    senderUserId: string | null,
    event: { type: string; payload: Record<string, unknown> },
  ): Promise<void> {
    const members = await this.database.sql<{ user_id: string }[]>`
      select gm.user_id
      from group_memberships gm
      where gm.group_id = ${groupId} and gm.status = 'active'
        and (${senderUserId ?? null}::uuid is null or gm.user_id <> ${senderUserId ?? null}::uuid)
        and (
          ${senderUserId ?? null}::uuid is null
          or (
            not exists (
              select 1 from user_blocks b
              where (b.blocker_user_id = gm.user_id and b.blocked_user_id = ${senderUserId ?? null}::uuid)
                 or (b.blocker_user_id = ${senderUserId ?? null}::uuid and b.blocked_user_id = gm.user_id)
            )
            and not exists (
              select 1 from user_mutes mu
              where mu.muter_user_id = gm.user_id and mu.muted_user_id = ${senderUserId ?? null}::uuid
            )
          )
        )
    `;
    for (const member of members) {
      this.realtime.emit({
        channel: 'message',
        recipientUserId: member.user_id,
        type: event.type,
        payload: event.payload,
      });
      this.realtime.emit({
        channel: 'message',
        recipientUserId: member.user_id,
        type: 'unread_count.updated',
        payload: {},
      });
    }
  }
}

function toChannel(row: ChannelRow): GroupChannel {
  return {
    slug: row.slug,
    name: row.name,
    topic: row.topic,
    isDefault: row.is_default,
    status: row.status,
    lastMessagePreview: row.last_message_preview,
    lastMessageAt: row.last_message_at ? iso(row.last_message_at) : null,
    unreadCount: Number(row.unread_count ?? 0),
    createdAt: iso(row.created_at),
  };
}

function toMessage(row: MessageRow, viewerId: string): GroupChatMessage {
  const deleted = Boolean(row.deleted_at);
  return {
    publicId: row.public_id,
    senderUsername: row.sender_username,
    body: deleted ? null : row.body,
    deleted,
    mine: row.sender_user_id === viewerId,
    replyTo:
      row.reply_public_id && row.reply_sender_username && row.reply_visible
        ? {
            publicId: row.reply_public_id,
            senderUsername: row.reply_sender_username,
            body: row.reply_deleted_at ? null : row.reply_body,
            deleted: Boolean(row.reply_deleted_at),
          }
        : null,
    createdAt: iso(row.created_at),
  };
}

function encodeMessageCursor(row: MessageRow): string {
  return Buffer.from(
    JSON.stringify({ v: CURSOR_VERSION, createdAt: iso(row.created_at), publicId: row.public_id }),
  ).toString('base64url');
}

function decodeMessageCursor(cursor?: string): { createdAt: string; publicId: string } | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      v?: number;
      createdAt?: string;
      publicId?: string;
    };
    if (parsed.v !== CURSOR_VERSION || !parsed.createdAt || !parsed.publicId) return null;
    return { createdAt: parsed.createdAt, publicId: parsed.publicId };
  } catch {
    return null;
  }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function chatNotFound(): HttpException {
  return chatError('GROUP_CHAT_NOT_FOUND', HttpStatus.NOT_FOUND, 'Channel not found');
}

function chatForbidden(): HttpException {
  return chatError('GROUP_CHAT_FORBIDDEN', HttpStatus.FORBIDDEN, 'Group chat is not available');
}

function chatError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code: string }).code === '23505',
  );
}
