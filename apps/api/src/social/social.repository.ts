import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';

export interface UserRow {
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  bio: string | null;
  avatarKey: string | null;
  coverKey?: string | null;
  friendListVisibility: 'public' | 'friends' | 'private';
  memberSince: Date | string;
  provinceSlug: string | null;
  provinceName: string | null;
  districtSlug: string | null;
  districtName: string | null;
}

export interface FriendRequestRow {
  publicId: string;
  requesterUserId: string;
  recipientUserId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  respondedAt: Date | string | null;
  createdAt: Date | string;
  requesterUsername: string;
  requesterFirstName: string;
  requesterLastName: string;
  requesterHideLastName: boolean;
  requesterAvatarKey: string | null;
  requesterProvinceName: string | null;
  requesterDistrictName: string | null;
  recipientUsername: string;
  recipientFirstName: string;
  recipientLastName: string;
  recipientHideLastName: boolean;
  recipientAvatarKey: string | null;
  recipientProvinceName: string | null;
  recipientDistrictName: string | null;
}

export interface FriendSummaryRow {
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  provinceName: string | null;
  districtName: string | null;
}

export interface SocialProfileInterestRow {
  userId: string;
  interestId: string;
  interestName: string;
  scoreMillis: number;
}

@Injectable()
export class SocialRepository {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async findUserByUsername(normalizedUsername: string): Promise<UserRow | null> {
    const rows = await this.database.sql<UserRow[]>`
      select
        u.id as "userId",
        p.username,
        p.first_name as "firstName",
        p.last_name as "lastName",
        p.hide_last_name as "hideLastName",
        p.bio,
        p.avatar_key as "avatarKey",
        to_jsonb(p)->>'cover_key' as "coverKey",
        p.friend_list_visibility as "friendListVisibility",
        p.created_at as "memberSince",
        pr.slug as "provinceSlug",
        pr.name as "provinceName",
        d.slug as "districtSlug",
        d.name as "districtName"
      from user_profiles p
      inner join users u on u.id = p.user_id
      left join user_locations ul on ul.user_id = u.id and ul.is_active = true
      left join provinces pr on pr.id = ul.province_id
      left join districts d on d.id = ul.district_id
      where p.normalized_username = ${normalizedUsername}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async relationBetween(viewerUserId: string, targetUserId: string) {
    const rows = await this.database.sql<
      {
        areFriends: boolean;
        blockedByViewer: boolean;
        blocksViewer: boolean;
        mutedByViewer: boolean;
        outgoingRequestId: string | null;
        incomingRequestId: string | null;
      }[]
    >`
      select
        exists (
          select 1 from friendships
          where user_low_id = least(${viewerUserId}::uuid, ${targetUserId}::uuid)
            and user_high_id = greatest(${viewerUserId}::uuid, ${targetUserId}::uuid)
        ) as "areFriends",
        exists (
          select 1 from user_blocks
          where blocker_user_id = ${viewerUserId} and blocked_user_id = ${targetUserId}
        ) as "blockedByViewer",
        exists (
          select 1 from user_blocks
          where blocker_user_id = ${targetUserId} and blocked_user_id = ${viewerUserId}
        ) as "blocksViewer",
        exists (
          select 1 from user_mutes
          where muter_user_id = ${viewerUserId} and muted_user_id = ${targetUserId}
        ) as "mutedByViewer",
        (
          select public_id::text from friend_requests
          where requester_user_id = ${viewerUserId}
            and recipient_user_id = ${targetUserId}
            and status = 'pending'
          limit 1
        ) as "outgoingRequestId",
        (
          select public_id::text from friend_requests
          where requester_user_id = ${targetUserId}
            and recipient_user_id = ${viewerUserId}
            and status = 'pending'
          limit 1
        ) as "incomingRequestId"
    `;
    return rows[0];
  }

  async relationsFor(viewerUserId: string, targetUserIds: readonly string[]) {
    if (targetUserIds.length === 0) {
      return [];
    }
    return this.database.sql<
      {
        userId: string;
        areFriends: boolean;
        blockedByViewer: boolean;
        blocksViewer: boolean;
        outgoingRequestId: string | null;
        incomingRequestId: string | null;
      }[]
    >`
      select
        target.id as "userId",
        exists (
          select 1 from friendships
          where user_low_id = least(${viewerUserId}::uuid, target.id)
            and user_high_id = greatest(${viewerUserId}::uuid, target.id)
        ) as "areFriends",
        exists (
          select 1 from user_blocks
          where blocker_user_id = ${viewerUserId} and blocked_user_id = target.id
        ) as "blockedByViewer",
        exists (
          select 1 from user_blocks
          where blocker_user_id = target.id and blocked_user_id = ${viewerUserId}
        ) as "blocksViewer",
        (
          select public_id::text from friend_requests
          where requester_user_id = ${viewerUserId}
            and recipient_user_id = target.id
            and status = 'pending'
          limit 1
        ) as "outgoingRequestId",
        (
          select public_id::text from friend_requests
          where requester_user_id = target.id
            and recipient_user_id = ${viewerUserId}
            and status = 'pending'
          limit 1
        ) as "incomingRequestId"
      from unnest(${targetUserIds}::uuid[]) as target(id)
    `;
  }

  async friendCount(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from friendships
      where user_low_id = ${userId} or user_high_id = ${userId}
    `;
    return Number(rows[0]?.count ?? 0);
  }

