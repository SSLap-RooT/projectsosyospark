import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  CreateShowcaseConversationRequest,
  SendShowcaseMessageRequest,
  ShowcaseConversation,
  ShowcaseConversationsResponse,
  ShowcaseMessage,
  ShowcaseMessagesResponse,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { avatarUrl } from '../auth/avatar-url.js';
import { ChatSafetyService } from '../chat-safety/chat-safety.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { showcaseError } from './showcase.service.js';

interface ConversationRow {
  id: string;
  public_id: string;
  item_id: string;
  item_public_id: string;
  item_title: string;
  item_price_kurus: string;
  item_status: 'draft' | 'active' | 'reserved' | 'sold' | 'archived' | 'removed';
  item_cover_image_id: string | null;
  buyer_user_id: string;
  buyer_username: string;
  buyer_display_name: string;
  buyer_avatar_key: string | null;
  seller_user_id: string;
  seller_username: string;
  seller_display_name: string;
  seller_avatar_key: string | null;
  last_message_at: Date | string | null;
  last_message_preview: string | null;
  created_at: Date | string;
  unread_count?: number | string;
}

interface MessageRow {
  id: string;
  public_id: string;
  conversation_id: string;
  sender_user_id: string;
  sender_username: string;
  sender_display_name: string;
  sender_avatar_key: string | null;
  body: string;
  created_at: Date | string;
}

