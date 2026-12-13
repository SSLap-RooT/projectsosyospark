import {
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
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
  async run() {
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
