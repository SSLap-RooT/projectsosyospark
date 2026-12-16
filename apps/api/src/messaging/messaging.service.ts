import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  DmConversation,
  DmMessage,
  EventParticipationStatus,
  MessageUnreadCounts,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { avatarUrl } from '../auth/avatar-url.js';
import { normalizeUsername } from '../auth/lib/normalize-username.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { SocialRepository } from '../social/social.repository.js';
import { SystemMessagesService } from '../system-messages/system-messages.service.js';
import { ChatSafetyService } from '../chat-safety/chat-safety.service.js';
import { canSendEventChatMessage } from '../events/event-policy.js';
import { DATABASE_CLIENT } from '../tokens.js';

const PREVIEW_MAX = 140;
const CURSOR_VERSION = 1;

type PeerRow = {
  user_id: string;
  username: string;
  first_name: string;
  last_name: string;
  hide_last_name: boolean;
  avatar_key: string | null;
  account_kind: string;
  user_status: string;
};

type ConversationRow = {
  public_id: string;
  cursor_created_at: string;
  event_public_id: string | null;
  last_message_preview: string | null;
  last_message_at: Date | string | null;
  created_at: Date | string;
  unread_count: string | number;
  peer_user_id: string;
  peer_username: string;
  peer_first_name: string;
  peer_last_name: string;
  peer_hide_last_name: boolean;
  peer_avatar_key: string | null;
};

type EventConversationRow = {
  event_id: string;
  event_public_id: string;
  organizer_type: 'user' | 'group' | 'platform_admin';
  organizer_user_id: string | null;
  ends_at: Date | string;
  participant_user_id: string;
  participation_status: EventParticipationStatus;
};

type MessageRow = {
  public_id: string;
  cursor_created_at: string;
  sender_username: string;
  sender_user_id: string;
  body: string;
  created_at: Date | string;
  read_at?: Date | string | null;
};

