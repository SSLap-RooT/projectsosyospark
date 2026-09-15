import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient, Sql, TransactionSql } from '@sosyospark/database';
import type { PassportVisibility, PassportShareState } from '@sosyospark/contracts';
import { randomUUID } from 'node:crypto';
import { DATABASE_CLIENT } from '../tokens.js';

export function isMissingPassportShareColumn(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== '42703')
    return false;
  const columns = ['passport_share_enabled', 'passport_share_id', 'passport_share_created_at'];
  if ('column_name' in error && typeof error.column_name === 'string')
    return columns.includes(error.column_name);
  // PostgreSQL undefined_column hataları her zaman column_name alanını doldurmaz.
  return (
    'message' in error &&
    typeof error.message === 'string' &&
    /^column "(?:p\.)?passport_share_(?:enabled|id|created_at)"(?: of relation "user_profiles")? does not exist$/.test(
      error.message,
    )
  );
}

export interface PassportCandidate {
  definitionId: string;
  code: string;
  title: string;
  earnedAt: Date | string;
  sourceType: string;
  sourceId: string;
}

@Injectable()
export class PassportRepository {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  // One query, distinct events, real verification only. Historical memberships survive leaving.
  private candidates(sql: Sql | TransactionSql, userId: string) {
    return sql<PassportCandidate[]>`
      with verified_events as (
        select distinct on (ci.event_id) ci.event_id, ci.id, ci.verified_at
        from event_participations ep
        join event_check_ins ci on ci.participation_id = ep.id and ci.event_id = ep.event_id
        where ep.user_id = ${userId} and ep.status = 'checked_in'
          and ci.attendance_level = 'verified' and ci.verified_at is not null
          and ci.verification_source in ('event_qr', 'event_code', 'organizer', 'ticket_scan')
        order by ci.event_id, ci.verified_at, ci.id
      ), ranked as (
        select id, verified_at, row_number() over (order by verified_at, event_id) as n
        from verified_events
      ), evidence as (
        select case n when 1 then 'first_event' when 5 then 'events_5' when 10 then 'events_10' end as code,
          verified_at as earned_at, 'event_check_in'::text as source_type, id as source_id
        from ranked where n in (1, 5, 10)
        union all
        (select 'first_group', gm.joined_at, 'group_membership', gm.id
          from group_memberships gm join groups g on g.id = gm.group_id
          where gm.user_id = ${userId} and g.approved_at is not null
          order by gm.joined_at, gm.id limit 1)
        union all
        (select 'first_hosted_event', e.completed_at, 'event_organizer', e.id
          from events e where e.organizer_user_id = ${userId} and e.organizer_type = 'user'
            and e.status = 'completed' and e.completed_at is not null
          order by e.completed_at, e.id limit 1)
      )
      select d.id as "definitionId", d.code, d.title, e.earned_at as "earnedAt",
        e.source_type as "sourceType", e.source_id as "sourceId"
      from evidence e join passport_stamp_definitions d on d.code = e.code and d.is_active
      where not exists (select 1 from user_passport_stamps s
        where s.user_id = ${userId} and s.stamp_definition_id = d.id)
      order by d.sort_order, d.code
    `;
  }

  async sync(userId: string, dryRun = false): Promise<PassportCandidate[]> {
    if (dryRun) return this.candidates(this.database.sql, userId);
    return this.database.sql.begin(async (tx) => {
      await tx`set local statement_timeout = '5s'`;
      await tx`set local lock_timeout = '2s'`;
      const candidates = await this.candidates(tx, userId);
      const awarded: PassportCandidate[] = [];
      for (const candidate of candidates) {
        const inserted = await tx`
          insert into user_passport_stamps
            (user_id, stamp_definition_id, earned_at, source_type, source_id)
          values (${userId}, ${candidate.definitionId}, ${new Date(candidate.earnedAt).toISOString()},
            ${candidate.sourceType}, ${candidate.sourceId})
          on conflict (user_id, stamp_definition_id) do nothing returning id
        `;
        if (inserted.length) awarded.push(candidate);
      }
      return awarded;
    });
  }

  async profile(username: string) {
    const [row] = await this.database.sql<
      {
        userId: string;
        username: string;
        firstName: string;
        lastName: string;
        hideLastName: boolean;
        avatarKey: string | null;
        memberSince: Date | string;
        visibility: PassportVisibility;
        birthDate: string | null;
        province: string | null;
        district: string | null;
      }[]
    >`
      select p.user_id as "userId", p.username, p.first_name as "firstName",
        p.last_name as "lastName", p.hide_last_name as "hideLastName",
        p.avatar_key as "avatarKey", u.created_at as "memberSince", p.passport_visibility as visibility,
        p.birth_date::text as "birthDate", pr.name as province, d.name as district
      from user_profiles p join users u on u.id = p.user_id
      left join user_locations ul on ul.user_id = p.user_id and ul.is_active
      left join provinces pr on pr.id = ul.province_id
      left join districts d on d.id = ul.district_id
      where p.normalized_username = ${username.toLowerCase()} and u.status = 'active'
      limit 1
    `;
    return row;
  }

