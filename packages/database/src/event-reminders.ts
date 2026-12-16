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

export async function dispatchPlanAlerts(sql: Sql) {
  await sql`
 insert into notifications(recipient_user_id,actor_user_id,type,entity_type,entity_public_id,title_key,message_key,metadata_json,dedupe_key)
 select p.user_id,null,'event_update','event',e.public_id,'notifications.event_update.title','notifications.event_update.message',
 jsonb_build_object('action','event.followed','eventTitle',e.title,'eventSlug',e.slug,'startsAt',e.starts_at),'local-plan:'||e.public_id::text
 from member_plan_preferences p join users u on u.id=p.user_id and u.status='active' and u.account_kind='member'
 join user_locations loc on loc.user_id=u.id and loc.is_active
 join events e on e.province_id=loc.province_id and (e.scope='province' or e.district_id=loc.district_id)
 left join events base on base.id=p.series_event_id
 left join notification_preferences np on np.user_id=p.user_id
 where e.status='published' and e.registration_deadline>now() and e.ends_at>now()
 and e.published_at>now()-interval '7 days' and coalesce(np.event_update,true)
 and (
 (p.district_id=loc.district_id and e.district_id=loc.district_id and e.published_at>p.district_since
 and strpos(lower(translate(e.title,'İI','iı')),lower(translate(p.topic,'İI','iı')))>0
 and (p.weekday=0 or p.weekday=extract(isodow from e.starts_at at time zone 'Europe/Istanbul'))
 and (p.period='all' or p.period=case when extract(hour from e.starts_at at time zone 'Europe/Istanbul')<12 then 'morning' when extract(hour from e.starts_at at time zone 'Europe/Istanbul')<18 then 'afternoon' else 'evening' end))
 or (e.published_at>p.series_since and base.title=e.title and base.category_id=e.category_id and base.id<>e.id
 and base.organizer_type=e.organizer_type and (base.organizer_group_id=e.organizer_group_id or (base.organizer_group_id is null and base.organizer_user_id=e.organizer_user_id))))
 and not exists(select 1 from notifications n where n.recipient_user_id=p.user_id and n.dedupe_key='local-plan:'||e.public_id::text)
 limit 250 on conflict(recipient_user_id,dedupe_key) do nothing`;
}
