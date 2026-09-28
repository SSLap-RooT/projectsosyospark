import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { BroadcastInput, ContactRequest } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import { DATABASE_CLIENT } from '../tokens.js';

@Injectable()
export class SupportService {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async contact(userId: string, input: ContactRequest) {
    const [ticket] = await this.database.sql`
      insert into contact_tickets(user_id, topic, email, subject, body)
      values (${userId}, ${input.topic}, ${input.email}, ${input.subject}, ${input.body})
      returning public_id as "publicId"
    `;
    return ticket;
  }

  async tickets(userId: string) {
    await requireSuperAdmin(this.database, userId);
    const rows = await this.database.sql`
      select public_id as "publicId", topic, email, subject, body, resolved, created_at
      from contact_tickets order by resolved, created_at desc limit 100
    `;
    return {
      tickets: rows.map(({ created_at, ...row }) => ({
        ...row,
        createdAt: new Date(created_at).toISOString(),
      })),
    };
  }

  async resolve(userId: string, publicId: string, resolved: boolean) {
    await requireSuperAdmin(this.database, userId);
    await this.database.sql.begin(async (sql) => {
      const [row] =
        await sql`update contact_tickets set resolved = ${resolved} where public_id = ${publicId} returning public_id`;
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
