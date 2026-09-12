import type { Sql } from 'postgres';

export async function dispatchEventReminders(sql: Sql): Promise<number> {
  const rows = await sql<{ public_id: string }[]>`
    with due as (
      select
        e.id,
        e.public_id,
        e.title,
        e.slug,
        e.starts_at,
        case
          when e.starts_at > now()
            and e.starts_at <= now() + interval '2 hours'
            then 'soon'
          when e.starts_at > now() + interval '2 hours'
            and e.starts_at <= now() + interval '24 hours'
            then '24h'
        end as window
      from events e
      where e.status = 'published'
        and e.starts_at > now()
        and e.starts_at <= now() + interval '24 hours'
    )
    insert into notifications (
      recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
      title_key, message_key, metadata_json, dedupe_key
    )
    select
      ep.user_id,
      null,
      'event_reminder',
      'event',
      due.public_id,
      'notifications.event_reminder.title',
      'notifications.event_reminder.message',
      jsonb_build_object(
        'eventTitle', due.title,
        'eventSlug', due.slug,
        'window', due.window,
        'startsAt', due.starts_at
      ),
      'event_reminder:' || due.window || ':' || due.public_id::text
    from due
    join event_participations ep
      on ep.event_id = due.id
      and ep.status in ('confirmed', 'checked_in')
    left join notification_preferences np on np.user_id = ep.user_id
    where due.window is not null
      and coalesce(np.event_update, true) = true
    on conflict (recipient_user_id, dedupe_key) do nothing
    returning public_id
  `;
  return rows.length;
}
