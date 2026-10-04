import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';

@Injectable()
export class PresenceService {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  /** Only bounded gaps between two server-observed heartbeats count. The user row
   * serializes all tabs/devices; a newly opened tab cannot claim an offline gap. */
  async heartbeat(userId: string, tabId: string): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      await sql`insert into user_online_activity (user_id) values (${userId}) on conflict do nothing`;
      await sql`select user_id from user_online_activity where user_id = ${userId} for update`;
      await sql`
        with observed_window as (
          select greatest(a.last_accounted_at, s.last_seen_at) as since, clock_timestamp() as until
          from user_online_activity a join user_online_sessions s on s.user_id = a.user_id
          where a.user_id = ${userId} and s.session_id = ${tabId}
            and s.last_seen_at >= clock_timestamp() - interval '90 seconds'
        ), days as (
          select d::date as day,
            greatest(0, floor(extract(epoch from (
              least(w.until, (d::date + 1)::timestamp at time zone 'Europe/Istanbul') -
              greatest(w.since, d::date::timestamp at time zone 'Europe/Istanbul')
            )) * 1000))::bigint as elapsed
          from observed_window w cross join lateral generate_series(
            (w.since at time zone 'Europe/Istanbul')::date::timestamp,
            (w.until at time zone 'Europe/Istanbul')::date::timestamp, interval '1 day') d
        )
        insert into user_online_days (user_id, day, milliseconds)
        select ${userId}, day, elapsed from days where elapsed > 0
        on conflict (user_id, day) do update
          set milliseconds = least(86400000, user_online_days.milliseconds + excluded.milliseconds)
      `;
      await sql`update user_online_activity set last_accounted_at = clock_timestamp() where user_id = ${userId}`;
      await sql`insert into user_online_sessions (user_id, session_id, last_seen_at)
        values (${userId}, ${tabId}, clock_timestamp())
        on conflict (user_id, session_id) do update set last_seen_at = excluded.last_seen_at`;
      await sql`delete from user_online_sessions where user_id = ${userId} and last_seen_at < now() - interval '2 minutes'`;
      await sql`delete from user_online_days where user_id = ${userId}
        and day < (now() at time zone 'Europe/Istanbul')::date - 8`;
    });
  }
}
