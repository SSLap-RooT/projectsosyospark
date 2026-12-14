import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ClosureDecision, ClosureRequest, EvidenceRequest } from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import { PasswordService } from '../auth/password.service.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { createHash } from 'node:crypto';

type Transaction = TransactionSql;
const iso = (v: Date | string) => new Date(v).toISOString();
type ClosureRow = {
  id: string;
  status: string;
  requested_at: Date;
  reply_due_at: Date;
  rejection_reason: string | null;
  erase_at: Date | null;
};
function status(row: ClosureRow) {
  return {
    id: row.id,
    status: row.status,
    requestedAt: iso(row.requested_at),
    replyDueAt: iso(row.reply_due_at),
    rejectionReason: row.rejection_reason,
    eraseAt: row.erase_at ? iso(row.erase_at) : null,
  };
}
@Injectable()
export class AccountControlsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: DatabaseClient,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}
  private async admin(actor: string) {
    const scope = await this.locations.buildViewerScope(actor);
    if (scope.platformRole !== 'super_admin') throw new ForbiddenException();
  }
  private async password(userId: string, password: string) {
    await this.limits.assertUserAction(userId, 'account.confirm_identity', 5, 300);
    const [user] = await this.db
      .sql`select a.password_hash from auth_accounts a join users u on u.id=a.user_id
      where a.user_id=${userId} and u.status='active' and a.provider='email_password'`;
    if (
      !user?.password_hash ||
      !(await this.passwords.verifyPassword(user.password_hash, password))
    )
      throw new ForbiddenException();
  }
  private async lockAdmin(sql: Transaction, actor: string) {
    const [admin] =
      await sql`select r.id from platform_role_assignments r join users u on u.id=r.user_id
      where r.user_id=${actor} and r.role='super_admin' and r.active and r.revoked_at is null and u.status='active' for share of r,u`;
    if (!admin) throw new ForbiddenException();
  }
  async current(userId: string) {
    const [row] = await this.db.sql<
      ClosureRow[]
    >`select * from account_closures where user_id=${userId} order by requested_at desc limit 1`;
    return { request: row ? status(row) : null };
  }
  async request(userId: string, input: ClosureRequest) {
    await this.password(userId, input.password);
    return this.db.sql.begin(async (sql) => {
      const [member] =
        await sql`select id from users where id=${userId} and status='active' for update`;
      if (!member) throw new ForbiddenException();
      const [row] = await sql<
        ClosureRow[]
      >`insert into account_closures(user_id,reason,reply_due_at) values(${userId},${input.reason},now()+interval '720 hours')
        on conflict do nothing returning *`;
      if (!row) throw new ConflictException();
      return { request: status(row) };
    });
  }
  async cancel(userId: string, id: string) {
    const [row] = await this.db.sql<
      ClosureRow[]
    >`update account_closures set status='cancelled',reason=null
     where user_id=${userId} and id=${id} and status='pending' returning *`;
    if (!row) throw new ConflictException();
    return { request: status(row) };
  }
  async queue(actor: string) {
    await this.admin(actor);
    const rows = await this.db.sql<
      (ClosureRow & {
        user_id: string;
        username: string;
        preserved_until: Date | null;
        reason: string | null;
      })[]
    >`
      select ac.*,p.username,(select max(expires_at) from account_preservation_orders where user_id=ac.user_id and expires_at>now()) as preserved_until from account_closures ac join user_profiles p on p.user_id=ac.user_id
      where ac.status in ('pending','approved') order by (ac.status='pending') desc, ac.requested_at`;
    return {
      requests: rows.map((r) => ({
        ...status(r),
        preservedUntil: r.preserved_until ? iso(r.preserved_until) : null,
        username: r.username,
        userId: r.user_id,
        reason: r.reason,
      })),
    };
  }
  async decide(actor: string, id: string, decision: ClosureDecision) {
    const approve = decision.decision === 'approve';
    await this.admin(actor);
    return this.db.sql.begin(async (sql) => {
      await this.lockAdmin(sql, actor);
      const [request] =
        await sql`select user_id from account_closures where id=${id} and status='pending' for update`;
      if (!request) throw new ConflictException();
      const user = request.user_id as string;
      if (user === actor) throw new ForbiddenException();
      await sql`select id from users where id=${user} for update`;
      if (approve) {
        await sql`update users set status='disabled',updated_at=now() where id=${user}`;
        await sql`update sessions set revoked_at=now(),revoke_reason='account_closed' where user_id=${user} and revoked_at is null`;
        await sql`delete from pending_profile_changes where user_id=${user}`;
        await sql`delete from mobile_push_devices where user_id=${user}`;
        await sql`update user_profiles set passport_share_enabled=false,passport_share_id=null,passport_share_created_at=null,
          friend_list_visibility='private',passport_visibility='private',updated_at=now() where user_id=${user}`;
        await sql`update platform_role_assignments set active=false,revoked_at=now() where user_id=${user} and active`;
      }
      const [row] = await sql<
        ClosureRow[]
      >`update account_closures set decided_at=now(),decided_by=${actor},
        status=${approve ? 'approved' : 'rejected'},erase_at=case when ${approve} then now() end,
        response_reference=${decision.responseReference},recipient_review=${decision.decision === 'approve' ? decision.recipientReview : null},
        rejection_reason=${decision.decision === 'reject' ? decision.rejectionReason : null},reason=null
        where id=${id} returning *`;
      await sql`insert into admin_audit_events(actor_user_id,actor_role,action,target_type,target_public_id,metadata)
        values(${actor},'super_admin',${approve ? 'account.closure_approved' : 'account.closure_rejected'},'user',${user},jsonb_build_object('requestId',${id}::uuid,'responseReference',${decision.responseReference}::text))`;
      return { request: status(row!) };
    });
  }
  async preserve(
    actor: string,
    userId: string,
    input: { password: string; caseNumber: string; until: string; legalBasis: string },
  ) {
    await this.admin(actor);
    await this.password(actor, input.password);
    const until = new Date(input.until + 'T21:00:00.000Z');
    if (until.getTime() <= Date.now()) throw new BadRequestException();
    return this.db.sql.begin(async (sql) => {
      await this.lockAdmin(sql, actor);
      const [user] = await sql`select id from users where id=${userId} for update`;
      if (!user) throw new NotFoundException();
      const [gone] =
        await sql`select id from account_closures where user_id=${userId} and status='erased'`;
      if (gone) throw new ConflictException();
      await sql`insert into account_preservation_orders(user_id,actor_id,case_number,expires_at,legal_basis)
        values(${userId},${actor},${input.caseNumber},${until.toISOString()},${input.legalBasis})`;
      await sql`insert into admin_audit_events(actor_user_id,actor_role,action,target_type,target_public_id,metadata)
        values(${actor},'super_admin','account.preservation','user',${userId},${JSON.stringify({ caseNumber: input.caseNumber, until: input.until })}::jsonb)`;
      return { ok: true };
    });
  }
  async evidence(actor: string, userId: string, input: EvidenceRequest) {
    await this.admin(actor);
    await this.limits.assertUserAction(actor, 'account.evidence', 10, 600);
    await this.password(actor, input.password);
    const start = new Date(input.from + 'T00:00:00+03:00').toISOString(),
      end = new Date(input.through + 'T21:00:00Z').toISOString();
    return this.db.sql.begin(async (sql) => {
      await sql`set transaction isolation level repeatable read`;
      await this.lockAdmin(sql, actor);
      const [account] = await sql`select id from users where id=${userId} for share`;
      if (!account) throw new NotFoundException();
      const [profile] =
        input.scope === 'messages'
          ? []
          : await sql`
        select u.email,u.phone,u.status,u.account_kind,u.created_at,u.last_login_at,u.email_verified_at,
          p.username,p.first_name,p.last_name,p.birth_date,p.bio,pr.name as province,d.name as district
        from users u left join user_profiles p on p.user_id=u.id left join user_locations l on l.user_id=u.id and l.is_active
        left join provinces pr on pr.id=l.province_id left join districts d on d.id=l.district_id where u.id=${userId}`;
      const messages =
        input.scope === 'profile'
          ? undefined
          : await sql`
        select * from (
          select 'direct' as channel,c.public_id as conversation_id,m.public_id as message_id,m.sender_user_id,
            case when m.sender_user_id=c.user_low_id then c.user_high_id else c.user_low_id end as recipient_user_id,
            m.created_at,m.deleted_at,m.body from dm_messages m join dm_conversations c on c.id=m.conversation_id
            where ${userId} in(c.user_low_id,c.user_high_id) and m.created_at>=${start} and m.created_at<${end}
            and not exists (select 1 from account_closures ac where ac.user_id=m.sender_user_id and ac.status='erased')
          union all select i.channel,i.conversation_id,i.message_id,i.sender_user_id,i.recipient_user_id,i.created_at,i.deleted_at,i.body
            from account_preserved_inbox i where i.recipient_user_id=${userId} and i.created_at>=${start} and i.created_at<${end}
              and exists(select 1 from account_preservation_orders h where h.user_id=i.recipient_user_id and h.expires_at>now())
          union all select 'showcase',c.public_id,m.public_id,m.sender_user_id,
            case when m.sender_user_id=c.buyer_user_id then c.seller_user_id else c.buyer_user_id end,
            m.created_at,null,m.body from showcase_messages m join showcase_conversations c on c.id=m.conversation_id
            where ${userId} in(c.buyer_user_id,c.seller_user_id) and m.created_at>=${start} and m.created_at<${end}
          union all select 'group',c.public_id,m.public_id,m.sender_user_id,null,m.created_at,m.deleted_at,m.body
            from group_channel_messages m join group_channels c on c.id=m.channel_id
            where m.sender_user_id=${userId} and m.created_at>=${start} and m.created_at<${end}
        ) messages order by created_at,message_id limit 10001`;
      if (messages && messages.length > 10000)
        throw new BadRequestException('SHORTER_RANGE_REQUIRED');
      const info = {
        caseNumber: input.caseNumber,
        scope: input.scope,
        startInclusive: start,
        endExclusive: end,
        userId,
        generatedAt: new Date().toISOString(),
        messageCount: messages?.length ?? 0,
      };
      const bytes = Buffer.from(JSON.stringify({ ...info, profile, messages }, null, 2));
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      await sql`insert into admin_audit_events(actor_user_id,actor_role,action,target_type,target_public_id,metadata)
        values(${actor},'super_admin','account.evidence_export','user',${userId},${JSON.stringify({ ...info, sha256 })}::jsonb)`;
      return { bytes, sha256 };
    });
  }
}
