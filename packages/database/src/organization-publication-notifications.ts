import type { Sql, TransactionSql } from 'postgres';

export type PublicationNotification = { public_id: string; recipient_user_id: string };

/** Publish and fan out in the caller's transaction; retries never notify late followers. */
export async function notifyAnnouncementFollowers(
  sql: Sql | TransactionSql,
  publicId: string,
): Promise<PublicationNotification[]> {
  return sql<PublicationNotification[]>`
    with publication as (
      update organization_announcements a set followers_notified_at = now()
      where a.public_id = ${publicId} and a.status = 'published' and a.followers_notified_at is null
        and exists (select 1 from organizations o where o.id = a.organization_id and o.status = 'active')
      returning a.public_id, a.organization_id, a.created_by_user_id, a.title
    ), recipients as (
      select distinct on (f.user_id) f.user_id, p.public_id, p.title,
        op.slug, op.display_name, o.type as organization_type
      from publication p
      join organizations o on o.id = p.organization_id
      join organization_profiles op on op.organization_id = p.organization_id and op.status = 'active'
      join organization_follows f on f.organization_profile_id = op.id
      join users u on u.id = f.user_id and u.status = 'active' and u.email_verified_at is not null
      join user_locations ul on ul.user_id = u.id and ul.is_active = true
        and ul.province_id = op.province_id and (o.type <> 'business' or ul.district_id = op.district_id)
      left join notification_preferences np on np.user_id = u.id
      where f.user_id <> p.created_by_user_id and coalesce(np.organization_updates, true)
      order by f.user_id, op.created_at, op.id
    )
    insert into notifications (recipient_user_id, type, entity_type, entity_public_id, title_key, message_key, metadata_json, dedupe_key)
    select user_id, 'organization_announcement', 'organization_announcement', public_id,
      'notifications.organization_announcement.title', 'notifications.organization_announcement.message',
      jsonb_build_object('organizationSlug', slug, 'organizationName', display_name, 'organizationType', organization_type, 'title', title),
      'organization_announcement:' || public_id::text
    from recipients
    on conflict (recipient_user_id, dedupe_key) do nothing
    returning public_id, recipient_user_id
  `;
}

/** Also runs in the worker so scheduled publications do not depend on a page visit. */
export async function dispatchCampaignPublications(sql: Sql): Promise<PublicationNotification[]> {
  return sql.begin(async (tx) => {
    await tx`
      with activated as (
        update promo_campaigns set status = 'active', updated_at = now()
        where status = 'approved' and starts_at <= now() and ends_at > now()
        returning id
      )
      insert into promo_campaign_status_history (campaign_id, from_status, to_status, reason)
      select id, 'approved', 'active', 'scheduled_start' from activated
    `;
    return tx<PublicationNotification[]>`
      with publication as (
        update promo_campaigns pc set followers_notified_at = now()
        where pc.status = 'active' and pc.followers_notified_at is null
          and pc.starts_at <= now() and pc.ends_at > now()
          and exists (select 1 from organizations o where o.id = pc.organization_id and o.status = 'active')
          and exists (select 1 from organization_profiles op where op.id = pc.organization_profile_id and op.status = 'active')
        returning pc.public_id, pc.organization_profile_id, pc.created_by_user_id, pc.title, pc.province_id, pc.district_id
      )
      insert into notifications (recipient_user_id, type, entity_type, entity_public_id, title_key, message_key, metadata_json, dedupe_key)
      select f.user_id, 'organization_campaign', 'promo_campaign', p.public_id,
        'notifications.organization_campaign.title', 'notifications.organization_campaign.message',
        jsonb_build_object('organizationSlug', op.slug, 'organizationName', op.display_name, 'title', p.title),
        'organization_campaign:' || p.public_id::text
      from publication p
      join organization_profiles op on op.id = p.organization_profile_id
      join organization_follows f on f.organization_profile_id = op.id
      join users u on u.id = f.user_id and u.status = 'active' and u.email_verified_at is not null
      join user_locations ul on ul.user_id = u.id and ul.is_active = true
        and ul.province_id = p.province_id and (p.district_id is null or ul.district_id = p.district_id)
      left join notification_preferences np on np.user_id = u.id
      where f.user_id <> p.created_by_user_id and coalesce(np.organization_updates, true)
      on conflict (recipient_user_id, dedupe_key) do nothing
      returning public_id, recipient_user_id
    `;
  });
}
