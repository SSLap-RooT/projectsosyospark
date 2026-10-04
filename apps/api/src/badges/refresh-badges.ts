import type { DatabaseClient } from '@sosyospark/database';
import {
  badgeEligibility,
  dynamicBadgeRequirements,
  type BadgeFacts,
} from './badge-eligibility.js';

/** One user lock serializes concurrent profile/passport refreshes. Time-dependent awards
 * are recalculated on every read, so inactive users do not retain expired public badges. */
export async function refreshBadges(database: DatabaseClient, userId: string): Promise<void> {
  // Older installations can still read passports before migration 0066. Its seeded
  // requirements are also the switch for querying the new presence tables.
  const [configured] = await database.sql<{ enabled: boolean }[]>`
    select exists (select 1 from badge_definitions
      where requirement_type::text = 'daily_active_user') as enabled`;
  if (!configured?.enabled) return;
  await database.sql.begin(async (sql) => {
    await sql`select id from users where id = ${userId} for update`;
    const [facts] = await sql<BadgeFacts[]>`
      with participations as (
        select e.id, e.category_id,
          exists (select 1 from event_check_ins ci where ci.participation_id = ep.id
            and ci.event_id = e.id and ci.attendance_level in ('self_present', 'verified')) as attended,
          ep.status = 'checked_in' and exists (select 1 from event_check_ins ci
            where ci.participation_id = ep.id and ci.event_id = e.id
              and ci.attendance_level = 'verified' and ci.verified_at is not null
              and ci.verification_source in ('event_qr', 'event_code', 'organizer', 'ticket_scan')) as verified,
          exists (select 1 from posts p join post_media pm on pm.post_id = p.id
            where p.event_id = e.id and p.author_user_id = ${userId}
              and p.status = 'published' and pm.media_type = 'image') as photographed
        from event_participations ep join events e on e.id = ep.event_id
        where ep.user_id = ${userId} and ep.status in ('confirmed', 'checked_in')
          and e.status in ('published', 'completed') and coalesce(e.ends_at, e.starts_at) <= now()
      ), hosted as (
        select e.organizer_type from events e
        where e.status in ('published', 'completed') and e.starts_at <= now()
          and e.starts_at > now() - interval '7 days'
          and (e.organizer_type = 'user' and e.organizer_user_id = ${userId}
            or e.organizer_type = 'group' and (select h.actor_user_id from event_status_history h
              where h.event_id = e.id and h.from_status is null
              order by h.created_at, h.id limit 1) = ${userId})
      )
      select
        (select count(distinct id)::int from participations) as committed,
        (select count(distinct id)::int from participations where verified) as verified,
        (select count(distinct id)::int from participations where attended) as attended,
        (select count(distinct category_id)::int from participations where attended) as categories,
        (select count(distinct id)::int from participations where attended and photographed) as photographed,
        (select count(*)::int from hosted where organizer_type = 'user') as "individualEvents",
        (select count(*)::int from hosted where organizer_type = 'group') as "groupEvents",
        (select count(*)::int from user_online_days where user_id = ${userId}
          and day >= (now() at time zone 'Europe/Istanbul')::date - 7
          and day < (now() at time zone 'Europe/Istanbul')::date
          and milliseconds >= 7200000) as "activeDays",
        (exists (select 1 from moderation_sanctions where target_user_id = ${userId}
          and sanction_type in ('suspension', 'permanent_closure') and starts_at <= now())
          or exists (select 1 from group_bans where user_id = ${userId})) as banned,
        exists (select 1 from platform_role_assignments where user_id = ${userId}
          and role = 'super_admin' and active and revoked_at is null) as "superAdmin",
        (exists (select 1 from platform_role_assignments where user_id = ${userId}
          and role = 'province_admin' and active and revoked_at is null)
          or exists (select 1 from community_role_assignments where user_id = ${userId}
            and role = 'province_representative' and active and revoked_at is null)) as "provinceResponsible",
        (exists (select 1 from platform_role_assignments where user_id = ${userId}
          and role = 'district_admin' and active and revoked_at is null)
          or exists (select 1 from community_role_assignments where user_id = ${userId}
            and role = 'district_representative' and active and revoked_at is null)) as "districtResponsible",
        exists (select 1 from user_premium_subscriptions where user_id = ${userId}
          and status = 'active' and starts_at <= now() and expires_at > now()) as premium,
        exists (select 1 from community_role_assignments ca
          join community_role_applications ap on ap.id = ca.application_id
          where ca.user_id = ${userId} and ca.role = 'group_representative'
            and ca.active and ca.revoked_at is null and ap.status = 'approved') as spokesperson
    `;
    if (!facts) return;
    for (const [type, eligible] of Object.entries(badgeEligibility(facts))) {
      if (eligible) {
        await sql`insert into user_badges (user_id, badge_id, source, reason_json)
          select ${userId}, id, ${type}, ${JSON.stringify(facts)}::jsonb
          from badge_definitions where requirement_type::text = ${type} and active
          on conflict (user_id, badge_id) do nothing`;
      } else if (
        dynamicBadgeRequirements.has(type as Parameters<typeof dynamicBadgeRequirements.has>[0])
      ) {
        await sql`delete from user_badges ub using badge_definitions bd
          where ub.badge_id = bd.id and ub.user_id = ${userId}
            and bd.requirement_type::text = ${type}`;
      }
    }
  });
}
