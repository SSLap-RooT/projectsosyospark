import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi, afterAll, beforeAll } from 'vitest';
import { buildDatabaseUrl, loadApiEnv } from '@sosyospark/config';
import { createDatabaseClient, type DatabaseClient } from '@sosyospark/database';
import { closureResponseSchema, closureQueueSchema } from '@sosyospark/contracts';
import { ClosureCleanupService } from './closure-cleanup.service.js';
import { AccountControlsService } from './account-controls.service.js';

describe('account closure and restricted evidence', () => {
  let db: DatabaseClient, service: AccountControlsService;
  const admin = randomUUID(),
    member = randomUUID(),
    other = randomUUID();
  const approval = {
    decision: 'approve' as const,
    responseReference: 'MAIL-01',
    recipientReview: 'NONE',
  };
  const input = { confirmed: true as const, reason: 'privacy' as const, password: 'test-confirm' };
  const evidence = {
    scope: 'profile_and_messages' as const,
    password: input.password,
    caseNumber: 'TEST-123',
    from: '2026-01-01',
    through: '2026-01-01',
  };
  beforeAll(async () => {
    db = createDatabaseClient({ connectionString: buildDatabaseUrl(loadApiEnv(process.env)) });
    for (const id of [member, admin, other]) {
      const email = id + '@example.test',
        nick = 't' + id.replaceAll('-', '').slice(0, 16);
      await db.sql`insert into users(id,email,normalized_email) values(${id},${email},${email})`;
      await db.sql`insert into user_profiles(user_id,username,normalized_username,first_name,last_name,birth_date) values(${id},${nick},${nick},'Test','Member','1990-01-01')`;
      await db.sql`insert into auth_accounts(user_id,provider,provider_account_id,password_hash) values(${id},'email_password',${email},'fixture-hash-not-for-export')`;
    }
    await db.sql`insert into platform_role_assignments(user_id,role,active) values(${admin},'super_admin',true)`;
    service = new AccountControlsService(
      db,
      { verifyPassword: async (_: string, value: string) => value === input.password } as never,
      { assertUserAction: vi.fn() } as never,
      {
        buildViewerScope: async (id: string) => ({
          platformRole: id === admin ? 'super_admin' : 'district_admin',
        }),
      } as never,
    );
  });
  afterAll(async () => {
    await db?.close();
  });
  it('requires proof of identity, scopes exports to the subject and Turkish civil days and audits them', async () => {
    const [chat] =
      await db.sql`insert into dm_conversations(user_low_id,user_high_id) values(least(${member}::uuid,${other}::uuid),greatest(${member}::uuid,${other}::uuid)) returning id`;
    await db.sql`insert into dm_messages(conversation_id,sender_user_id,body,created_at)
   values(${chat!.id},${member},'included','2025-12-31 21:00:00+00'),(${chat!.id},${other},'incoming','2026-01-01 20:59:59+00'),(${chat!.id},${member},'excluded','2026-01-01 21:00:00+00')`;
    await expect(service.evidence(other, member, evidence)).rejects.toMatchObject({ status: 403 });
    await expect(
      service.evidence(admin, member, { ...evidence, password: 'no' }),
    ).rejects.toMatchObject({ status: 403 });
    const { bytes, sha256 } = await service.evidence(admin, member, evidence);
    expect(bytes.toString()).not.toContain('fixture-hash');
    expect(JSON.parse(bytes.toString()).messages.map((v: { body: string }) => v.body)).toEqual([
      'included',
      'incoming',
    ]);
    const [audit] =
      await db.sql`select metadata from admin_audit_events where target_public_id=${member} and action='account.evidence_export'`;
    expect(audit!.metadata).toMatchObject({
      sha256,
      caseNumber: evidence.caseNumber,
      messageCount: 2,
    });
    expect(JSON.stringify(audit!.metadata)).not.toContain('included');
  });
  it('enforces ownership, single pending request, a deadline from receipt, immediate cleanup after approval and documented holds', async () => {
    await expect(service.request(member, { ...input, password: 'bad' })).rejects.toMatchObject({
      status: 403,
    });
    const pending = closureResponseSchema.parse(await service.request(member, input)).request!;
    await expect(service.request(member, input)).rejects.toMatchObject({ status: 409 });
    await expect(service.cancel(other, pending.id)).rejects.toMatchObject({ status: 409 });
    const cleanup = new ClosureCleanupService(db, {} as never);
    // The shared integration database can contain more than one 50-recipient batch.
    // Simulate all ticks for the current stage before advancing the request clock.
    const [audience] = await db.sql<{ reviewers: number; requests: number }[]>`
      select count(distinct r.user_id)::int as reviewers,
        (select count(*)::int from account_closures where status='pending') as requests
      from platform_role_assignments r join users u on u.id=r.user_id
      where r.role='super_admin' and r.active and r.revoked_at is null and u.status='active'
        and r.user_id<>${member}`;
    const { reviewers, requests } = audience!;
    expect(reviewers).toBeGreaterThan(0);
    async function checkStage(stage: 'received' | 'day') {
      const ticks = Math.ceil((reviewers * requests) / 50);
      for (let i = 0; i < ticks; i++) await cleanup.notifyReviewers();
      const alerts = await db.sql`select reviewer from closure_review_alerts
        where closure_id=${pending.id} and stage=${stage}`;
      expect(alerts).toHaveLength(reviewers);
      expect(alerts.some((row) => row.reviewer === admin)).toBe(true);
      await cleanup.notifyReviewers();
    }
    await checkStage('received');
    await db.sql`update account_closures set requested_at=now()-interval '29 days',reply_due_at=now()+interval '1 day' where id=${pending.id}`;
    await checkStage('day');
    const alerts =
      await db.sql`select stage from closure_review_alerts where closure_id=${pending.id} and reviewer=${admin} order by stage`;
    expect(alerts.map((a) => a.stage)).toEqual(['day', 'received']);
    const messages =
      await db.sql`select subject from system_messages where recipient_user_id=${admin}
      and subject in ('Yeni hesap kapatma talebi', 'Başvuru süresinin bitmesine en fazla 24 saat kaldı')`;
    expect(messages).toHaveLength(2);
    await service.cancel(member, pending.id);
    const rejected = await service.request(member, input);
    const denial = await service.decide(admin, rejected.request.id, {
      decision: 'reject',
      responseReference: 'MAIL-02',
      rejectionReason: 'Gerekçeli örnek test kararı.',
    });
    expect(denial.request.rejectionReason).toBe('Gerekçeli örnek test kararı.');
    const final = await service.request(member, input);
    expect(
      closureQueueSchema
        .parse(await service.queue(admin))
        .requests.some((r) => r.id === final.request.id),
    ).toBe(true);
    await expect(service.decide(other, final.request.id, approval)).rejects.toMatchObject({
      status: 403,
    });
    const [session] =
      await db.sql`insert into sessions(user_id,token_hash,expires_at,absolute_expires_at) values(${member},${randomUUID()},now()+interval '1 day',now()+interval '1 day') returning id`;
    await service.decide(admin, final.request.id, approval);
    await expect(service.decide(admin, final.request.id, approval)).rejects.toMatchObject({
      status: 409,
    });
    const [state] =
      await db.sql`select u.status,s.revoked_at, extract(epoch from c.erase_at-c.decided_at)::int seconds from users u join account_closures c on u.id=c.user_id join sessions s on s.user_id=u.id where c.id=${final.request.id} and s.id=${session!.id}`;
    expect(state).toMatchObject({ status: 'disabled', seconds: 0 });
    expect(state!.revoked_at).not.toBeNull();
    await expect(db.sql`update users set status='active' where id=${member}`).rejects.toThrow(
      'ACCOUNT_CLOSED',
    );
    const until = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await service.preserve(admin, member, {
      until,
      password: input.password,
      legalBasis: 'Yalıtılmış test için saklama gerekçesi',
      caseNumber: 'CASE-17',
    });
    const orders = await db.sql`select id from account_preservation_orders where user_id=${member}`;
    expect(orders).toHaveLength(1);
    await service.preserve(admin, other, {
      until,
      password: input.password,
      legalBasis: 'Yalıtılmış test için saklama gerekçesi',
      caseNumber: 'CASE-18',
    });
    const entry = (await service.queue(admin)).requests.find((r) => r.userId === member);
    expect(entry?.preservedUntil).toBe(until + 'T21:00:00.000Z');
    expect(Date.parse(final.request.replyDueAt) - Date.parse(final.request.requestedAt)).toBe(
      30 * 86400000,
    );
    expect((await db.sql`select erase_due_account() as done`)[0]?.done).toBe(false);
    await db.sql`update account_preservation_orders set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where user_id=${member}`;
    expect((await db.sql`select erase_due_account() as done`)[0]?.done).toBe(true);
    expect((await db.sql`select erase_due_account() as done`)[0]?.done).toBe(false);
    expect((await db.sql`select email from users where id=${member}`)[0]?.email).toMatch(
      /@deleted[.]invalid$/,
    );
    const records =
      await db.sql`select id from account_disposal_records where closure_id=${final.request.id}`;
    expect(records).toHaveLength(1);
    await expect(
      db.sql`delete from account_disposal_records where id=${records[0]!.id}`,
    ).rejects.toThrow('DISPOSAL_LOG_PROTECTED');
    const held = await service.evidence(admin, other, evidence);
    expect(JSON.parse(held.bytes.toString()).messages.map((m: { body: string }) => m.body)).toEqual(
      ['included', 'incoming'],
    );
    await db.sql`update account_preservation_orders set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where user_id=${other}`;
    const expired = await service.evidence(admin, other, evidence);
    expect(
      JSON.parse(expired.bytes.toString()).messages.map((m: { body: string }) => m.body),
    ).toEqual(['incoming']);
    await db.sql`select erase_due_account()`;
    expect(
      await db.sql`select message_id from account_preserved_inbox where recipient_user_id=${other}`,
    ).toHaveLength(0);
    expect(await db.sql`select id from auth_accounts where user_id=${member}`).toHaveLength(0);
    expect(
      await db.sql`select id from dm_messages where sender_user_id=${member} and body<>'Silindi'`,
    ).toHaveLength(0);
    expect(
      await db.sql`select id from dm_messages where sender_user_id=${other} and body='incoming'`,
    ).toHaveLength(1);
  });
});
