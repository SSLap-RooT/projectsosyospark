import type { DatabaseClient } from '@sosyospark/database';

/** Recover committed messages even when an API process stopped before its SSE event. */
export async function enqueuePersistedMessages(database: DatabaseClient): Promise<void> {
  await database.sql`insert into mobile_push_jobs(device_id,event_key,title,body,data)
    select d.id, 'message:' || m.public_id, 'SosyoSpark', 'Yeni bir mesajın var.', m.data
    from mobile_push_devices d join sessions s on s.id = d.session_id and s.user_id = d.user_id
    join users u on u.id = d.user_id
    cross join lateral (
      select msg.public_id, msg.sender_user_id, msg.created_at,
        jsonb_build_object('kind','message','messageId',msg.public_id::text,'conversationId',c.public_id::text) as data
      from dm_participants p join dm_conversations c on c.id = p.conversation_id
      join dm_messages msg on msg.conversation_id = c.id
      where p.user_id = d.user_id and msg.sender_user_id <> d.user_id and msg.deleted_at is null
        and msg.created_at >= d.created_at and msg.created_at > now() - interval '1 day'
        and (p.last_read_at is null or msg.created_at > p.last_read_at)
      union all
      select msg.public_id, msg.sender_user_id, msg.created_at,
        jsonb_build_object('kind','message','messageId',msg.public_id::text,'groupSlug',g.slug,'channelSlug',c.slug)
      from group_memberships gm join groups g on g.id = gm.group_id and g.status not in ('suspended','archived','rejected')
      join group_channels c on c.group_id = g.id and c.status = 'active'
      join group_channel_messages msg on msg.channel_id = c.id
      left join group_channel_reads r on r.channel_id = c.id and r.user_id = d.user_id
      where gm.user_id = d.user_id and gm.status = 'active' and gm.joined_at <= msg.created_at
        and msg.sender_user_id <> d.user_id and msg.deleted_at is null
        and msg.created_at >= d.created_at and msg.created_at > now() - interval '1 day'
        and (r.last_read_at is null or msg.created_at > r.last_read_at)
      union all
      select msg.public_id, msg.sender_user_id, msg.created_at,
        jsonb_build_object('kind','message','messageId',msg.public_id::text,'showcaseConversationId',c.public_id::text)
      from showcase_conversations c join showcase_messages msg on msg.conversation_id = c.id
      left join showcase_conversation_reads r on r.conversation_id = c.id and r.user_id = d.user_id
      where d.user_id in (c.buyer_user_id,c.seller_user_id) and msg.sender_user_id <> d.user_id
        and msg.created_at >= d.created_at and msg.created_at > now() - interval '1 day'
        and (r.last_read_at is null or msg.created_at > r.last_read_at)
    ) m
    where d.enabled and u.status = 'active' and s.revoked_at is null
      and s.expires_at > now() and s.absolute_expires_at > now()
      and not exists(select 1 from user_blocks b where (b.blocker_user_id = d.user_id and b.blocked_user_id = m.sender_user_id) or (b.blocker_user_id = m.sender_user_id and b.blocked_user_id = d.user_id))
      and not exists(select 1 from user_mutes mu where mu.muter_user_id = d.user_id and mu.muted_user_id = m.sender_user_id)
      and not exists(select 1 from mobile_push_jobs j where j.device_id = d.id and j.event_key = 'message:' || m.public_id)
    order by m.created_at limit 2000 on conflict(device_id,event_key) do nothing`;
}
