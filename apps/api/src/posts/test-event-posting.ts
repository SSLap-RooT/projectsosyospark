import type { DatabaseClient } from '@sosyospark/database';

export interface GrantedEventPosting {
  eventId: string;
  eventPublicId: string;
  slug: string;
}

export async function grantEventPosting(
  database: DatabaseClient,
  params: {
    userId: string;
    provinceId: string;
    districtId: string;
    attendance?: 'self_present' | 'verified' | 'registered';
    endsAt?: Date;
    title?: string;
  },
): Promise<GrantedEventPosting> {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const attendance = params.attendance ?? 'verified';
  const endsAt = params.endsAt ?? new Date(Date.now() + 2 * 60 * 60 * 1000);
  const startsAt = new Date(endsAt.getTime() - 2 * 60 * 60 * 1000);
  const registrationDeadline = new Date(startsAt.getTime() - 15 * 60 * 1000);
  const category = await database.sql<{ id: string }[]>`
    insert into event_categories (slug, name_key, position)
    values ('community', 'events.categories.community', 10)
    on conflict (slug) do update set slug = excluded.slug
    returning id
  `;
  const event = await database.sql<{ id: string; public_id: string; slug: string }[]>`
    insert into events (
      slug, title, description, category_id, organizer_type, organizer_user_id,
      province_id, district_id, scope, status, is_free, capacity, confirmed_count,
      starts_at, ends_at, registration_deadline, venue_name, published_at
    )
    values (
      ${`event-posting-${stamp}`},
      ${params.title ?? `Event posting ${stamp}`},
      'Event posting fixture',
      ${category[0]!.id}, 'user', ${params.userId}, ${params.provinceId}, ${params.districtId},
      'district', 'published', true, 20, 1, ${startsAt.toISOString()}, ${endsAt.toISOString()},
      ${registrationDeadline.toISOString()}, 'SosyoSpark fixture', now()
    )
    returning id, public_id, slug
  `;
  const participation = await database.sql<{ id: string }[]>`
    insert into event_participations (
      event_id, user_id, status, joined_at, confirmed_at, checked_in_at
    )
    values (
      ${event[0]!.id},
      ${params.userId},
      ${attendance === 'registered' ? 'confirmed' : 'checked_in'},
      now(),
      now(),
      ${attendance === 'registered' ? null : new Date().toISOString()}
    )
    returning id
  `;
  if (attendance !== 'registered') {
    await database.sql`
      insert into event_check_ins (
        event_id, participation_id, checked_in_by_user_id, checked_in_at,
        attendance_level, verification_source, self_present_at, verified_at
      )
      values (
        ${event[0]!.id},
        ${participation[0]!.id},
        ${params.userId},
        now(),
        ${attendance},
        ${attendance === 'verified' ? 'ticket_scan' : 'none'},
        now(),
        ${attendance === 'verified' ? new Date().toISOString() : null}
      )
    `;
  }
  return {
    eventId: event[0]!.id,
    eventPublicId: event[0]!.public_id,
    slug: event[0]!.slug,
  };
}