@Injectable()
export class MessagingService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(SocialRepository) private readonly social: SocialRepository,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
    @Inject(SystemMessagesService) private readonly systemMessages: SystemMessagesService,
    @Inject(ChatSafetyService) private readonly chatSafety: ChatSafetyService,
  ) {}

  async unreadCounts(userId: string): Promise<MessageUnreadCounts> {
    const dm = await this.dmUnread(userId);
    const group = await this.groupUnread(userId);
    const system = await this.systemMessages.unreadCount(userId);
    return { dm, group, system, total: dm + group + system };
  }

  async list(userId: string, limit: number, cursor?: string, q?: string) {
    const decoded = decodeMessageCursor(cursor);
    if (cursor && !decoded)
      throw dmError('INVALID_CURSOR', HttpStatus.BAD_REQUEST, 'Invalid cursor');
    const rows = await this.database.sql<ConversationRow[]>`
      select c.public_id, e.public_id as event_public_id,
        latest.last_message_preview, latest.last_message_at, c.created_at,
        to_char(coalesce(latest.last_message_at, c.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_created_at,
        (
          select count(*) from dm_messages m
          where m.conversation_id = c.id
            and m.deleted_at is null
            and m.sender_user_id <> ${userId}
            and (me.last_read_at is null or m.created_at > me.last_read_at)
        ) as unread_count,
        p.user_id as peer_user_id, up.username as peer_username,
        up.first_name as peer_first_name, up.last_name as peer_last_name,
        up.hide_last_name as peer_hide_last_name, up.avatar_key as peer_avatar_key
      from dm_participants me
      join dm_conversations c on c.id = me.conversation_id
      ${this.visiblePreviewJoin()}
      left join events e on e.id = c.event_id
      join dm_participants p on p.conversation_id = c.id and p.user_id <> ${userId}
      join user_profiles up on up.user_id = p.user_id
      where me.user_id = ${userId}
 and (${q ?? null}::text is null or strpos(lower(translate(concat_ws(' ',up.first_name,case when up.hide_last_name=false then up.last_name end,up.username),'İI','iı')),lower(translate(${q ?? null}::text,'İI','iı')))>0)
        and (${decoded?.createdAt ?? null}::timestamptz is null
          or (coalesce(latest.last_message_at, c.created_at), c.public_id)
            < (${decoded?.createdAt ?? null}::timestamptz, ${decoded?.publicId ?? null}::uuid))
      order by coalesce(latest.last_message_at, c.created_at) desc, c.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    const relations = await this.social.relationsFor(
      userId,
      page.map((row) => row.peer_user_id),
    );
    const byPeer = new Map(relations.map((row) => [row.userId, row]));
    const conversations = await Promise.all(
      page.map(async (row) => {
        const relation = byPeer.get(row.peer_user_id);
        const reason = await this.reasonFromRelation(userId, row.peer_user_id, relation);
        return this.toConversation(userId, row, reason);
      }),
    );
    return {
      conversations,
      nextCursor:
        rows.length > limit
          ? encodeMessageCursor({
              public_id: page.at(-1)!.public_id,
              created_at: page.at(-1)!.cursor_created_at,
            })
          : null,
    };
  }

  async open(userId: string, username: string): Promise<DmConversation> {
    const peer = await this.requireMember(username);
    if (peer.user_id === userId)
      throw dmError('DM_SELF', HttpStatus.BAD_REQUEST, 'Cannot message yourself');
    await this.assertCanStart(userId, peer.user_id);
    const conversation = await this.ensureConversation(userId, peer.user_id);
    return this.get(userId, conversation.publicId);
  }

  async openEvent(userId: string, eventSlug: string): Promise<DmConversation> {
    const target = await this.eventConversationTarget(eventSlug, userId);
    if (
      !target ||
      !target.organizer_user_id ||
      !canSendEventChatMessage({
        event: {
          organizerType: target.organizer_type,
          organizerUserId: target.organizer_user_id,
          endsAt: target.ends_at,
        },
        actorUserId: userId,
        peerUserId: target.organizer_user_id,
        participantUserId: target.participant_user_id,
        participationStatus: target.participation_status,
        now: new Date(),
      })
    ) {
      throw dmError(
        'EVENT_DM_NOT_ALLOWED',
        HttpStatus.FORBIDDEN,
        'Event conversation is not available',
      );
    }
    await this.assertEventCommunicationAllowed(userId, target.organizer_user_id);
    const conversation = await this.ensureEventConversation(
      userId,
      target.organizer_user_id,
      target.event_id,
    );
    return this.get(userId, conversation.publicId);
  }

  async get(userId: string, publicId: string): Promise<DmConversation> {
    const row = await this.findConversationRow(userId, publicId);
    if (!row) throw dmNotFound();
    return this.toConversation(userId, row);
  }

  async messages(userId: string, publicId: string, limit: number, cursor?: string) {
    const conversation = await this.requireParticipant(userId, publicId);
    const decoded = decodeMessageCursor(cursor);
    if (cursor && !decoded)
      throw dmError('INVALID_CURSOR', HttpStatus.BAD_REQUEST, 'Invalid cursor');
    const rows = await this.database.sql<MessageRow[]>`
      select m.public_id, up.username as sender_username, m.sender_user_id, m.body, m.created_at,
        to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_created_at,
        case when m.sender_user_id = ${userId} and peer.last_read_at >= m.created_at
          then peer.last_read_at end as read_at
      from dm_messages m
      join user_profiles up on up.user_id = m.sender_user_id
      join dm_participants peer on peer.conversation_id = m.conversation_id and peer.user_id <> ${userId}
      where m.conversation_id = ${conversation.id}
        and m.deleted_at is null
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
      nextCursor:
        rows.length > limit
          ? encodeMessageCursor({
              public_id: page.at(-1)!.public_id,
              created_at: page.at(-1)!.cursor_created_at,
            })
          : null,
    };
  }

  async send(
    userId: string,
    publicId: string,
    body: string,
  ): Promise<{ message: DmMessage; conversation: DmConversation }> {
    await this.rateLimit.assertUserAction(userId, 'dm.send', 30, 60);
    await this.moderation.assertMutationAllowed(userId, 'messaging');
    const access = await this.requireParticipant(userId, publicId);
    const peerId = await this.peerUserId(access.id, userId);
    if (access.eventId) {
      await this.assertEventConversationCanSend(publicId, userId, peerId);
    } else {
      await this.assertCanSend(userId, peerId);
    }
    const trimmed = body.trim();
    await this.chatSafety.assertSendable(userId, trimmed);
    const inserted = (
      await this.database.sql<{ public_id: string; created_at: Date | string }[]>`
        insert into dm_messages (conversation_id, sender_user_id, body)
        values (${access.id}, ${userId}, ${trimmed})
        returning public_id, created_at
      `
    )[0];
    if (!inserted) throw dmNotFound();
    const preview = trimmed.length > PREVIEW_MAX ? `${trimmed.slice(0, PREVIEW_MAX)}…` : trimmed;
    await this.database.sql`
      update dm_conversations
      set last_message_at = now(), last_message_preview = ${preview}, updated_at = now()
      where id = ${access.id}
    `;
    const sender = await this.peerProfile(userId);
    const message: DmMessage = {
      publicId: inserted.public_id,
      senderUsername: sender.username,
      body: trimmed,
      mine: true,
      createdAt: iso(inserted.created_at),
      readAt: null,
    };
    const conversation = await this.get(userId, publicId);
    this.realtime.emit({
      channel: 'message',
      recipientUserId: peerId,
      type: 'message.created',
      payload: { conversationPublicId: publicId, message: { ...message, mine: false } },
    });
    this.realtime.emit({
      channel: 'message',
      recipientUserId: peerId,
      type: 'unread_count.updated',
      payload: {},
    });
    this.realtime.emit({
      channel: 'message',
      recipientUserId: userId,
      type: 'message.created',
      payload: { conversationPublicId: publicId, message },
    });
    return { message, conversation };
  }

  async markRead(
    userId: string,
    publicId: string,
    messagePublicId?: string,
  ): Promise<{ ok: true }> {
    const conversation = await this.requireParticipant(userId, publicId);
    // Bound reads to a displayed message; retain database timestamp precision.
    const marker = (
      await this.database.sql<{ public_id: string }[]>`
      select public_id from dm_messages
      where conversation_id = ${conversation.id} and deleted_at is null
        and (${messagePublicId ?? null}::uuid is null or public_id = ${messagePublicId ?? null}::uuid)
      order by created_at desc, public_id desc limit 1
    `
    )[0];
    if (!marker) {
      if (messagePublicId) throw dmNotFound();
      return { ok: true };
    }
    const updated = await this.database.sql<{ last_read_at: Date | string }[]>`
      update dm_participants p set last_read_at = m.created_at
      from dm_messages m
      where p.conversation_id = ${conversation.id} and p.user_id = ${userId}
        and m.conversation_id = p.conversation_id and m.public_id = ${marker.public_id}
        and (p.last_read_at is null or p.last_read_at < m.created_at)
      returning p.last_read_at
    `;
    if (!updated.length) return { ok: true };
    const peerId = await this.peerUserId(conversation.id, userId);
    this.realtime.emit({
      channel: 'message',
      recipientUserId: peerId,
      type: 'message.read',
      payload: {
        conversationPublicId: publicId,
        messagePublicId: marker.public_id,
        readAt: new Date(updated[0]!.last_read_at).toISOString(),
      },
    });
    this.realtime.emit({
      channel: 'message',
      recipientUserId: userId,
      type: 'unread_count.updated',
      payload: {},
    });
    return { ok: true };
  }

  private async groupUnread(userId: string): Promise<number> {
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

  private async dmUnread(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from dm_messages m
      join dm_participants me on me.conversation_id = m.conversation_id and me.user_id = ${userId}
      where m.sender_user_id <> ${userId}
        and m.deleted_at is null
        and (me.last_read_at is null or m.created_at > me.last_read_at)
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async ensureConversation(
    userA: string,
    userB: string,
  ): Promise<{ id: string; publicId: string }> {
    const existing = (
      await this.database.sql<{ id: string; public_id: string }[]>`
        select id, public_id from dm_conversations
        where user_low_id = least(${userA}::uuid, ${userB}::uuid)
          and user_high_id = greatest(${userA}::uuid, ${userB}::uuid)
          and event_id is null
        limit 1
      `
    )[0];
    if (existing) return { id: existing.id, publicId: existing.public_id };
    return this.database.sql.begin(async (sql) => {
      try {
        const inserted = (
          await sql<{ id: string; public_id: string }[]>`
            insert into dm_conversations (user_low_id, user_high_id)
            values (least(${userA}::uuid, ${userB}::uuid), greatest(${userA}::uuid, ${userB}::uuid))
            returning id, public_id
          `
        )[0];
        if (!inserted) throw dmNotFound();
        await sql`
          insert into dm_participants (conversation_id, user_id)
          values (${inserted.id}, ${userA}), (${inserted.id}, ${userB})
          on conflict do nothing
        `;
        return { id: inserted.id, publicId: inserted.public_id };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        const row = (
          await sql<{ id: string; public_id: string }[]>`
            select id, public_id from dm_conversations
            where user_low_id = least(${userA}::uuid, ${userB}::uuid)
              and user_high_id = greatest(${userA}::uuid, ${userB}::uuid)
              and event_id is null
            limit 1
          `
        )[0];
        if (!row) throw error;
        return { id: row.id, publicId: row.public_id };
      }
    });
  }

  private async ensureEventConversation(
    participantUserId: string,
    organizerUserId: string,
    eventId: string,
  ): Promise<{ id: string; publicId: string }> {
    const existing = (
      await this.database.sql<{ id: string; public_id: string }[]>`
        select id, public_id from dm_conversations
        where event_id = ${eventId}
          and user_low_id = least(${participantUserId}::uuid, ${organizerUserId}::uuid)
          and user_high_id = greatest(${participantUserId}::uuid, ${organizerUserId}::uuid)
        limit 1
      `
    )[0];
    if (existing) return { id: existing.id, publicId: existing.public_id };

    return this.database.sql.begin(async (sql) => {
      const inserted = (
        await sql<{ id: string; public_id: string }[]>`
          insert into dm_conversations (user_low_id, user_high_id, event_id)
          values (
            least(${participantUserId}::uuid, ${organizerUserId}::uuid),
            greatest(${participantUserId}::uuid, ${organizerUserId}::uuid),
            ${eventId}
          )
          on conflict (event_id, user_low_id, user_high_id) where event_id is not null
          do nothing
          returning id, public_id
        `
      )[0];
      const conversation =
        inserted ??
        (
          await sql<{ id: string; public_id: string }[]>`
            select id, public_id from dm_conversations
            where event_id = ${eventId}
              and user_low_id = least(${participantUserId}::uuid, ${organizerUserId}::uuid)
              and user_high_id = greatest(${participantUserId}::uuid, ${organizerUserId}::uuid)
            limit 1
          `
        )[0];
      if (!conversation) throw dmNotFound();
      await sql`
        insert into dm_participants (conversation_id, user_id)
        values (${conversation.id}, ${participantUserId}), (${conversation.id}, ${organizerUserId})
        on conflict do nothing
      `;
      return { id: conversation.id, publicId: conversation.public_id };
    });
  }

  private async requireParticipant(
    userId: string,
    publicId: string,
  ): Promise<{ id: string; eventId: string | null }> {
    const row = (
      await this.database.sql<{ id: string; event_id: string | null }[]>`
        select c.id, c.event_id
        from dm_conversations c
        join dm_participants p on p.conversation_id = c.id and p.user_id = ${userId}
        where c.public_id = ${publicId}
        limit 1
      `
    )[0];
    if (!row) throw dmNotFound();
    return { id: row.id, eventId: row.event_id };
  }

  private async peerUserId(conversationId: string, userId: string): Promise<string> {
    const row = (
      await this.database.sql<{ user_id: string }[]>`
        select user_id from dm_participants
        where conversation_id = ${conversationId} and user_id <> ${userId}
        limit 1
      `
    )[0];
    if (!row) throw dmNotFound();
    return row.user_id;
  }

  private async findConversationRow(userId: string, publicId: string) {
    const rows = await this.database.sql<ConversationRow[]>`
      select c.public_id, e.public_id as event_public_id,
        latest.last_message_preview, latest.last_message_at, c.created_at,
        (
          select count(*) from dm_messages m
          where m.conversation_id = c.id
            and m.deleted_at is null
            and m.sender_user_id <> ${userId}
            and (me.last_read_at is null or m.created_at > me.last_read_at)
        ) as unread_count,
        p.user_id as peer_user_id, up.username as peer_username,
        up.first_name as peer_first_name, up.last_name as peer_last_name,
        up.hide_last_name as peer_hide_last_name, up.avatar_key as peer_avatar_key
      from dm_participants me
      join dm_conversations c on c.id = me.conversation_id
      ${this.visiblePreviewJoin()}
      left join events e on e.id = c.event_id
      join dm_participants p on p.conversation_id = c.id and p.user_id <> ${userId}
      join user_profiles up on up.user_id = p.user_id
      where me.user_id = ${userId} and c.public_id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  // Derive previews at read time: a stored preview can race with moderation or a send.
  private visiblePreviewJoin() {
    return this.database.sql`
      left join lateral (
        select case when length(m.body) > ${PREVIEW_MAX}
          then left(m.body, ${PREVIEW_MAX}) || '…' else m.body end as last_message_preview,
          m.created_at as last_message_at
        from dm_messages m
        where m.conversation_id = c.id and m.deleted_at is null
        order by m.created_at desc, m.public_id desc
        limit 1
      ) latest on true
    `;
  }

  private async eventConversationTarget(
    eventSlug: string,
    participantUserId: string,
  ): Promise<EventConversationRow | null> {
    const row = (
      await this.database.sql<EventConversationRow[]>`
        select e.id as event_id, e.public_id as event_public_id,
          e.organizer_type, e.organizer_user_id, e.ends_at,
          ep.user_id as participant_user_id, ep.status as participation_status
        from events e
        join event_participations ep
          on ep.event_id = e.id
          and ep.user_id = ${participantUserId}
          and ep.status in ('confirmed', 'checked_in')
        where e.slug = ${eventSlug}
        limit 1
      `
    )[0];
    return row ?? null;
  }

  private async eventConversationForSend(
    conversationPublicId: string,
  ): Promise<EventConversationRow | null> {
    const row = (
      await this.database.sql<EventConversationRow[]>`
        select e.id as event_id, e.public_id as event_public_id,
          e.organizer_type, e.organizer_user_id, e.ends_at,
          ep.user_id as participant_user_id, ep.status as participation_status
        from dm_conversations c
        join events e on e.id = c.event_id
        join event_participations ep
          on ep.event_id = e.id
          and ep.user_id in (c.user_low_id, c.user_high_id)
          and ep.user_id <> e.organizer_user_id
          and ep.status in ('confirmed', 'checked_in')
        where c.public_id = ${conversationPublicId}
        limit 1
      `
    )[0];
    return row ?? null;
  }

  private async requireMember(username: string): Promise<PeerRow> {
    const row = (
      await this.database.sql<PeerRow[]>`
        select u.id as user_id, up.username, up.first_name, up.last_name, up.hide_last_name,
          up.avatar_key, u.account_kind, u.status as user_status
        from user_profiles up
        join users u on u.id = up.user_id
        where up.normalized_username = ${normalizeUsername(username)}
        limit 1
      `
    )[0];
    if (!row || row.account_kind !== 'member' || row.user_status !== 'active') {
      throw dmNotFound();
    }
    return row;
  }

  private async peerProfile(userId: string) {
    const row = (
      await this.database.sql<{ username: string }[]>`
        select username from user_profiles where user_id = ${userId} limit 1
      `
    )[0];
    if (!row) throw dmNotFound();
    return row;
  }

  private async assertCanStart(senderId: string, recipientId: string) {
    const reason = await this.sendBlockReason(senderId, recipientId);
    if (reason) {
      throw dmError(
        reason === 'blocked' ? 'DM_BLOCKED' : 'DM_NOT_ALLOWED',
        HttpStatus.FORBIDDEN,
        'Cannot start conversation',
      );
    }
  }

  private async assertCanSend(senderId: string, recipientId: string) {
    const reason = await this.sendBlockReason(senderId, recipientId);
    if (reason) {
      throw dmError(
        reason === 'blocked' ? 'DM_BLOCKED' : 'DM_NOT_ALLOWED',
        HttpStatus.FORBIDDEN,
        'Cannot send message',
      );
    }
  }

  private async assertEventConversationCanSend(
    conversationPublicId: string,
    senderId: string,
    recipientId: string,
  ): Promise<void> {
    const event = await this.eventConversationForSend(conversationPublicId);
    if (
      !event ||
      !canSendEventChatMessage({
        event: {
          organizerType: event.organizer_type,
          organizerUserId: event.organizer_user_id,
          endsAt: event.ends_at,
        },
        actorUserId: senderId,
        peerUserId: recipientId,
        participantUserId: event.participant_user_id,
        participationStatus: event.participation_status,
        now: new Date(),
      })
    ) {
      throw dmError(
        'EVENT_DM_NOT_ALLOWED',
        HttpStatus.FORBIDDEN,
        'Event conversation is read-only',
      );
    }
    await this.assertEventCommunicationAllowed(senderId, recipientId);
  }

  private async assertEventCommunicationAllowed(senderId: string, recipientId: string) {
    const reason = await this.eventCommunicationBlockReason(senderId, recipientId);
    if (reason) {
      throw dmError(
        reason === 'blocked' ? 'DM_BLOCKED' : 'DM_NOT_ALLOWED',
        HttpStatus.FORBIDDEN,
        'Cannot use event conversation',
      );
    }
  }

  private async eventCommunicationBlockReason(
    senderId: string,
    recipientId: string,
  ): Promise<'blocked' | 'restricted' | 'unavailable' | null> {
    const relation = await this.social.relationBetween(senderId, recipientId);
    if (!relation) return 'unavailable';
    if (relation.blockedByViewer || relation.blocksViewer) return 'blocked';
    try {
      await this.moderation.assertMutationAllowed(senderId, 'messaging');
      await this.moderation.assertMutationAllowed(recipientId, 'messaging');
    } catch {
      return 'restricted';
    }
    return null;
  }

  private async sendBlockReason(
    senderId: string,
    recipientId: string,
  ): Promise<'unfriended' | 'blocked' | 'restricted' | 'unavailable' | null> {
    const relation = await this.social.relationBetween(senderId, recipientId);
    return this.reasonFromRelation(senderId, recipientId, relation);
  }

  private async reasonFromRelation(
    senderId: string,
    recipientId: string,
    relation:
      | {
          areFriends: boolean;
          blockedByViewer: boolean;
          blocksViewer: boolean;
        }
      | null
      | undefined,
  ): Promise<'unfriended' | 'blocked' | 'restricted' | 'unavailable' | null> {
    if (!relation) return 'unavailable';
    if (relation.blockedByViewer || relation.blocksViewer) return 'blocked';
    if (!relation.areFriends) return 'unfriended';
    try {
      await this.moderation.assertMutationAllowed(senderId, 'messaging');
      await this.moderation.assertMutationAllowed(recipientId, 'messaging');
    } catch {
      return 'restricted';
    }
    return null;
  }

  private async toConversation(
    userId: string,
    row: ConversationRow,
    reason?: 'unfriended' | 'blocked' | 'restricted' | 'unavailable' | null,
  ): Promise<DmConversation> {
    const cannotSendReason = row.event_public_id
      ? await this.eventConversationCannotSendReason(row.public_id, userId, row.peer_user_id)
      : reason === undefined
        ? await this.sendBlockReason(userId, row.peer_user_id)
        : reason;
    return {
      publicId: row.public_id,
      ...(row.event_public_id
        ? { context: { type: 'event' as const, eventId: row.event_public_id } }
        : {}),
      peer: {
        username: row.peer_username,
        displayName: row.peer_hide_last_name
          ? row.peer_first_name
          : `${row.peer_first_name} ${row.peer_last_name}`,
        avatar: {
          kind: 'placeholder',
          initials:
            `${row.peer_first_name.charAt(0)}${row.peer_last_name.charAt(0)}`.toLocaleUpperCase(
              'tr-TR',
            ),
          avatarKey: null,
          avatarUrl: avatarUrl(row.peer_user_id, row.peer_avatar_key),
        },
      },
      lastMessagePreview: row.last_message_preview,
      lastMessageAt: row.last_message_at ? iso(row.last_message_at) : null,
      unreadCount: Number(row.unread_count ?? 0),
      canSend: cannotSendReason === null,
      cannotSendReason,
      createdAt: iso(row.created_at),
    };
  }

  private async eventConversationCannotSendReason(
    conversationPublicId: string,
    userId: string,
    peerUserId: string,
  ): Promise<'blocked' | 'restricted' | 'unavailable' | null> {
    const event = await this.eventConversationForSend(conversationPublicId);
    if (
      !event ||
      !canSendEventChatMessage({
        event: {
          organizerType: event.organizer_type,
          organizerUserId: event.organizer_user_id,
          endsAt: event.ends_at,
        },
        actorUserId: userId,
        peerUserId,
        participantUserId: event.participant_user_id,
        participationStatus: event.participation_status,
        now: new Date(),
      })
    ) {
      return 'unavailable';
    }
    return this.eventCommunicationBlockReason(userId, peerUserId);
  }
}

function toMessage(row: MessageRow, viewerId: string): DmMessage {
  return {
    publicId: row.public_id,
    senderUsername: row.sender_username,
    body: row.body,
    mine: row.sender_user_id === viewerId,
    createdAt: iso(row.created_at),
    readAt: row.read_at ? iso(row.read_at) : null,
  };
}

function encodeMessageCursor(row: { created_at: Date | string; public_id: string }): string {
  return Buffer.from(
    JSON.stringify({
      v: CURSOR_VERSION,
      createdAt: typeof row.created_at === 'string' ? row.created_at : iso(row.created_at),
      publicId: row.public_id,
    }),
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
    if (
      parsed.v !== CURSOR_VERSION ||
      !parsed.createdAt ||
      !parsed.publicId ||
      typeof parsed.createdAt !== 'string' ||
      typeof parsed.publicId !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}(?:\d{3})?Z$/.test(parsed.createdAt) ||
      !Number.isFinite(Date.parse(parsed.createdAt)) ||
      new Date(parsed.createdAt).toISOString().slice(0, 23) !== parsed.createdAt.slice(0, 23) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parsed.publicId)
    )
      return null;
    return { createdAt: parsed.createdAt, publicId: parsed.publicId };
  } catch {
    return null;
  }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function dmNotFound(): HttpException {
  return dmError('DM_NOT_FOUND', HttpStatus.NOT_FOUND, 'Conversation not found');
}

function dmError(code: string, status: HttpStatus, message: string): HttpException {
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