  async createFriendRequest(requesterUserId: string, recipientUserId: string, now: Date) {
    const timestamp = now.toISOString();
    const publicId = await this.database.sql.begin(async (sql) => {
      const blocked = await sql<{ exists: boolean }[]>`
        select exists (
          select 1 from user_blocks
          where (blocker_user_id = ${requesterUserId} and blocked_user_id = ${recipientUserId})
             or (blocker_user_id = ${recipientUserId} and blocked_user_id = ${requesterUserId})
        ) as exists
      `;
      if (blocked[0]?.exists) return null;

      const friendship = await sql<{ exists: boolean }[]>`
        select exists (
          select 1 from friendships
          where user_low_id = least(${requesterUserId}::uuid, ${recipientUserId}::uuid)
            and user_high_id = greatest(${requesterUserId}::uuid, ${recipientUserId}::uuid)
        ) as exists
      `;
      if (friendship[0]?.exists) return null;

      const inserted = await sql<{ public_id: string }[]>`
        insert into friend_requests (requester_user_id, recipient_user_id, created_at, updated_at)
        values (${requesterUserId}, ${recipientUserId}, ${timestamp}, ${timestamp})
        on conflict do nothing
        returning public_id
      `;
      return (
        inserted[0]?.public_id ??
        (
          await sql<{ public_id: string }[]>`
            select public_id
            from friend_requests
            where status = 'pending'
              and least(requester_user_id, recipient_user_id) = least(${requesterUserId}::uuid, ${recipientUserId}::uuid)
              and greatest(requester_user_id, recipient_user_id) = greatest(${requesterUserId}::uuid, ${recipientUserId}::uuid)
            limit 1
          `
        )[0]?.public_id ??
        null
      );
    });
    return publicId ? this.findRequestByPublicId(publicId) : null;
  }

  async cancelRequest(viewerUserId: string, publicId: string, now: Date): Promise<boolean> {
    const timestamp = now.toISOString();
    const rows = await this.database.sql<{ public_id: string }[]>`
      update friend_requests
      set status = 'cancelled', responded_at = ${timestamp}, updated_at = ${timestamp}
      where public_id = ${publicId}
        and requester_user_id = ${viewerUserId}
        and status = 'pending'
      returning public_id
    `;
    return rows.length > 0;
  }

  async rejectRequest(viewerUserId: string, publicId: string, now: Date): Promise<boolean> {
    const timestamp = now.toISOString();
    const rows = await this.database.sql<{ public_id: string }[]>`
      update friend_requests
      set status = 'rejected', responded_at = ${timestamp}, updated_at = ${timestamp}
      where public_id = ${publicId}
        and recipient_user_id = ${viewerUserId}
        and status = 'pending'
      returning public_id
    `;
    return rows.length > 0;
  }