  async stamps(userId: string, owner: boolean) {
    return this.database.sql<
      {
        code: string;
        title: string;
        description: string;
        iconKey: string;
        category: string;
        earnedAt: Date | string | null;
      }[]
    >`
      select d.code, d.title, d.description, d.icon_key as "iconKey", d.category,
        s.earned_at as "earnedAt"
      from passport_stamp_definitions d left join user_passport_stamps s
        on s.stamp_definition_id = d.id and s.user_id = ${userId}
      where (s.id is not null or (${owner} and d.is_active))
      order by d.sort_order, d.code
    `;
  }

  async setVisibility(userId: string, visibility: PassportVisibility) {
    await this.database.sql`
      update user_profiles set passport_visibility = ${visibility}, updated_at = now()
      where user_id = ${userId}
    `;
  }

  async shareState(userId: string): Promise<PassportShareState> {
    try {
      const [row] = await this.database.sql<PassportShareState[]>`
        select passport_share_enabled as enabled, passport_share_id as "shareId"
        from user_profiles where user_id = ${userId}
      `;
      return row ?? { enabled: false, shareId: null };
    } catch (error) {
      // Yalnız owner share-state okuması pre-0057 şemada güvenli şekilde kapanır.
      if (!isMissingPassportShareColumn(error)) throw error;
      return { enabled: false, shareId: null };
    }
  }

  async setShare(userId: string, enabled: boolean): Promise<PassportShareState | undefined> {
    // Tek UPDATE satır kilidiyle eşzamanlı enable işlemleri aynı linki korur.
    // Disable kimliği siler; sonraki enable CSPRNG ile yeni UUIDv4 üretir.
    const id = enabled ? randomUUID() : null;
    const [row] = await this.database.sql<PassportShareState[]>`
      update user_profiles set
        passport_share_enabled = ${enabled},
        passport_share_id = case when ${enabled} then coalesce(passport_share_id, ${id}::uuid) else null end,
        passport_share_created_at = case when ${enabled} then coalesce(passport_share_created_at, now()) else null end,
        updated_at = now()
      where user_id = ${userId}
      returning passport_share_enabled as enabled, passport_share_id as "shareId"
    `;
    return row;
  }

  async sharedProfile(shareId: string) {
    const [row] = await this.database.sql<
      {
        userId: string;
        displayName: string;
        avatarKey: string | null;
        memberSince: Date | string;
      }[]
    >`
      select p.user_id as "userId",
        case when p.hide_last_name then p.first_name else concat(p.first_name, ' ', p.last_name) end as "displayName",
        p.avatar_key as "avatarKey", u.created_at as "memberSince"
      from user_profiles p join users u on u.id = p.user_id
      where p.passport_share_enabled = true and p.passport_share_id = ${shareId}::uuid
        and u.status = 'active'
    `;
    return row;
  }

  async badges(userId: string) {
    return this.database.sql<
      {
        slug: string;
        title: string;
        earnedAt: Date | string;
        iconKey: string | null;
      }[]
    >`
      select bd.slug, bd.name_tr as title, ub.earned_at as "earnedAt", bd.icon_key as "iconKey"
      from user_badges ub join badge_definitions bd on bd.id = ub.badge_id
      where ub.user_id = ${userId} and bd.active = true
      order by ub.earned_at desc, ub.id desc limit 12
    `;
  }

  async attendance(userId: string) {
    // RSVP ve self-present dahil değil; geçmişin tamamı, etkinlik başına tek doğrulama.
    return this.database.sql<
      {
        title: string;
        startsAt: Date | string;
        verifiedAt: Date | string;
        venueName: string | null;
        province: string | null;
        district: string | null;
        shareDetails: boolean;
      }[]
    >`
      select e.title, e.starts_at as "startsAt", evidence.verified_at as "verifiedAt",
        e.venue_name as "venueName", pr.name as province, d.name as district,
        -- Event discovery requires an authenticated province/district scope.
        -- public_participant_list is NOT an anonymous publication consent.
        false as "shareDetails"
      from (
        select distinct on (ci.event_id) ci.event_id, ci.verified_at
        from event_participations ep
        join event_check_ins ci on ci.participation_id = ep.id and ci.event_id = ep.event_id
        where ep.user_id = ${userId} and ep.status = 'checked_in'
          and ci.attendance_level = 'verified' and ci.verified_at is not null
          and ci.verification_source in ('event_qr', 'event_code', 'organizer', 'ticket_scan')
        order by ci.event_id, ci.verified_at, ci.id
      ) evidence join events e on e.id = evidence.event_id
      left join provinces pr on pr.id = e.province_id
      left join districts d on d.id = e.district_id
      order by evidence.verified_at desc, e.id desc
    `;
  }

  async userPage(after: string | null, upper: string, limit: number) {
    return this.database.sql<{ id: string }[]>`
      select u.id from users u join user_profiles p on p.user_id = u.id
      where u.status = 'active' and (${after}::uuid is null or u.id > ${after}::uuid)
        and u.id <= ${upper}::uuid order by u.id limit ${limit}
    `;
  }

  async backfillScope() {
    const [row] = await this.database.sql<{ count: number; upper: string | null }[]>`
      select count(*)::int as count, max(u.id::text) as upper
      from users u join user_profiles p on p.user_id = u.id where u.status = 'active'
    `;
    return row ?? { count: 0, upper: null };
  }
}
