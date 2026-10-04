import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  SystemMessage,
  SystemMessageTemplateKey,
  SystemMessagesQuery,
} from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

type MessageRow = {
  public_id: string;
  template_key: string;
  subject: string;
  body: string;
  sender_label: string;
  entity_type: string | null;
  entity_public_id: string | null;
  cta_label: string | null;
  cta_path: string | null;
  read_at: Date | string | null;
  archived_at: Date | string | null;
  created_at: Date | string;
};

export interface CreateSystemMessageInput {
  recipientUserId: string;
  templateKey: SystemMessageTemplateKey;
  subject: string;
  body: string;
  senderLabel?: string;
  entityType?: string | null;
  entityPublicId?: string | null;
  ctaLabel?: string | null;
  ctaPath?: string | null;
  metadata?: Record<string, unknown>;
  actorUserId?: string | null;
}

@Injectable()
export class SystemMessagesService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  async create(input: CreateSystemMessageInput): Promise<string> {
    const created = await this.database.sql.begin((sql) =>
      createSystemMessageInTransaction(sql, input),
    );
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: input.recipientUserId,
      type: 'notification.created',
      payload: {
        publicId: created.notificationPublicId,
        unreadCount: created.unreadCount,
      },
    });
    return created.messagePublicId;
  }

  async list(userId: string, query: SystemMessagesQuery) {
    await this.expireNothing();
    const archived = query.archived === true;
    const rows = await this.database.sql<MessageRow[]>`
      select public_id, template_key, subject, body, sender_label, entity_type,
        entity_public_id, cta_label, cta_path, read_at, archived_at, created_at
      from system_messages
      where recipient_user_id = ${userId}
        and (${archived} = true and archived_at is not null
          or ${archived} = false and archived_at is null)
        and (${query.unread === true} = false or read_at is null)
        and (${query.cursor ?? null}::uuid is null or (created_at, public_id) < (
          select cursor_message.created_at, cursor_message.public_id from system_messages cursor_message
          where cursor_message.public_id = ${query.cursor ?? null}::uuid
            and cursor_message.recipient_user_id = ${userId}
        ))
      order by created_at desc, public_id desc
      limit ${query.limit + 1}
    `;
    const page = rows.slice(0, query.limit);
    return {
      messages: page.map(toMessage),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.public_id ?? null) : null,
      unreadCount: await this.unreadCount(userId),
    };
  }

  async get(userId: string, publicId: string) {
    const row = (
      await this.database.sql<MessageRow[]>`
        select public_id, template_key, subject, body, sender_label, entity_type,
          entity_public_id, cta_label, cta_path, read_at, archived_at, created_at
        from system_messages
        where recipient_user_id = ${userId} and public_id = ${publicId}
        limit 1
      `
    )[0];
    if (!row) throw messageError('SYSTEM_MESSAGE_NOT_FOUND', 'Message not found', 404);
    return { message: toMessage(row) };
  }

  async markRead(userId: string, publicId: string) {
    await this.database.sql.begin(async (sql) => {
      const updated = await sql<{ public_id: string }[]>`
        update system_messages
        set read_at = coalesce(read_at, now())
        where recipient_user_id = ${userId} and public_id = ${publicId}
        returning public_id
      `;
      if (updated.length === 0)
        throw messageError('SYSTEM_MESSAGE_NOT_FOUND', 'Message not found', 404);
      await sql`
        update notifications
        set read_at = now()
        where recipient_user_id = ${userId} and type = 'system_message'
          and entity_type = 'system_message' and entity_public_id = ${publicId}
          and read_at is null
      `;
    });
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: userId,
      type: 'notification.unread_count_invalidated',
      payload: {},
    });
    return { ok: true as const };
  }

  async markAllRead(userId: string) {
    await this.database.sql.begin(async (sql) => {
      await sql`
      update system_messages
      set read_at = now()
      where recipient_user_id = ${userId} and read_at is null and archived_at is null
    `;
      await sql`
      update notifications n set read_at = coalesce(n.read_at, now())
      from system_messages sm
      where n.recipient_user_id = ${userId} and sm.recipient_user_id = ${userId}
        and n.type = 'system_message' and n.entity_type = 'system_message'
        and n.entity_public_id = sm.public_id and sm.read_at is not null
    `;
    });
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: userId,
      type: 'notification.unread_count_invalidated',
      payload: {},
    });
    return { ok: true as const };
  }

  async archive(userId: string, publicId: string) {
    await this.database.sql.begin(async (sql) => {
      const updated = await sql<{ public_id: string }[]>`
      update system_messages
      set archived_at = coalesce(archived_at, now()), read_at = coalesce(read_at, now())
      where recipient_user_id = ${userId} and public_id = ${publicId}
      returning public_id
    `;
      if (updated.length === 0)
        throw messageError('SYSTEM_MESSAGE_NOT_FOUND', 'Message not found', 404);
      await sql`
      update notifications set read_at = coalesce(read_at, now())
      where recipient_user_id = ${userId} and type = 'system_message'
        and entity_type = 'system_message' and entity_public_id = ${publicId}
    `;
    });
    this.realtime.emit({
      channel: 'notification',
      recipientUserId: userId,
      type: 'notification.unread_count_invalidated',
      payload: {},
    });
    return { ok: true as const };
  }

  async unreadCount(userId: string): Promise<number> {
    const row = (
      await this.database.sql<{ count: string }[]>`
        select count(*)::text as count
        from system_messages
        where recipient_user_id = ${userId} and read_at is null and archived_at is null
      `
    )[0];
    return Number(row?.count ?? 0);
  }

  private async expireNothing(): Promise<void> {
    // Inbox rows are durable; no automatic deletion.
  }
}