  async acceptRequest(viewerUserId: string, publicId: string, now: Date): Promise<boolean> {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const rows = await sql<{ requester_user_id: string; recipient_user_id: string }[]>`
        update friend_requests
        set status = 'accepted', responded_at = ${timestamp}, updated_at = ${timestamp}
        where public_id = ${publicId}
          and recipient_user_id = ${viewerUserId}
          and status = 'pending'
        returning requester_user_id, recipient_user_id
      `;
      const request = rows[0];
      if (!request) return false;
      const blocked = await sql<{ exists: boolean }[]>`
        select exists (
          select 1 from user_blocks
          where (blocker_user_id = ${request.requester_user_id} and blocked_user_id = ${request.recipient_user_id})
             or (blocker_user_id = ${request.recipient_user_id} and blocked_user_id = ${request.requester_user_id})
        ) as exists
      `;
      if (blocked[0]?.exists) return false;
      await sql`
        insert into friendships (user_low_id, user_high_id, created_at)
        values (
          least(${request.requester_user_id}::uuid, ${request.recipient_user_id}::uuid),
          greatest(${request.requester_user_id}::uuid, ${request.recipient_user_id}::uuid),
          ${timestamp}
        )
        on conflict do nothing
      `;
      return true;
    });
  }

  async removeFriend(viewerUserId: string, targetUserId: string): Promise<void> {
    await this.database.sql`
      delete from friendships
      where user_low_id = least(${viewerUserId}::uuid, ${targetUserId}::uuid)
        and user_high_id = greatest(${viewerUserId}::uuid, ${targetUserId}::uuid)
    `;
  }

  async blockUser(viewerUserId: string, targetUserId: string, now: Date): Promise<void> {
    const timestamp = now.toISOString();
    await this.database.sql.begin(async (sql) => {
      await sql`
        insert into user_blocks (blocker_user_id, blocked_user_id, created_at)
        values (${viewerUserId}, ${targetUserId}, ${timestamp})
        on conflict do nothing
      `;
      await sql`
        delete from friendships
        where user_low_id = least(${viewerUserId}::uuid, ${targetUserId}::uuid)
          and user_high_id = greatest(${viewerUserId}::uuid, ${targetUserId}::uuid)
      `;
      await sql`
        update friend_requests
        set status = 'cancelled', responded_at = ${timestamp}, updated_at = ${timestamp}
        where status = 'pending'
          and least(requester_user_id, recipient_user_id) = least(${viewerUserId}::uuid, ${targetUserId}::uuid)
          and greatest(requester_user_id, recipient_user_id) = greatest(${viewerUserId}::uuid, ${targetUserId}::uuid)
      `;
    });
  }

  async unblockUser(viewerUserId: string, targetUserId: string): Promise<void> {
    await this.database.sql`
      delete from user_blocks
      where blocker_user_id = ${viewerUserId} and blocked_user_id = ${targetUserId}
    `;
  }

  async muteUser(viewerUserId: string, targetUserId: string, now: Date): Promise<void> {
    const timestamp = now.toISOString();
    await this.database.sql`
      insert into user_mutes (muter_user_id, muted_user_id, created_at)
      values (${viewerUserId}, ${targetUserId}, ${timestamp})
      on conflict do nothing
    `;
  }

  async unmuteUser(viewerUserId: string, targetUserId: string): Promise<void> {
    await this.database.sql`
      delete from user_mutes
      where muter_user_id = ${viewerUserId} and muted_user_id = ${targetUserId}
    `;
  }

  async listRequests(
    kind: 'incoming' | 'outgoing',
    viewerUserId: string,
    limit: number,
    cursor?: { createdAt: Date; publicId: string },
  ) {
    const column = kind === 'incoming' ? 'recipient_user_id' : 'requester_user_id';
    const cursorTimestamp = cursor?.createdAt.toISOString();
    const rows = await this.database.sql<FriendRequestRow[]>`
      select ${this.database.sql.unsafe(requestSelect())}
      where fr.${this.database.sql.unsafe(column)} = ${viewerUserId}
        and fr.status = 'pending'
        ${
          cursorTimestamp && cursor
            ? this.database.sql`
              and (
                fr.created_at < ${cursorTimestamp}
                or (fr.created_at = ${cursorTimestamp} and fr.public_id < ${cursor.publicId}::uuid)
              )
            `
            : this.database.sql``
        }
      order by fr.created_at desc, fr.public_id desc
      limit ${limit}
    `;
    return rows;
  }

  async listFriends(userId: string, limit: number, cursor?: string): Promise<FriendSummaryRow[]> {
    const rows = await this.database.sql<FriendSummaryRow[]>`
      select
        u.id as "userId",
        p.username,
        p.first_name as "firstName",
        p.last_name as "lastName",
        p.hide_last_name as "hideLastName",
        p.avatar_key as "avatarKey",
        pr.name as "provinceName",
        d.name as "districtName"
      from friendships f
      inner join users u on u.id = case when f.user_low_id = ${userId} then f.user_high_id else f.user_low_id end
      inner join user_profiles p on p.user_id = u.id
      left join user_locations ul on ul.user_id = u.id and ul.is_active = true
      left join provinces pr on pr.id = ul.province_id
      left join districts d on d.id = ul.district_id
      where (f.user_low_id = ${userId} or f.user_high_id = ${userId})
        ${cursor ? this.database.sql`and p.username > ${cursor}` : this.database.sql``}
      order by p.username asc
      limit ${limit}
    `;
    return rows;
  }

  async discoverPeople(
    viewerUserId: string,
    filter: 'nearby' | 'same_district' | 'surrounding' | 'same_province' | 'event_coattendees',
    limit: number,
    cursor?: string,
  ): Promise<
    (FriendSummaryRow & { sharedEventSlug: string | null; sharedEventTitle: string | null })[]
  > {
    if (filter === 'event_coattendees') {
      return this.database.sql<
        (FriendSummaryRow & { sharedEventSlug: string | null; sharedEventTitle: string | null })[]
      >`
        select
          u.id as "userId",
          p.username,
          p.first_name as "firstName",
          p.last_name as "lastName",
          p.hide_last_name as "hideLastName",
          p.avatar_key as "avatarKey",
          pr.name as "provinceName",
          d.name as "districtName",
          min(e.slug) as "sharedEventSlug",
          min(e.title) as "sharedEventTitle"
        from event_participations mine
        join event_participations theirs
          on theirs.event_id = mine.event_id
          and theirs.user_id <> ${viewerUserId}
          and theirs.status in ('confirmed', 'checked_in', 'waitlisted')
        join events e on e.id = mine.event_id and e.status in ('published', 'completed')
        join users u on u.id = theirs.user_id
        join user_profiles p on p.user_id = u.id
        left join user_locations ul on ul.user_id = u.id and ul.is_active = true
        left join provinces pr on pr.id = ul.province_id
        left join districts d on d.id = ul.district_id
        where mine.user_id = ${viewerUserId}
          and u.account_kind = 'member'
          and u.status = 'active'
          and mine.status in ('confirmed', 'checked_in', 'waitlisted')
          and not exists (
            select 1 from user_blocks b
            where (b.blocker_user_id = ${viewerUserId} and b.blocked_user_id = u.id)
               or (b.blocker_user_id = u.id and b.blocked_user_id = ${viewerUserId})
          )
          ${cursor ? this.database.sql`and p.username > ${cursor}` : this.database.sql``}
        group by u.id, p.username, p.first_name, p.last_name, p.hide_last_name, p.avatar_key, pr.name, d.name
        order by p.username asc
        limit ${limit}
      `;
    }

    return this.database.sql<
      (FriendSummaryRow & { sharedEventSlug: string | null; sharedEventTitle: string | null })[]
    >`
      select
        u.id as "userId",
        p.username,
        p.first_name as "firstName",
        p.last_name as "lastName",
        p.hide_last_name as "hideLastName",
        p.avatar_key as "avatarKey",
        pr.name as "provinceName",
        d.name as "districtName",
        null::text as "sharedEventSlug",
        null::text as "sharedEventTitle"
      from user_profiles p
      join users u on u.id = p.user_id
      join user_locations ul on ul.user_id = u.id and ul.is_active = true
      join user_locations viewer on viewer.user_id = ${viewerUserId} and viewer.is_active = true
      join provinces pr on pr.id = ul.province_id
      join districts d on d.id = ul.district_id
      where u.id <> ${viewerUserId}
        and u.account_kind = 'member'
        and u.status = 'active'
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_user_id = ${viewerUserId} and b.blocked_user_id = u.id)
             or (b.blocker_user_id = u.id and b.blocked_user_id = ${viewerUserId})
        )
        and (
          (${filter} = 'nearby' and ul.district_id = viewer.district_id)
          or (${filter} = 'same_district' and ul.district_id = viewer.district_id)
          or (${filter} = 'surrounding' and ul.province_id = viewer.province_id and ul.district_id <> viewer.district_id)
          or (${filter} = 'same_province' and ul.province_id = viewer.province_id)
        )
        ${cursor ? this.database.sql`and p.username > ${cursor}` : this.database.sql``}
      order by
        case when ul.district_id = viewer.district_id then 0 else 1 end,
        p.username asc
      limit ${limit}
    `;
  }

  async socialProfileInterests(
    viewerUserId: string,
    candidateUserIds: readonly string[],
  ): Promise<SocialProfileInterestRow[]> {
    if (candidateUserIds.length === 0) return [];
    return this.database.sql<SocialProfileInterestRow[]>`
      select
        uis.user_id as "userId",
        uis.interest_id as "interestId",
        i.name as "interestName",
        greatest(0, uis.score_millis)::int as "scoreMillis"
      from user_interest_scores uis
      join interests i on i.id = uis.interest_id and i.active = true
      where uis.score_millis > 0
        and (
          uis.user_id = ${viewerUserId}
          or uis.user_id = any(${candidateUserIds}::uuid[])
        )
      order by uis.user_id, uis.score_millis desc, i.name asc
    `;
  }

  async listPublicGroupsForUser(
    viewerUserId: string,
    username: string,
    limit: number,
  ): Promise<{ slug: string; name: string; memberCount: number }[]> {
    return this.database.sql<{ slug: string; name: string; memberCount: number }[]>`
      select g.slug, g.name, g.member_count as "memberCount"
      from groups g
      join group_memberships gm on gm.group_id = g.id and gm.status = 'active'
      join user_profiles p on p.user_id = gm.user_id
      join user_locations viewer on viewer.user_id = ${viewerUserId} and viewer.is_active = true
      where p.normalized_username = ${username}
        and g.status = 'active'
        and g.province_id = viewer.province_id
        and (g.scope = 'province' or g.district_id = viewer.district_id)
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_user_id = ${viewerUserId} and b.blocked_user_id = p.user_id)
             or (b.blocker_user_id = p.user_id and b.blocked_user_id = ${viewerUserId})
        )
      order by g.member_count desc, g.name asc
      limit ${limit}
    `;
  }

  async listPublicEventsForUser(
    viewerUserId: string,
    username: string,
    limit: number,
  ): Promise<{ slug: string; title: string; startsAt: Date | string; attendanceLevel: string }[]> {
    return this.database.sql<
      { slug: string; title: string; startsAt: Date | string; attendanceLevel: string }[]
    >`
      select e.slug, e.title, e.starts_at as "startsAt",
        coalesce(eci.attendance_level::text, 'none') as "attendanceLevel"
      from events e
      join event_participations ep on ep.event_id = e.id and ep.status in ('confirmed', 'checked_in')
      left join event_check_ins eci on eci.participation_id = ep.id
      join user_profiles p on p.user_id = ep.user_id
      join user_locations viewer on viewer.user_id = ${viewerUserId} and viewer.is_active = true
      where p.normalized_username = ${username}
        and e.status in ('published', 'completed')
        and e.province_id = viewer.province_id
        and (e.scope = 'province' or e.district_id = viewer.district_id)
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_user_id = ${viewerUserId} and b.blocked_user_id = p.user_id)
             or (b.blocker_user_id = p.user_id and b.blocked_user_id = ${viewerUserId})
        )
      order by e.starts_at desc
      limit ${limit}
    `;
  }

  async findRequestByPublicId(publicId: string): Promise<FriendRequestRow | null> {
    const rows = await this.database.sql<FriendRequestRow[]>`
      select ${this.database.sql.unsafe(requestSelect())}
      where fr.public_id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async personContexts(
    viewerUserId: string,
    userIds: readonly string[],
  ): Promise<
    {
      userId: string;
      mutualFriendsCount: number;
      sharedGroupsCount: number;
      sharedEventsCount: number;
      sharedEventTitle: string | null;
    }[]
  > {
    if (userIds.length === 0) return [];
    return this.database.sql<
      {
        userId: string;
        mutualFriendsCount: number;
        sharedGroupsCount: number;
        sharedEventsCount: number;
        sharedEventTitle: string | null;
      }[]
    >`
      with targets as (
        select unnest(${userIds}::uuid[]) as user_id
      ),
      viewer_friends as (
        select case
          when f.user_low_id = ${viewerUserId} then f.user_high_id
          else f.user_low_id
        end as friend_id
        from friendships f
        where f.user_low_id = ${viewerUserId} or f.user_high_id = ${viewerUserId}
      ),
      mutual as (
        select t.user_id, count(*)::int as cnt
        from targets t
        join viewer_friends vf on vf.friend_id <> t.user_id
        join friendships tf
          on tf.user_low_id = least(t.user_id, vf.friend_id)
         and tf.user_high_id = greatest(t.user_id, vf.friend_id)
        where not exists (
          select 1 from user_blocks b
          where (b.blocker_user_id = ${viewerUserId} and b.blocked_user_id = vf.friend_id)
             or (b.blocker_user_id = vf.friend_id and b.blocked_user_id = ${viewerUserId})
        )
        group by t.user_id
      ),
      shared_groups as (
        select t.user_id, count(distinct g.id)::int as cnt
        from targets t
        join group_memberships mine
          on mine.user_id = ${viewerUserId} and mine.status = 'active'
        join group_memberships theirs
          on theirs.group_id = mine.group_id
         and theirs.user_id = t.user_id
         and theirs.status = 'active'
        join groups g on g.id = mine.group_id and g.status = 'active'
        join user_locations ul on ul.user_id = ${viewerUserId} and ul.is_active = true
        where g.province_id = ul.province_id
          and (g.scope = 'province' or g.district_id = ul.district_id)
        group by t.user_id
      ),
      shared_events as (
        select t.user_id, count(distinct e.id)::int as cnt, min(e.title) as title
        from targets t
        join event_participations mine
          on mine.user_id = ${viewerUserId} and mine.status in ('confirmed', 'checked_in')
        join event_participations theirs
          on theirs.event_id = mine.event_id
         and theirs.user_id = t.user_id
         and theirs.status in ('confirmed', 'checked_in')
        join events e on e.id = mine.event_id and e.status in ('published', 'completed')
        join user_locations ul on ul.user_id = ${viewerUserId} and ul.is_active = true
        where e.province_id = ul.province_id
          and (e.scope = 'province' or e.district_id = ul.district_id)
        group by t.user_id
      )
      select
        t.user_id as "userId",
        coalesce(m.cnt, 0) as "mutualFriendsCount",
        coalesce(sg.cnt, 0) as "sharedGroupsCount",
        coalesce(se.cnt, 0) as "sharedEventsCount",
        se.title as "sharedEventTitle"
      from targets t
      left join mutual m on m.user_id = t.user_id
      left join shared_groups sg on sg.user_id = t.user_id
      left join shared_events se on se.user_id = t.user_id
    `;
  }

  async friendsAttendingCounts(
    viewerUserId: string,
    eventPublicIds: readonly string[],
  ): Promise<{ publicId: string; count: number }[]> {
    if (eventPublicIds.length === 0) return [];
    return this.database.sql<{ publicId: string; count: number }[]>`
      with ids as (
        select unnest(${eventPublicIds}::uuid[]) as public_id
      )
      select e.public_id as "publicId", count(distinct ep.user_id)::int as count
      from ids
      join events e on e.public_id = ids.public_id
      join event_participations ep
        on ep.event_id = e.id
       and ep.status in ('confirmed', 'checked_in')
       and ep.user_id <> ${viewerUserId}
      join friendships f
        on f.user_low_id = least(${viewerUserId}::uuid, ep.user_id)
       and f.user_high_id = greatest(${viewerUserId}::uuid, ep.user_id)
      where not exists (
        select 1 from user_blocks b
        where (b.blocker_user_id = ${viewerUserId} and b.blocked_user_id = ep.user_id)
           or (b.blocker_user_id = ep.user_id and b.blocked_user_id = ${viewerUserId})
      )
      group by e.public_id
    `;
  }

  async friendsInGroupCounts(
    viewerUserId: string,
    groupPublicIds: readonly string[],
  ): Promise<{ publicId: string; count: number }[]> {
    if (groupPublicIds.length === 0) return [];
    return this.database.sql<{ publicId: string; count: number }[]>`
      with ids as (
        select unnest(${groupPublicIds}::uuid[]) as public_id
      )
      select g.public_id as "publicId", count(distinct gm.user_id)::int as count
      from ids
      join groups g on g.public_id = ids.public_id
      join group_memberships gm
        on gm.group_id = g.id
       and gm.status = 'active'
       and gm.user_id <> ${viewerUserId}
      join friendships f
        on f.user_low_id = least(${viewerUserId}::uuid, gm.user_id)
       and f.user_high_id = greatest(${viewerUserId}::uuid, gm.user_id)
      where not exists (
        select 1 from user_blocks b
        where (b.blocker_user_id = ${viewerUserId} and b.blocked_user_id = gm.user_id)
           or (b.blocker_user_id = gm.user_id and b.blocked_user_id = ${viewerUserId})
      )
      group by g.public_id
    `;
  }
}

function requestSelect(): string {
  return `
    fr.public_id as "publicId",
    fr.requester_user_id as "requesterUserId",
    fr.recipient_user_id as "recipientUserId",
    fr.status,
    fr.responded_at as "respondedAt",
    fr.created_at as "createdAt",
    rp.username as "requesterUsername",
    rp.first_name as "requesterFirstName",
    rp.last_name as "requesterLastName",
    rp.hide_last_name as "requesterHideLastName",
    rp.avatar_key as "requesterAvatarKey",
    rpr.name as "requesterProvinceName",
    rd.name as "requesterDistrictName",
    ep.username as "recipientUsername",
    ep.first_name as "recipientFirstName",
    ep.last_name as "recipientLastName",
    ep.hide_last_name as "recipientHideLastName",
    ep.avatar_key as "recipientAvatarKey",
    epr.name as "recipientProvinceName",
    ed.name as "recipientDistrictName"
    from friend_requests fr
    inner join user_profiles rp on rp.user_id = fr.requester_user_id
    inner join user_profiles ep on ep.user_id = fr.recipient_user_id
    left join user_locations rul on rul.user_id = fr.requester_user_id and rul.is_active = true
    left join provinces rpr on rpr.id = rul.province_id
    left join districts rd on rd.id = rul.district_id
    left join user_locations eul on eul.user_id = fr.recipient_user_id and eul.is_active = true
    left join provinces epr on epr.id = eul.province_id
    left join districts ed on ed.id = eul.district_id
  `;
}
