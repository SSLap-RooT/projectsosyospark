import type { Sql, TransactionSql } from 'postgres';

/** Runs in the cancellation transaction: a rolled-back cancellation sends nothing. */
export async function notifyEventCancellation(
  sql: Sql | TransactionSql,
  eventId: string,
  actorUserId: string,
): Promise<number> {
  const rows = await sql<{ public_id: string }[]>`
    insert into notifications (recipient_user_id, actor_user_id, type, entity_type,
      entity_public_id, title_key, message_key, metadata_json, dedupe_key)
    select ep.user_id, ${actorUserId}, 'event_update', 'event', e.public_id,
      'notifications.event_cancelled.title', 'notifications.event_cancelled.message',
      jsonb_build_object('action', 'event.cancelled', 'eventTitle', e.title,
        'eventSlug', e.slug, 'reason', e.cancellation_reason),
      'event_cancelled:' || e.public_id::text
    from events e join event_participations ep on ep.event_id = e.id
    left join notification_preferences np on np.user_id = ep.user_id
    where e.id = ${eventId} and e.status = 'cancelled'
      and ep.status in ('confirmed', 'waitlisted', 'checked_in')
      and coalesce(np.event_update, true)
    on conflict (recipient_user_id, dedupe_key) do nothing
    returning public_id
  `;
  return rows.length;
}

/** Natural end times need no manual status transition. Repeated/concurrent ticks are idempotent.
 * The 24-hour catch-up window avoids broadcasting historical events on the first deployment. */
export async function dispatchEventCompletions(sql: Sql): Promise<number> {
  const rows = await sql<{ public_id: string }[]>`
    insert into notifications (recipient_user_id, actor_user_id, type, entity_type,
      entity_public_id, title_key, message_key, metadata_json, dedupe_key)
    select ep.user_id, null, 'event_update', 'event', e.public_id,
      'notifications.event_completed.title', 'notifications.event_completed.message',
      jsonb_build_object('action', 'event.completed', 'eventTitle', e.title,
        'eventSlug', e.slug, 'canPost', exists (
          select 1 from event_check_ins ci where ci.participation_id = ep.id
            and ci.event_id = e.id and ci.attendance_level = 'verified'
        )),
      'event_completed:' || e.public_id::text
    from events e join event_participations ep on ep.event_id = e.id
    left join notification_preferences np on np.user_id = ep.user_id
    where e.status in ('published', 'completed')
      and e.ends_at <= now() and e.ends_at > now() - interval '24 hours'
      and ep.status in ('confirmed', 'checked_in') and coalesce(np.event_update, true)
    on conflict (recipient_user_id, dedupe_key) do nothing
    returning public_id
  `;
  return rows.length;
}