function toMessage(row: MessageRow): SystemMessage {
  const body = row.body;
  return {
    publicId: row.public_id,
    templateKey: row.template_key as SystemMessage['templateKey'],
    subject: row.subject,
    body,
    preview: body.replace(/\s+/g, ' ').trim().slice(0, 140),
    senderLabel: row.sender_label,
    entityType: row.entity_type,
    entityPublicId: row.entity_public_id,
    ctaLabel: row.cta_label,
    ctaPath: row.cta_path,
    readAt: toIso(row.read_at),
    archivedAt: toIso(row.archived_at),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function sanitizeCtaPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const value = path.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return null;
  return value.slice(0, 300);
}

function messageError(code: string, message: string, status: number): never {
  throw new HttpException({ code, message }, status === 404 ? HttpStatus.NOT_FOUND : status);
}

/** The caller emits realtime only after its encompassing transaction commits. */
export async function createSystemMessageInTransaction(
  sql: TransactionSql,
  input: CreateSystemMessageInput,
) {
  const ctaPath = sanitizeCtaPath(input.ctaPath);
  const [message] = await sql<{ public_id: string }[]>`
        insert into system_messages (
          recipient_user_id, template_key, subject, body, sender_label,
          entity_type, entity_public_id, cta_label, cta_path, metadata_json
        )
        values (
          ${input.recipientUserId}, ${input.templateKey}, ${input.subject}, ${input.body},
          ${input.senderLabel ?? 'SosyoSpark'}, ${input.entityType ?? null},
          ${input.entityPublicId ?? null}, ${input.ctaLabel ?? null}, ${ctaPath},
          ${JSON.stringify(input.metadata ?? {})}::jsonb
        )
        returning public_id
      `;
  if (!message) throw new Error('System message was not created');
  if (input.actorUserId && input.metadata?.source === 'admin') {
    await sql`
          insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (
            ${input.actorUserId}, 'system_message.send', 'user', ${input.recipientUserId},
            ${JSON.stringify({ systemMessagePublicId: message.public_id })}::jsonb,
            ${auditScopeColumns(sql, input.actorUserId)}
          )
        `;
  }
  const [notification] = await sql<{ public_id: string }[]>`
        insert into notifications (
          recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
          title_key, message_key, metadata_json, dedupe_key
        ) values (
          ${input.recipientUserId}, ${input.actorUserId ?? null}, 'system_message',
          'system_message', ${message.public_id}, 'notifications.system_message.title',
          'notifications.system_message.message', '{}'::jsonb,
          ${`system-message:${message.public_id}`}
        )
        returning public_id
      `;
  if (!notification) throw new Error('System message notification was not created');
  const [count] = await sql<{ count: number }[]>`
        select count(*)::int as count from notifications
        where recipient_user_id = ${input.recipientUserId} and read_at is null
      `;
  return {
    messagePublicId: message.public_id,
    notificationPublicId: notification.public_id,
    unreadCount: count?.count ?? 0,
  };
}
