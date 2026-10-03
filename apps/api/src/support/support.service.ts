import { HttpException, Inject, Injectable } from '@nestjs/common';
import {
  contactTicketSchema,
  type BroadcastInput,
  type ContactRequest,
  type ContactTicketsQuery,
  type ContactReplyInput,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import { DATABASE_CLIENT } from '../tokens.js';

@Injectable()
export class SupportService {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async contact(userId: string, input: ContactRequest) {
    const [ticket] = await this.database.sql`
      insert into contact_tickets(user_id, topic, subject, body)
      values (${userId}, ${input.topic}, ${input.subject}, ${input.body})
      returning public_id as "publicId"
    `;
    return ticket;
  }

  async tickets(userId: string, query: ContactTicketsQuery = { limit: 20 }, admin = true) {
    if (admin) await requireSuperAdmin(this.database, userId);
    const rows = await this.database.sql`
      select t.public_id as "publicId", t.topic, t.subject, t.body, t.resolved,
        t.created_at as "createdAt", t.updated_at as "updatedAt",
        coalesce(nullif(trim(up.first_name || ' ' || up.last_name), ''), '') as "requesterName"
      from contact_tickets t left join user_profiles up on up.user_id = t.user_id
      where (${admin} or t.user_id = ${userId})
        and (${query.status ?? null}::text is null or t.resolved = ${query.status === 'resolved'})
        and (${query.cursor ?? null}::uuid is null or (t.created_at, t.public_id) < (
          select c.created_at, c.public_id from contact_tickets c where c.public_id = ${query.cursor ?? null}::uuid
            and (${admin} or c.user_id = ${userId})
        ))
      order by t.created_at desc, t.public_id desc limit ${query.limit + 1}
    `;
    return {
      tickets: rows.slice(0, query.limit).map(ticketDto),
      nextCursor: rows.length > query.limit ? rows[query.limit - 1]!.publicId : null,
    };
  }

  async thread(userId: string, publicId: string, admin = false) {
    if (admin) await requireSuperAdmin(this.database, userId);
    const [row] = await this.database.sql`
      select t.public_id as "publicId", t.topic, t.subject, t.body, t.resolved,
        t.created_at as "createdAt", t.updated_at as "updatedAt",
        coalesce(nullif(trim(up.first_name || ' ' || up.last_name), ''), '') as "requesterName"
      from contact_tickets t left join user_profiles up on up.user_id = t.user_id
      where t.public_id = ${publicId} and (${admin} or t.user_id = ${userId})
    `;
    if (!row) throw new HttpException({ code: 'CONTACT_NOT_FOUND' }, 404);
    const replies = await this.database.sql`
      select public_id as "publicId", body, from_admin as "fromAdmin", created_at
      from contact_ticket_replies where ticket_public_id = ${publicId}
      order by created_at, public_id
    `;
    return {
      ticket: ticketDto(row),
      replies: replies.map(({ created_at, ...reply }) => ({
        ...reply,
        createdAt: new Date(created_at).toISOString(),
      })),
    };
  }

  async reply(userId: string, publicId: string, input: ContactReplyInput, admin = false) {
    if (admin) await requireSuperAdmin(this.database, userId);
    await this.database.sql.begin(async (sql) => {
      // Serialize the attempt before the ticket lock, including retries against a different ticket.
      await sql`select pg_advisory_xact_lock(hashtextextended(${`contact-reply:${userId}:${input.idempotencyKey}`}, 0))`;
      const [ticket] = await sql`select user_id, subject, resolved from contact_tickets
        where public_id = ${publicId} and (${admin} or user_id = ${userId}) for update`;
      if (!ticket) throw new HttpException({ code: 'CONTACT_NOT_FOUND' }, 404);
      const [existing] =
        await sql`select ticket_public_id, body, from_admin from contact_ticket_replies
        where author_user_id = ${userId} and idempotency_key = ${input.idempotencyKey}`;
      if (existing) {
        if (
          existing.ticket_public_id !== publicId ||
          existing.body !== input.body ||
          existing.from_admin !== admin
        )
          throw new HttpException({ code: 'IDEMPOTENCY_CONFLICT' }, 409);
        return;
      }
      if (ticket.resolved) throw new HttpException({ code: 'CONTACT_CLOSED' }, 409);
      const [reply] =
        await sql`insert into contact_ticket_replies(ticket_public_id, author_user_id, from_admin, body, idempotency_key)
        values (${publicId}, ${userId}, ${admin}, ${input.body}, ${input.idempotencyKey}) returning public_id`;
      await sql`update contact_tickets set updated_at = now() where public_id = ${publicId}`;
      if (admin) {
        await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (${userId}, 'contact.reply', 'contact_ticket', ${publicId}, '{}'::jsonb, ${auditScopeColumns(sql, userId)})`;
        const [message] =
          await sql`insert into system_messages(recipient_user_id, template_key, subject, body, sender_label, entity_type, entity_public_id, cta_label, cta_path)
          values (${ticket.user_id}, 'custom', ${ticket.subject}, ${input.body}, 'SosyoSpark', 'contact_ticket', ${publicId}, 'Talebi görüntüle', ${`/yardim?ticket=${publicId}#tickets`}) returning public_id`;
        await sql`insert into notifications(recipient_user_id, actor_user_id, type, entity_type, entity_public_id, title_key, message_key, metadata_json, dedupe_key)
          values (${ticket.user_id}, ${userId}, 'system_message', 'system_message', ${message!.public_id},
            'notifications.system_message.title', 'notifications.system_message.message', '{}'::jsonb, ${`contact-reply:${reply!.public_id}`})`;
      }
    });
    return { ok: true };
  }

  async resolve(userId: string, publicId: string, resolved: boolean) {
    await requireSuperAdmin(this.database, userId);
    await this.database.sql.begin(async (sql) => {
      const [row] =
        await sql`update contact_tickets set resolved = ${resolved}, updated_at = now() where public_id = ${publicId} returning public_id`;
      if (!row) throw new HttpException({ code: 'CONTACT_NOT_FOUND' }, 404);
      await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${userId}, 'contact.resolve', 'contact_ticket', ${publicId}, ${JSON.stringify({ resolved })}::jsonb, ${auditScopeColumns(sql, userId)})`;
    });
    return { ok: true };
  }

  async broadcasts(userId: string) {
    await requireSuperAdmin(this.database, userId);
    const rows = await this.database.sql`
      select public_id as "publicId", subject, body, recipient_count as "recipientCount", created_at
      from system_message_broadcasts order by created_at desc limit 50
    `;
    const [count] = await this.database
      .sql`select count(*)::int as count from users where status = 'active'`;
    return {
      broadcasts: rows.map(({ created_at, ...row }) => ({
        ...row,
        createdAt: new Date(created_at).toISOString(),
      })),
      audienceCount: count!.count,
    };
  }

  async broadcast(userId: string, input: BroadcastInput) {
    await requireSuperAdmin(this.database, userId);
    // One set-based transaction: history, inboxes and notifications either all commit or none do.
    // Serialize broadcasts, including different admins: locking an actor row would
    // deadlock with the recipient foreign-key checks of another admin's broadcast.
    return this.database.sql.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtextextended('system-message-broadcast', 0))`;
      const [existing] = await sql`
        select public_id as "publicId", subject, body, recipient_count as "recipientCount", created_at
        from system_message_broadcasts where actor_user_id = ${userId} and idempotency_key = ${input.idempotencyKey}
      `;
      if (existing) {
        if (existing.subject !== input.subject || existing.body !== input.body)
          throw new HttpException({ code: 'IDEMPOTENCY_CONFLICT' }, 409);
        const { created_at, ...row } = existing;
        return { ...row, createdAt: new Date(created_at).toISOString() };
      }
      const [broadcast] = await sql`
        insert into system_message_broadcasts(actor_user_id, idempotency_key, subject, body)
        values (${userId}, ${input.idempotencyKey}, ${input.subject}, ${input.body}) returning public_id, created_at
      `;
      const [count] = await sql`
        with messages as (
          insert into system_messages(recipient_user_id, template_key, subject, body, sender_label, entity_type, entity_public_id)
          select id, 'custom', ${input.subject}, ${input.body}, 'SosyoSpark', 'system_broadcast', ${broadcast!.public_id}
          from users where status = 'active'
          returning recipient_user_id, public_id
        ), sent as (
          insert into notifications(recipient_user_id, actor_user_id, type, entity_type, entity_public_id, title_key, message_key, metadata_json, dedupe_key)
          select recipient_user_id, ${userId}, 'system_message', 'system_message', public_id,
            'notifications.system_message.title', 'notifications.system_message.message', '{}'::jsonb, 'system-message:' || public_id::text
          from messages returning public_id
        ) select count(*)::int as count from sent
      `;
      await sql`update system_message_broadcasts set recipient_count = ${count!.count} where public_id = ${broadcast!.public_id}`;
      await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${userId}, 'system_message.broadcast', 'system_broadcast', ${broadcast!.public_id}, ${JSON.stringify({ recipientCount: count!.count })}::jsonb, ${auditScopeColumns(sql, userId)})`;
      return {
        publicId: broadcast!.public_id,
        subject: input.subject,
        body: input.body,
        recipientCount: count!.count,
        createdAt: new Date(broadcast!.created_at).toISOString(),
      };
    });
  }
}

function ticketDto(row: Record<string, unknown>) {
  return contactTicketSchema.parse({
    ...row,
    createdAt: new Date(row.createdAt as Date).toISOString(),
    updatedAt: new Date(row.updatedAt as Date).toISOString(),
  });
}
