import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { loadMobileEnv } from '@sosyospark/config';
import type { DatabaseClient } from '@sosyospark/database';
import type { Subscription } from 'rxjs';
import { DATABASE_CLIENT } from '../tokens.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { FcmSender, PushFailure } from './fcm.js';
import { messagePushEvent } from './push-event.js';
import { enqueuePersistedMessages } from './persisted-messages.js';

@Injectable()
export class MobilePushService implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | undefined;
  private observer: Subscription | undefined;
  private pending: Promise<void> | undefined;
  private sender: FcmSender | undefined;
  private readonly logger = new Logger('MobilePush');
  private lastWarning = 0;

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  onModuleInit(): void {
    const env = loadMobileEnv();
    if (!env.MOBILE_PUSH_ENABLED) return;
    this.sender = new FcmSender(env.FCM_PROJECT_ID!, env.FCM_SERVICE_ACCOUNT_FILE!);
    this.observer = this.realtime.observe().subscribe((event) => {
      const push = messagePushEvent(event);
      if (!push) return;
      void this.database.sql`insert into mobile_push_jobs (device_id, event_key, title, body, data)
        select d.id, ${push.key}, 'SosyoSpark', 'Yeni bir mesajın var.', ${JSON.stringify(push.data)}::jsonb
        from mobile_push_devices d join sessions s on s.id = d.session_id join users u on u.id = d.user_id
        where d.user_id = ${push.recipientUserId} and d.enabled and u.status = 'active'
          and s.revoked_at is null and s.expires_at > now() and s.absolute_expires_at > now()
        on conflict (device_id, event_key) do nothing`.catch(() =>
        this.warn('PUSH_ENQUEUE_FAILED'),
      );
    });
    const tick = () => {
      if (this.pending) return;
      this.pending = this.drain()
        .catch(() => this.warn('PUSH_DISPATCH_FAILED'))
        .finally(() => {
          this.pending = undefined;
        });
    };
    this.timer = setInterval(tick, 2000);
    this.timer.unref();
    tick();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.observer?.unsubscribe();
    await this.pending;
  }

  private warn(code: string): void {
    if (Date.now() - this.lastWarning < 60_000) return;
    this.lastWarning = Date.now();
    this.logger.warn(code);
  }

  private async drain(): Promise<void> {
    await enqueuePersistedMessages(this.database);
    // Poll persisted notifications too: worker reminders and admin broadcasts need no SSE event.
    await this.database.sql`insert into mobile_push_jobs (device_id, event_key, title, body, data)
      select d.id, 'notification:' || n.public_id, 'SosyoSpark',
        case when n.type = 'friend_request_received' then 'Yeni bir arkadaşlık isteğin var.'
          when n.type = 'post_commented' then 'Gönderine yorum yapıldı.'
          when n.type = 'system_message' then 'Yeni bir yönetici duyurun var.'
          when n.type='event_update' and n.metadata_json->>'action'='event.promoted' then 'Sıran geldi, yerin ayrıldı. Biletini aç.'
 when n.type::text in ('event_update', 'event_reminder') then 'Etkinliğinle ilgili yeni bir bildirim var.'
          else 'Yeni bir bildirimin var.' end,
        case when n.type='friend_request_received' then jsonb_strip_nulls(jsonb_build_object(
        'kind','friend_request','notificationId',n.public_id::text,
        'requestId',coalesce(n.metadata_json->>'requestId',split_part(n.dedupe_key,':',2))))
        when n.type in ('event_update','event_reminder') then jsonb_strip_nulls(jsonb_build_object('kind','event','slug',coalesce(n.metadata_json->>'eventSlug',n.metadata_json#>>'{event,slug}'),'ticketId',n.metadata_json->>'ticketId','notificationId',n.public_id::text))
 else jsonb_build_object('kind','notification','notificationId',n.public_id::text) end
      from notifications n join mobile_push_devices d on d.user_id = n.recipient_user_id
      join sessions s on s.id = d.session_id join users u on u.id = d.user_id
      where n.read_at is null and n.created_at >= d.created_at and n.created_at > now() - interval '1 day'
        and d.enabled and u.status = 'active' and s.revoked_at is null
        and s.expires_at > now() and s.absolute_expires_at > now()
        and not exists(select 1 from mobile_push_jobs j where j.device_id = d.id and j.event_key = 'notification:' || n.public_id)
      order by n.created_at limit 2000 on conflict (device_id,event_key) do nothing`;

    const jobs = await this.database.sql<
      {
        id: string;
        device_id: string;
        token: string;
        title: string;
        body: string;
        data: Record<string, string>;
        attempts: number;
      }[]
    >`
      with candidates as (
        select j.id from mobile_push_jobs j
        join mobile_push_devices d on d.id = j.device_id join sessions s on s.id = d.session_id join users u on u.id = d.user_id
        where j.status in ('pending','processing') and j.available_at <= now()
          and (j.lease_until is null or j.lease_until < now()) and j.attempts < 8
          and d.enabled and u.status = 'active' and s.revoked_at is null
          and s.expires_at > now() and s.absolute_expires_at > now()
          and j.created_at > now() - interval '1 day'
        order by j.created_at limit 1000 for update of j skip locked
      ), claimed as (
        update mobile_push_jobs j set status = 'processing', attempts = attempts + 1,
          lease_until = now() + interval '60 seconds'
        from candidates c where j.id = c.id returning j.*
      ) select c.*, d.token from claimed c join mobile_push_devices d on d.id = c.device_id`;

    await Promise.all(
      jobs.map(async (job) => {
        try {
          await this.sender!.send({
            token: job.token,
            title: job.title,
            body: job.body,
            data: job.data,
          });
          await this.database
            .sql`update mobile_push_jobs set status = 'sent', sent_at = now(), lease_until = null where id = ${job.id}`;
        } catch (error) {
          const failure =
            error instanceof PushFailure ? error : new PushFailure('PUSH_INTERNAL', true);
          if (failure.unregistered) {
            await this.database.sql`delete from mobile_push_devices where id = ${job.device_id}`;
            return;
          }
          const status = failure.retryable && job.attempts < 8 ? 'pending' : 'failed';
          const delay = Math.min(3600, Math.max(60, 30 * 2 ** job.attempts));
          await this.database
            .sql`update mobile_push_jobs set status = ${status}, lease_until = null,
          available_at = now() + ${delay} * interval '1 second', last_error_code = ${failure.code} where id = ${job.id}`;
        }
      }),
    );
    await this.database
      .sql`delete from mobile_push_jobs where created_at < now() - interval '7 days'`;
    await this.database.sql`delete from mobile_push_devices d where not exists (
      select 1 from sessions s join users u on u.id = s.user_id where s.id = d.session_id
        and s.revoked_at is null and s.expires_at > now() and s.absolute_expires_at > now() and u.status = 'active')`;
  }
}
