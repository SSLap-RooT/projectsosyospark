import {
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
import { createSystemMessageInTransaction } from '../system-messages/system-messages.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
@Injectable()
export class ClosureCleanupService implements OnModuleInit, OnModuleDestroy {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
  ) {}
  private readonly logger = new Logger('ClosureCleanup');
  private timer?: ReturnType<typeof setInterval>;
  private pending: Promise<void> | undefined;
  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    const tick = () => {
      if (!this.pending)
        this.pending = this.run()
          .catch(() => this.logger.error('CLOSURE_CLEANUP_FAILED'))
          .finally(() => {
            this.pending = undefined;
          });
    };
    this.timer = setInterval(tick, 60000);
    this.timer.unref();
    tick();
  }
  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.pending;
  }
  async notifyReviewers() {
    const labels = {
      received: 'Yeni hesap kapatma talebi',
      week: 'Başvuru süresinin bitmesine en fazla 7 gün kaldı',
      day: 'Başvuru süresinin bitmesine en fazla 24 saat kaldı',
      overdue: 'Başvurunun yanıt süresi doldu',
    };
    await this.database.sql.begin(async (sql) => {
      const notices = await sql<{ reviewer: string; stage: keyof typeof labels }[]>`
        with targets as (
          select c.id,r.user_id,c.reply_due_at,case
            when c.reply_due_at<=now() then 'overdue'
            when c.reply_due_at<=now()+interval '24 hours' then 'day'
            when c.reply_due_at<=now()+interval '168 hours' then 'week'
            else 'received' end as stage
          from account_closures c join platform_role_assignments r on r.role='super_admin'
            and r.active and r.revoked_at is null and r.user_id<>c.user_id
          join users u on u.id=r.user_id and u.status='active'
          where c.status='pending'
        )
        insert into closure_review_alerts(closure_id,reviewer,stage)
        select id,user_id,stage from targets t where not exists (
          select 1 from closure_review_alerts a where a.closure_id=t.id and a.reviewer=t.user_id and a.stage=t.stage
        ) order by reply_due_at limit 50 on conflict do nothing returning reviewer,stage`;
      for (const n of notices)
        await createSystemMessageInTransaction(sql, {
          recipientUserId: n.reviewer,
          templateKey: 'custom',
          subject: labels[n.stage],
          body: 'Yönetim panelinde Kullanıcılar bölümündeki hesap kapatma taleplerini inceleyin. Başvuruları gecikmeden sonuçlandırın ve yanıtı kayıt altına alın.',
        });
    });
  }
  async run() {
    await this.notifyReviewers().catch(() => this.logger.error('CLOSURE_REVIEW_ALERT_FAILED'));
    for (let i = 0; i < 10; i++) {
      const [item] = await this.database.sql`select erase_due_account() as erased`;
      if (!item?.erased) break;
    }
    const objects = await this.database.sql<{ storage_key: string }[]>`
      with batch as (select storage_key from account_media_cleanup where next_attempt_at<=now() order by next_attempt_at limit 50 for update skip locked)
      update account_media_cleanup q set next_attempt_at=now()+interval '15 minutes' from batch where q.storage_key=batch.storage_key returning q.storage_key`;
    for (const { storage_key: key } of objects) {
      try {
        await this.storage.deleteObject(key);
        await this.database.sql`delete from account_media_cleanup where storage_key=${key}`;
      } catch {
        this.logger.warn('CLOSURE_MEDIA_RETRY');
      }
    }
  }
}