@Injectable()
export class ShowcaseConversationService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ChatSafetyService) private readonly chatSafety: ChatSafetyService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  private async assertMemberAccount(userId: string): Promise<void> {
    const [user] = await this.database.sql<{ account_kind: string }[]>`
      select account_kind from users where id = ${userId} limit 1
    `;
    if (!user || user.account_kind !== 'member') {
      throw showcaseError(
        'SHOWCASE_MEMBER_ONLY',
        HttpStatus.FORBIDDEN,
        'Showcase is only available for member accounts',
      );
    }
  }

  async createOrGetConversation(
    scope: ViewerScope,
    input: CreateShowcaseConversationRequest,
  ): Promise<{ conversation: ShowcaseConversation }> {
    await this.assertMemberAccount(scope.userId);
    await this.moderation.assertMutationAllowed(scope.userId, 'messaging');

    // Item check
    const [item] = await this.database.sql<
      { id: string; owner_user_id: string; status: string; public_id: string }[]
    >`
      select id, owner_user_id, status, public_id
      from showcase_items
      where public_id = ${input.itemPublicId}
      limit 1
    `;

    if (!item) {
      throw showcaseError('SHOWCASE_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    const sellerUserId = item.owner_user_id;

    if (sellerUserId === scope.userId) {
      throw showcaseError(
        'SHOWCASE_CANNOT_MESSAGE_SELF',
        HttpStatus.BAD_REQUEST,
        'Cannot message yourself',
      );
    }

    // New conversation can ONLY be opened if item is active
    if (item.status !== 'active') {
      throw showcaseError(
        'SHOWCASE_CONVERSATION_CLOSED',
        HttpStatus.BAD_REQUEST,
        'New conversation can only be started on active showcase items',
      );
    }

    // Check blocks
    const [block] = await this.database.sql<{ blocker_user_id: string }[]>`
      select blocker_user_id from user_blocks
      where (blocker_user_id = ${scope.userId} and blocked_user_id = ${sellerUserId})
         or (blocker_user_id = ${sellerUserId} and blocked_user_id = ${scope.userId})
      limit 1
    `;
    if (block) {
      throw showcaseError('SHOWCASE_BLOCKED', HttpStatus.FORBIDDEN, 'User is blocked');
    }

    // Chat safety on initial message
    await this.chatSafety.assertSendable(scope.userId, input.initialMessage);

    const convPublicId = await this.database.sql.begin(async (sql) => {
      // Find or create conversation
      const [existing] = await sql<{ id: string; public_id: string }[]>`
        select id, public_id from showcase_conversations
        where item_id = ${item.id} and buyer_user_id = ${scope.userId}
        limit 1
      `;

      let convId = existing?.id;
      let pId = existing?.public_id;

      if (!convId) {
        const [created] = await sql<{ id: string; public_id: string }[]>`
          insert into showcase_conversations (item_id, buyer_user_id, seller_user_id)
          values (${item.id}, ${scope.userId}, ${sellerUserId})
          returning id, public_id
        `;
        if (!created) {
          throw showcaseError(
            'SHOWCASE_CONVERSATION_CREATE_FAILED',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        convId = created.id;
        pId = created.public_id;
      }

      // Insert message
      await sql`
        insert into showcase_messages (conversation_id, sender_user_id, body)
        values (${convId}, ${scope.userId}, ${input.initialMessage})
      `;

      // Update conversation last_message
      await sql`
        update showcase_conversations set
          last_message_at = now(),
          last_message_preview = left(${input.initialMessage}, 240),
          updated_at = now()
        where id = ${convId}
      `;

      // Mark as read for sender
      await sql`
        insert into showcase_conversation_reads (conversation_id, user_id, last_read_at)
        values (${convId}, ${scope.userId}, now())
        on conflict (conversation_id, user_id)
        do update set last_read_at = now()
      `;

      return pId;
    });

    const conversation = await this.getConversationByPublicId(scope, convPublicId!);
    return { conversation };
  }

  async listConversations(scope: ViewerScope): Promise<ShowcaseConversationsResponse> {
    await this.assertMemberAccount(scope.userId);

    const rows = await this.database.sql<ConversationRow[]>`
      select sc.id, sc.public_id, sc.item_id, si.public_id as item_public_id,
        si.title as item_title, si.price_kurus::text as item_price_kurus,
        si.status as item_status,
        (
          select sii.id from showcase_item_images sii
          where sii.item_id = si.id
          order by sii.sort_order asc limit 1
        ) as item_cover_image_id,
        sc.buyer_user_id, up_b.username as buyer_username,
        coalesce(nullif(btrim(up_b.first_name || ' ' || coalesce(up_b.last_name, '')), ''), up_b.username) as buyer_display_name,
        up_b.avatar_key as buyer_avatar_key,
        sc.seller_user_id, up_s.username as seller_username,
        coalesce(nullif(btrim(up_s.first_name || ' ' || coalesce(up_s.last_name, '')), ''), up_s.username) as seller_display_name,
        up_s.avatar_key as seller_avatar_key,
        sc.last_message_at, sc.last_message_preview, sc.created_at,
        (
          select count(*)::int from showcase_messages sm
          where sm.conversation_id = sc.id
            and sm.sender_user_id <> ${scope.userId}
            and sm.created_at > coalesce(
              (select scr.last_read_at from showcase_conversation_reads scr
               where scr.conversation_id = sc.id and scr.user_id = ${scope.userId}),
              '1970-01-01'::timestamptz
            )
        ) as unread_count
      from showcase_conversations sc
      join showcase_items si on si.id = sc.item_id
      join user_profiles up_b on up_b.user_id = sc.buyer_user_id
      join user_profiles up_s on up_s.user_id = sc.seller_user_id
      where (sc.buyer_user_id = ${scope.userId} or sc.seller_user_id = ${scope.userId})
        and si.status <> 'removed'
      order by sc.last_message_at desc nulls last, sc.created_at desc
    `;

    return {
      conversations: rows.map((r) => this.mapConversation(r, scope.userId)),
    };
  }

  async getConversationMessages(
    scope: ViewerScope,
    conversationPublicId: string,
  ): Promise<ShowcaseMessagesResponse> {
    await this.assertMemberAccount(scope.userId);

    const conversation = await this.getConversationByPublicId(scope, conversationPublicId);

    // Mark as read
    await this.database.sql`
      insert into showcase_conversation_reads (conversation_id, user_id, last_read_at)
      select id, ${scope.userId}, now()
      from showcase_conversations
      where public_id = ${conversationPublicId}
      on conflict (conversation_id, user_id)
      do update set last_read_at = now()
    `;

    const messageRows = await this.database.sql<MessageRow[]>`
      select sm.id, sm.public_id, sm.conversation_id, sm.sender_user_id,
        up.username as sender_username,
        coalesce(nullif(btrim(up.first_name || ' ' || coalesce(up.last_name, '')), ''), up.username) as sender_display_name,
        up.avatar_key as sender_avatar_key,
        sm.body, sm.created_at
      from showcase_messages sm
      join showcase_conversations sc on sc.id = sm.conversation_id
      join user_profiles up on up.user_id = sm.sender_user_id
      where sc.public_id = ${conversationPublicId}
      order by sm.created_at asc, sm.id asc
    `;

    // Rule 2: active & reserved can send messages in existing conversations
    const canSendMessages =
      conversation.item.status === 'active' || conversation.item.status === 'reserved';

    return {
      messages: messageRows.map((m) => ({
        publicId: m.public_id,
        senderUserId: m.sender_user_id,
        senderUsername: m.sender_username,
        senderDisplayName: m.sender_display_name,
        senderAvatarUrl: avatarUrl(m.sender_user_id, m.sender_avatar_key),
        body: m.body,
        isMine: m.sender_user_id === scope.userId,
        createdAt: iso(m.created_at),
      })),
      conversation,
      canSendMessages,
    };
  }

  async sendMessage(
    scope: ViewerScope,
    conversationPublicId: string,
    input: SendShowcaseMessageRequest,
  ): Promise<ShowcaseMessage> {
    await this.assertMemberAccount(scope.userId);
    await this.moderation.assertMutationAllowed(scope.userId, 'messaging');

    const [conv] = await this.database.sql<
      {
        id: string;
        item_id: string;
        buyer_user_id: string;
        seller_user_id: string;
        item_status: string;
      }[]
    >`
      select sc.id, sc.item_id, sc.buyer_user_id, sc.seller_user_id, si.status as item_status
      from showcase_conversations sc
      join showcase_items si on si.id = sc.item_id
      where sc.public_id = ${conversationPublicId}
        and (sc.buyer_user_id = ${scope.userId} or sc.seller_user_id = ${scope.userId})
      limit 1
    `;

    if (!conv) {
      throw showcaseError('SHOWCASE_CONVERSATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (
      conv.item_status === 'sold' ||
      conv.item_status === 'archived' ||
      conv.item_status === 'removed'
    ) {
      throw showcaseError(
        'SHOWCASE_CONVERSATION_CLOSED',
        HttpStatus.BAD_REQUEST,
        'Cannot send messages on closed or sold items',
      );
    }

    const recipientUserId =
      conv.buyer_user_id === scope.userId ? conv.seller_user_id : conv.buyer_user_id;

    // Check blocks
    const [block] = await this.database.sql<{ blocker_user_id: string }[]>`
      select blocker_user_id from user_blocks
      where (blocker_user_id = ${scope.userId} and blocked_user_id = ${recipientUserId})
         or (blocker_user_id = ${recipientUserId} and blocked_user_id = ${scope.userId})
      limit 1
    `;
    if (block) {
      throw showcaseError('SHOWCASE_BLOCKED', HttpStatus.FORBIDDEN);
    }

    // Chat safety inspection & cooldown
    await this.chatSafety.assertSendable(scope.userId, input.body);

    const [msg] = await this.database.sql.begin(async (sql) => {
      const [inserted] = await sql<MessageRow[]>`
        insert into showcase_messages (conversation_id, sender_user_id, body)
        values (${conv.id}, ${scope.userId}, ${input.body})
        returning id, public_id, conversation_id, sender_user_id, body, created_at
      `;

      await sql`
        update showcase_conversations set
          last_message_at = now(),
          last_message_preview = left(${input.body}, 240),
          updated_at = now()
        where id = ${conv.id}
      `;

      await sql`
        insert into showcase_conversation_reads (conversation_id, user_id, last_read_at)
        values (${conv.id}, ${scope.userId}, now())
        on conflict (conversation_id, user_id)
        do update set last_read_at = now()
      `;

      return [inserted];
    });

    if (!msg) {
      throw showcaseError('SHOWCASE_MESSAGE_SEND_FAILED', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    const [senderProfile] = await this.database.sql<
      {
        username: string;
        first_name: string;
        last_name: string | null;
        avatar_key: string | null;
      }[]
    >`
      select username, first_name, last_name, avatar_key
      from user_profiles where user_id = ${scope.userId} limit 1
    `;

    const displayName = senderProfile
      ? [senderProfile.first_name, senderProfile.last_name].filter(Boolean).join(' ') ||
        senderProfile.username
      : 'User';

    return {
      publicId: msg.public_id,
      senderUserId: scope.userId,
      senderUsername: senderProfile?.username ?? 'user',
      senderDisplayName: displayName,
      senderAvatarUrl: avatarUrl(scope.userId, senderProfile?.avatar_key),
      body: msg.body,
      isMine: true,
      createdAt: iso(msg.created_at),
    };
  }

  async markRead(scope: ViewerScope, conversationPublicId: string): Promise<{ ok: true }> {
    await this.database.sql`
      insert into showcase_conversation_reads (conversation_id, user_id, last_read_at)
      select id, ${scope.userId}, now()
      from showcase_conversations
      where public_id = ${conversationPublicId}
        and (buyer_user_id = ${scope.userId} or seller_user_id = ${scope.userId})
      on conflict (conversation_id, user_id)
      do update set last_read_at = now()
    `;

    return { ok: true };
  }

  private async getConversationByPublicId(
    scope: ViewerScope,
    publicId: string,
  ): Promise<ShowcaseConversation> {
    const [row] = await this.database.sql<ConversationRow[]>`
      select sc.id, sc.public_id, sc.item_id, si.public_id as item_public_id,
        si.title as item_title, si.price_kurus::text as item_price_kurus,
        si.status as item_status,
        (
          select sii.id from showcase_item_images sii
          where sii.item_id = si.id
          order by sii.sort_order asc limit 1
        ) as item_cover_image_id,
        sc.buyer_user_id, up_b.username as buyer_username,
        coalesce(nullif(btrim(up_b.first_name || ' ' || coalesce(up_b.last_name, '')), ''), up_b.username) as buyer_display_name,
        up_b.avatar_key as buyer_avatar_key,
        sc.seller_user_id, up_s.username as seller_username,
        coalesce(nullif(btrim(up_s.first_name || ' ' || coalesce(up_s.last_name, '')), ''), up_s.username) as seller_display_name,
        up_s.avatar_key as seller_avatar_key,
        sc.last_message_at, sc.last_message_preview, sc.created_at,
        (
          select count(*)::int from showcase_messages sm
          where sm.conversation_id = sc.id
            and sm.sender_user_id <> ${scope.userId}
            and sm.created_at > coalesce(
              (select scr.last_read_at from showcase_conversation_reads scr
               where scr.conversation_id = sc.id and scr.user_id = ${scope.userId}),
              '1970-01-01'::timestamptz
            )
        ) as unread_count
      from showcase_conversations sc
      join showcase_items si on si.id = sc.item_id
      join user_profiles up_b on up_b.user_id = sc.buyer_user_id
      join user_profiles up_s on up_s.user_id = sc.seller_user_id
      where sc.public_id = ${publicId}
        and (sc.buyer_user_id = ${scope.userId} or sc.seller_user_id = ${scope.userId})
      limit 1
    `;

    if (!row) {
      throw showcaseError('SHOWCASE_CONVERSATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    return this.mapConversation(row, scope.userId);
  }

  private mapConversation(row: ConversationRow, currentUserId: string): ShowcaseConversation {
    const isSeller = row.seller_user_id === currentUserId;
    const otherUserId = isSeller ? row.buyer_user_id : row.seller_user_id;
    const otherUsername = isSeller ? row.buyer_username : row.seller_username;
    const otherDisplayName = isSeller ? row.buyer_display_name : row.seller_display_name;
    const otherAvatarKey = isSeller ? row.buyer_avatar_key : row.seller_avatar_key;

    return {
      publicId: row.public_id,
      item: {
        publicId: row.item_public_id,
        title: row.item_title,
        priceKurus: row.item_price_kurus,
        status: row.item_status,
        coverImageUrl: row.item_cover_image_id
          ? `/api/v1/showcase/items/${row.item_public_id}/images/${row.item_cover_image_id}`
          : null,
      },
      otherUser: {
        userId: otherUserId,
        username: otherUsername,
        displayName: otherDisplayName,
        avatarUrl: avatarUrl(otherUserId, otherAvatarKey),
      },
      isSeller,
      lastMessageAt: row.last_message_at ? iso(row.last_message_at) : null,
      lastMessagePreview: row.last_message_preview,
      unreadCount: Number(row.unread_count ?? 0),
      createdAt: iso(row.created_at),
    };
  }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
