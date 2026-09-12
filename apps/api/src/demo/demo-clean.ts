import type { DatabaseClient } from '@sosyospark/database';
import {
  DEMO_BUSINESS_EMAIL,
  DEMO_EMAIL_DOMAIN,
  DEMO_INSTITUTION_EMAIL,
  DEMO_MEMBER_EMAIL,
  DEMO_SEED_OPERATOR_EMAIL,
} from './demo-namespace.js';

export interface DemoCleanResult {
  users: number;
  groups: number;
  events: number;
  posts: number;
  organizations: number;
}

export async function cleanDemoContent(db: DatabaseClient): Promise<DemoCleanResult> {
  const users = await db.sql<{ id: string }[]>`
    select u.id
    from users u
    where u.normalized_email = ${DEMO_MEMBER_EMAIL}
       or u.normalized_email = ${DEMO_SEED_OPERATOR_EMAIL}
       or u.normalized_email = ${DEMO_BUSINESS_EMAIL}
       or u.normalized_email = ${DEMO_INSTITUTION_EMAIL}
       or u.normalized_email like ${`%.demo@${DEMO_EMAIL_DOMAIN}`}
  `;
  const userIds = users.map((row) => row.id);
  if (userIds.length === 0) {
    return { users: 0, groups: 0, events: 0, posts: 0, organizations: 0 };
  }

  const groups = await db.sql<{ id: string }[]>`
    select distinct g.id
    from groups g
    join group_memberships gm on gm.group_id = g.id and gm.role = 'owner' and gm.status = 'active'
    where gm.user_id = any(${userIds}::uuid[])
  `;
  const groupIds = groups.map((row) => row.id);

  const events = await db.sql<{ id: string }[]>`
    select e.id
    from events e
    where e.organizer_user_id = any(${userIds}::uuid[])
       or e.organizer_group_id = any(${groupIds}::uuid[])
  `;
  const eventIds = events.map((row) => row.id);

  const posts = await db.sql<{ id: string }[]>`
    select p.id
    from posts p
    where p.author_user_id = any(${userIds}::uuid[])
       or p.group_id = any(${groupIds}::uuid[])
  `;
  const postIds = posts.map((row) => row.id);

  const orgs = await db.sql<{ id: string; profile_id: string }[]>`
    select o.id, op.id as profile_id
    from organizations o
    join organization_memberships om
      on om.organization_id = o.id and om.role = 'owner' and om.status = 'active'
    left join organization_profiles op on op.organization_id = o.id
    where om.user_id = any(${userIds}::uuid[])
  `;
  const orgIds = [...new Set(orgs.map((row) => row.id))];
  const profileIds = orgs.map((row) => row.profile_id).filter(Boolean);

  await db.sql.begin(async (sql) => {
    if (postIds.length > 0) {
      await sql`delete from content_mentions where entity_id = any(${postIds}::uuid[])`;
      await sql`delete from post_poll_votes where poll_id in (select id from post_polls where post_id = any(${postIds}::uuid[]))`;
      await sql`delete from post_poll_options where poll_id in (select id from post_polls where post_id = any(${postIds}::uuid[]))`;
      await sql`delete from post_polls where post_id = any(${postIds}::uuid[])`;
      await sql`delete from post_comments where post_id = any(${postIds}::uuid[])`;
      await sql`delete from post_likes where post_id = any(${postIds}::uuid[])`;
      await sql`delete from post_media where post_id = any(${postIds}::uuid[])`;
      await sql`delete from saved_items where entity_type = 'post' and entity_public_id in (select public_id from posts where id = any(${postIds}::uuid[]))`;
      await sql`update posts set original_post_id = null, kind = 'standard' where original_post_id = any(${postIds}::uuid[])`;
      await sql`delete from posts where id = any(${postIds}::uuid[])`;
    }

    await sql`delete from post_media_uploads where owner_user_id = any(${userIds}::uuid[])`;
    await sql`delete from story_views where story_id in (select id from stories where user_id = any(${userIds}::uuid[]))`;
    await sql`delete from story_media where story_id in (select id from stories where user_id = any(${userIds}::uuid[]))`;
    await sql`delete from stories where user_id = any(${userIds}::uuid[])`;

    if (groupIds.length > 0) {
      await sql`delete from group_channel_reads where channel_id in (select id from group_channels where group_id = any(${groupIds}::uuid[]))`;
      await sql`delete from group_channel_messages where channel_id in (select id from group_channels where group_id = any(${groupIds}::uuid[]))`;
      await sql`delete from group_channels where group_id = any(${groupIds}::uuid[])`;
      await sql`delete from saved_items where entity_type = 'group' and entity_public_id in (select public_id from groups where id = any(${groupIds}::uuid[]))`;
    }

    if (eventIds.length > 0) {
      await sql`update event_auctions set selected_bid_id = null
        where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from auction_bid_revisions where bid_id in (
        select b.id from auction_bids b
        join event_auctions ea on ea.id = b.auction_id
        where ea.event_id = any(${eventIds}::uuid[])
      )`;
      await sql`delete from auction_payment_obligations where auction_id in (
        select id from event_auctions where event_id = any(${eventIds}::uuid[])
      )`;
      await sql`delete from auction_penalties where auction_id in (
        select id from event_auctions where event_id = any(${eventIds}::uuid[])
      )`;
      await sql`delete from auction_status_history where auction_id in (
        select id from event_auctions where event_id = any(${eventIds}::uuid[])
      )`;
      await sql`delete from auction_required_amenities where auction_id in (
        select id from event_auctions where event_id = any(${eventIds}::uuid[])
      )`;
      await sql`delete from auction_bids where auction_id in (
        select id from event_auctions where event_id = any(${eventIds}::uuid[])
      )`;
      await sql`delete from event_auctions where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from event_check_ins where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from event_tickets where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from event_check_in_sessions where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from event_participations where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from event_post_quotas where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from event_status_history where event_id = any(${eventIds}::uuid[])`;
      await sql`delete from saved_items where entity_type = 'event' and entity_public_id in (select public_id from events where id = any(${eventIds}::uuid[]))`;
      await sql`delete from events where id = any(${eventIds}::uuid[])`;
    }

    if (profileIds.length > 0) {
      await sql`
        update ad_campaigns
        set payment_ledger_transaction_id = null
        where organization_profile_id = any(${profileIds}::uuid[])
      `;
      await sql`delete from ad_status_history where campaign_id in (
        select id from ad_campaigns where organization_profile_id = any(${profileIds}::uuid[])
      )`;
      await sql`delete from ad_campaigns where organization_profile_id = any(${profileIds}::uuid[])`;
    }

    if (orgIds.length > 0) {
      await sql`delete from promo_campaign_participations where campaign_id in (
        select id from promo_campaigns where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from promo_campaign_status_history where campaign_id in (
        select id from promo_campaigns where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from saved_items where entity_type = 'campaign' and entity_public_id in (
        select public_id from promo_campaigns where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from promo_campaigns where organization_id = any(${orgIds}::uuid[])`;
      await sql`delete from organization_announcements where organization_id = any(${orgIds}::uuid[])`;
      await sql`delete from organization_follows where organization_profile_id in (
        select id from organization_profiles where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from organization_profile_amenities where organization_profile_id in (
        select id from organization_profiles where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from organization_gallery_images where organization_profile_id in (
        select id from organization_profiles where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from organization_menu_items where category_id in (
        select id from organization_menu_categories
        where organization_profile_id in (
          select id from organization_profiles where organization_id = any(${orgIds}::uuid[])
        )
      )`;
      await sql`delete from organization_menu_categories where organization_profile_id in (
        select id from organization_profiles where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from organization_documents where organization_id = any(${orgIds}::uuid[])`;
      await sql`delete from organization_invitations where organization_id = any(${orgIds}::uuid[])`;
      await sql`delete from organization_status_history where organization_id = any(${orgIds}::uuid[])`;
      await sql`delete from saved_items where entity_type = 'organization' and entity_public_id in (
        select public_id from organization_profiles where organization_id = any(${orgIds}::uuid[])
      )`;
      await sql`delete from organization_memberships where organization_id = any(${orgIds}::uuid[])`;
      await sql`delete from organization_profiles where organization_id = any(${orgIds}::uuid[])`;
      await sql`delete from organizations where id = any(${orgIds}::uuid[])`;
    }

    if (groupIds.length > 0) {
      await sql`delete from group_moderation_actions where group_id = any(${groupIds}::uuid[])`;
      await sql`delete from group_bans where group_id = any(${groupIds}::uuid[])`;
      await sql`delete from group_status_history where group_id = any(${groupIds}::uuid[])`;
      await sql`delete from group_memberships where group_id = any(${groupIds}::uuid[])`;
      await sql`delete from groups where id = any(${groupIds}::uuid[])`;
    }

    await sql`delete from friend_requests
      where requester_user_id = any(${userIds}::uuid[])
         or recipient_user_id = any(${userIds}::uuid[])`;
    await sql`delete from friendships
      where user_low_id = any(${userIds}::uuid[])
         or user_high_id = any(${userIds}::uuid[])`;
    await sql`delete from user_blocks
      where blocker_user_id = any(${userIds}::uuid[])
         or blocked_user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_mutes
      where muter_user_id = any(${userIds}::uuid[])
         or muted_user_id = any(${userIds}::uuid[])`;
    await sql`delete from saved_items where user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_premium_subscriptions where user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_badges where user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_survey_answers where user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_interest_scores where user_id = any(${userIds}::uuid[])`;
    await sql`delete from recommendation_feedback where user_id = any(${userIds}::uuid[])`;
    await sql`delete from notifications where recipient_user_id = any(${userIds}::uuid[])`;
    await sql`delete from notification_preferences where user_id = any(${userIds}::uuid[])`;
    await sql`delete from system_messages where recipient_user_id = any(${userIds}::uuid[])`;
    await sql`delete from dm_messages where conversation_id in (
      select id from dm_conversations
      where user_low_id = any(${userIds}::uuid[]) or user_high_id = any(${userIds}::uuid[])
    )`;
    await sql`delete from dm_participants where user_id = any(${userIds}::uuid[])`;
    await sql`delete from dm_conversations
      where user_low_id = any(${userIds}::uuid[]) or user_high_id = any(${userIds}::uuid[])`;
    await sql`delete from showcase_messages where conversation_id in (
      select id from showcase_conversations
      where buyer_user_id = any(${userIds}::uuid[]) or seller_user_id = any(${userIds}::uuid[])
    )`;
    await sql`delete from showcase_conversations
      where buyer_user_id = any(${userIds}::uuid[]) or seller_user_id = any(${userIds}::uuid[])`;
    await sql`delete from showcase_item_images where item_id in (
      select id from showcase_items where owner_user_id = any(${userIds}::uuid[])
    )`;
    await sql`delete from showcase_items where owner_user_id = any(${userIds}::uuid[])`;
    await sql`delete from chat_send_cooldowns where user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_location_history where user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_locations where user_id = any(${userIds}::uuid[])`;
    await sql`delete from community_role_assignments where user_id = any(${userIds}::uuid[])`;
    await sql`delete from community_role_applications where user_id = any(${userIds}::uuid[])`;
    await sql`delete from platform_role_assignments where user_id = any(${userIds}::uuid[])`;
    await sql`delete from terms_consents where user_id = any(${userIds}::uuid[])`;
    await sql`delete from sessions where user_id = any(${userIds}::uuid[])`;
    await sql`delete from auth_accounts where user_id = any(${userIds}::uuid[])`;
    await sql`delete from security_events where user_id = any(${userIds}::uuid[])`;
    await sql`delete from user_profiles where user_id = any(${userIds}::uuid[])`;
    await sql`delete from users where id = any(${userIds}::uuid[])`;
  });

  return {
    users: userIds.length,
    groups: groupIds.length,
    events: eventIds.length,
    posts: postIds.length,
    organizations: orgIds.length,
  };
}
