import { gpsMapsUrl, type EventGps, type EventAttendanceMode } from '@sosyospark/contracts';
import { HttpException, Inject, Injectable } from '@nestjs/common';
import { isMemberEventStartAllowed, SMALL_EVENT_MAX_CAPACITY } from '@sosyospark/contracts';
import { notifyEventCancellation } from '@sosyospark/database';
import type {
  EventOrganizerType,
  EventHostingMode,
  EventParticipationStatus,
  EventScope,
  EventStatus,
  EventType,
  EventsCursorQuery,
  GroupMembershipRole,
  UpdateEventCategoryRequest,
  AdminEventsQuery,
} from '@sosyospark/contracts';
import type {
  DatabaseClient,
  PublicationNotification,
  Sql,
  TransactionSql,
} from '@sosyospark/database';
import { NotificationsService } from '../notifications/notifications.service.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { DATABASE_CLIENT } from '../tokens.js';
import {
  ATTENDANCE_WINDOW,
  assertEventTransitionAllowed,
  canAdminModerateEvent,
  canManageEventParticipants,
  canRejectPendingEvent,
  hasEventEnded,
} from './event-policy.js';
import { isMaterialHostingEventChange } from '../event-hosting/event-hosting.policy.js';

type AttendanceSql = Sql | TransactionSql;

export interface EventRow {
  id: string;
  publicId: string;
  creatorUserId: string | null;
  slug: string;
  title: string;
  description: string;
  categorySlug: string;
  categoryNameKey: string;
  organizerType: EventOrganizerType;
  organizerUserId: string | null;
  organizerGroupId: string | null;
  organizerUsername: string | null;
  organizerFirstName: string | null;
  organizerLastName: string | null;
  organizerHideLastName: boolean | null;
  organizerGroupSlug: string | null;
  organizerGroupName: string | null;
  provinceId: string;
  districtId: string | null;
  provinceName: string;
  districtName: string | null;
  provinceSlug: string;
  districtSlug: string | null;
  scope: EventScope;
  eventType: EventType;
  status: EventStatus;
  hostingMode: EventHostingMode;
  isFree: true;
  capacity: number;
  confirmedCount: number;
  waitlistCount: number;
  startsAt: Date | string;
  endsAt: Date | string;
  registrationDeadline: Date | string;
  venueName: string | null;
  addressText: string | null;
  mapsUrl: string | null;
  officialHostAssignmentPublicId: string | null;
  officialHostBusinessProfilePublicId: string | null;
  officialHostBusinessPublicId: string | null;
  officialHostBusinessSlug: string | null;
  officialHostLogoUrl: string | null;
  officialHostDisplayName: string | null;
  officialHostVenueName: string | null;
  officialHostAddressText: string | null;
  officialHostMapsUrl: string | null;
  officialHostProvinceName: string | null;
  officialHostDistrictName: string | null;
  officialHostParticipantBenefit: string | null;
  officialHostFacilities: unknown;
  summary: string | null;
  agendaText: string | null;
  participantNotes: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactUrl: string | null;
  publicParticipantList: boolean;
  coverKey: string | null;
  rejectionReason: string | null;
  submittedAt: Date | string | null;
  publishedAt: Date | string | null;
  cancelledAt: Date | string | null;
  cancellationReason: string | null;
  completedAt: Date | string | null;
  createdAt: Date | string;
  viewerGroupRole: GroupMembershipRole | null;
  viewerIsGroupRepresentative: boolean;
  viewerHasOrganizerGroup: boolean;
  hasHostingCommitment: boolean;
  viewerParticipationPublicId: string | null;
  viewerParticipationStatus: EventParticipationStatus | null;
  viewerWaitlistPosition: number | null;
  viewerJoinedAt: Date | string | null;
  viewerCheckedInAt: Date | string | null;
  gpsAttendance: EventGps | null;
  attendanceMode: 'self_present' | 'event_code' | 'organizer' | 'ticket';
  viewerAttendanceLevel: 'self_present' | 'verified' | null;
  viewerSelfPresentAt: Date | string | null;
  viewerVerifiedAt: Date | string | null;
  presentCount?: number;
  verifiedCount?: number;
}

export interface EventParticipantRow {
  publicId: string;
  userId?: string;
  username: string;
  firstName: string;
  lastName: string;
  hideLastName: boolean;
  avatarKey: string | null;
  status: EventParticipationStatus;
  waitlistPosition: number | null;
  joinedAt: Date | string;
  checkedInAt: Date | string | null;
  attendanceLevel?: 'none' | 'self_present' | 'verified';
}

export interface EventTicketRow {
  publicId: string;
  eventSlug: string;
  eventTitle: string;
  startsAt: Date | string;
  venueName: string | null;
  participationPublicId: string;
  issuedAt: Date | string;
  expiresAt: Date | string;
  usedAt: Date | string | null;
  revokedAt: Date | string | null;
  ownerUserId: string;
  tokenHash?: string;
}

@Injectable()
export class EventsRepository {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async categories() {
    return this.database.sql<{ slug: string; nameKey: string }[]>`
      select slug, name_key as "nameKey"
      from event_categories
      where active = true
      order by position asc, slug asc
    `;
  }

  async listAllCategories() {
    return this.database.sql<
      { slug: string; nameKey: string; active: boolean; position: number }[]
    >`
      select slug, name_key as "nameKey", active, position
      from event_categories
      order by position asc, slug asc
    `;
  }

  async categoryNameExists(nameKey: string, excludeSlug?: string) {
    const rows = await this.database.sql<{ exists: boolean }[]>`
      select exists (
        select 1
        from event_categories
        where lower(btrim(name_key)) = lower(btrim(${nameKey}))
          and (${excludeSlug ?? null}::text is null or slug <> ${excludeSlug ?? null})
      ) as exists
    `;
    return rows[0]?.exists ?? false;
  }

  async createCategory(params: { slug: string; nameKey: string; position: number; now: Date }) {
    const rows = await this.database.sql<{ slug: string }[]>`
      insert into event_categories (slug, name_key, active, position, created_at, updated_at)
      values (${params.slug}, ${params.nameKey}, true, ${params.position}, ${params.now.toISOString()}, ${params.now.toISOString()})
      on conflict do nothing
      returning slug
    `;
    return rows[0]?.slug ?? null;
  }

  async updateCategory(slug: string, values: UpdateEventCategoryRequest, now: Date) {
    const rows = await this.database.sql<{ slug: string }[]>`
      update event_categories
      set
        name_key = coalesce(${values.nameKey ?? null}, name_key),
        active = coalesce(${values.active ?? null}, active),
        position = coalesce(${values.position ?? null}, position),
        updated_at = ${now.toISOString()}
      where slug = ${slug}
      returning slug
    `;
    return rows[0]?.slug ?? null;
  }

  async nextCategoryPosition() {
    const rows = await this.database.sql<{ next: number }[]>`
      select coalesce(max(position), 0) + 1 as next from event_categories
    `;
    return Number(rows[0]?.next ?? 1);
  }

  async organizerGroups(userId: string) {
    return this.database.sql<
      {
        slug: string;
        name: string;
        avatarKey: string | null;
        authorization: 'owner' | 'admin' | 'group_representative';
      }[]
    >`
      select
        g.slug,
        g.name,
        g.avatar_key as "avatarKey",
        case
          when gm.role = 'owner' then 'owner'
          when gm.role = 'admin' then 'admin'
          else 'group_representative'
        end as authorization
      from groups g
      left join group_memberships gm
        on gm.group_id = g.id
        and gm.user_id = ${userId}
        and gm.status = 'active'
      where g.status = 'active'
        and gm.user_id is not null
        and (
          gm.role in ('owner', 'admin')
          or exists (
            select 1
            from community_role_assignments cra
            where cra.group_id = g.id
              and cra.user_id = ${userId}
              and cra.role = 'group_representative'
              and cra.active = true
              and cra.revoked_at is null
          )
        )
      order by g.name asc, g.slug asc
    `;
  }

  async searchVenues(scope: ViewerScope, query: string) {
    const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
    return this.database.sql<
      {
        publicId: string;
        displayName: string;
        addressText: string | null;
        districtName: string;
      }[]
    >`
      select op.public_id as "publicId", op.display_name as "displayName",
        op.address_text as "addressText", d.name as "districtName"
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      join districts d on d.id = op.district_id
      where o.type = 'business' and o.status = 'active' and op.status = 'active'
        and op.province_id = ${scope.provinceId}
        and op.display_name ilike ${pattern}
      order by (op.district_id = ${scope.districtId}) desc, op.display_name, op.public_id
      limit 10
    `;
  }

  async createEvent(params: {
    scope: ViewerScope;
    slug: string;
    title: string;
    description: string;
    categorySlug: string;
    organizerType: EventOrganizerType;
    groupSlug?: string;
    eventScope: EventScope;
    eventType: EventType;
    capacity: number;
    startsAt: Date;
    endsAt: Date;
    registrationDeadline: Date;
    hostingMode: EventHostingMode;
    venueName: string | null;
    addressText: string | null;
    mapsUrl: string | null;
    gpsAttendance?: EventGps | null;
    attendanceMode?: EventAttendanceMode;
    publicParticipantList: boolean;
    summary?: string | null;
    agendaText?: string | null;
    participantNotes?: string | null;
    contactName?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    contactUrl?: string | null;
    now: Date;
  }): Promise<
    | { publicId: string }
    | { error: 'category_not_found' | 'group_forbidden' | 'group_district_missing' }
  > {
    const timestamp = params.now.toISOString();
    const startsAt = params.startsAt.toISOString();
    const endsAt = params.endsAt.toISOString();
    const deadline = params.registrationDeadline.toISOString();
    return this.database.sql.begin(async (sql) => {
      const category = (
        await sql<{ id: string }[]>`
          select id from event_categories where slug = ${params.categorySlug} and active = true limit 1
        `
      )[0];
      if (!category) return { error: 'category_not_found' };

      let organizerUserId: string | null = params.scope.userId;
      let organizerGroupId: string | null = null;
      let provinceId = params.scope.provinceId;
      let districtId: string | null =
        params.eventScope === 'district' ? params.scope.districtId : null;
      let initialStatus: EventStatus = 'draft';

      if (params.organizerType === 'group') {
        const group = (
          await sql<
            {
              id: string;
              province_id: string;
              district_id: string | null;
              scope: EventScope;
              role: GroupMembershipRole;
            }[]
          >`
            select g.id, g.province_id, g.district_id, g.scope, gm.role
            from groups g
            join group_memberships gm on gm.group_id = g.id and gm.user_id = ${params.scope.userId} and gm.status = 'active'
            where g.slug = ${params.groupSlug ?? null} and g.status = 'active'
            limit 1
          `
        )[0];
        if (!group || (group.role !== 'owner' && group.role !== 'admin')) {
          const representative = (
            await sql<{ ok: boolean }[]>`
              select true as ok
              from community_role_assignments
              where user_id = ${params.scope.userId}
                and role = 'group_representative'
                and group_id = ${group?.id ?? null}
                and active = true
                and revoked_at is null
              limit 1
            `
          )[0];
          if (!group || !representative) return { error: 'group_forbidden' };
        }
        organizerUserId = null;
        organizerGroupId = group.id;
        provinceId = group.province_id;
        districtId = params.eventScope === 'district' ? group.district_id : null;
        if (params.eventScope === 'district' && !districtId) {
          return { error: 'group_district_missing' };
        }
      }

      if (params.organizerType === 'platform_admin') {
        initialStatus = 'published';
      }

      const event = (
        await sql<{ id: string; public_id: string }[]>`
          insert into events (
            slug, title, description, category_id, organizer_type, organizer_user_id, organizer_group_id,
            province_id, district_id, scope, event_type, status, hosting_mode, is_free, capacity, starts_at, ends_at,
            registration_deadline, venue_name, address_text, maps_url, gps_attendance,attendance_mode,public_participant_list,
            summary, agenda_text, participant_notes, contact_name, contact_phone, contact_email, contact_url,
            submitted_at, published_at, approved_by_user_id, created_at, updated_at
          )
          values (
            ${params.slug}, ${params.title}, ${params.description}, ${category.id},
            ${params.organizerType}, ${organizerUserId}, ${organizerGroupId},
            ${provinceId}, ${districtId}, ${params.eventScope}, ${params.eventType}, ${initialStatus}, ${params.hostingMode}, true, ${params.capacity},
            ${startsAt}, ${endsAt}, ${deadline}, ${params.venueName}, ${params.addressText},
            ${params.gpsAttendance ? gpsMapsUrl(params.gpsAttendance) : params.mapsUrl},${params.gpsAttendance ? JSON.stringify(params.gpsAttendance) : null}::jsonb,${params.attendanceMode ?? 'self_present'}, ${params.publicParticipantList},
            ${params.summary ?? null}, ${params.agendaText ?? null}, ${params.participantNotes ?? null},
            ${params.contactName ?? null}, ${params.contactPhone ?? null}, ${params.contactEmail ?? null},
            ${params.contactUrl ?? null},
            case when ${initialStatus} = 'pending_approval' then ${timestamp}::timestamptz else null end,
            case when ${initialStatus} = 'published' then ${timestamp}::timestamptz else null end,
            case when ${initialStatus} = 'published' then ${params.scope.userId}::uuid else null end,
            ${timestamp}, ${timestamp}
          )
          returning id, public_id
        `
      )[0];
      if (!event) return { error: 'category_not_found' };
      await sql`
        insert into event_status_history (event_id, from_status, to_status, actor_user_id, created_at)
        values (${event.id}, null, ${initialStatus}, ${params.scope.userId}, ${timestamp})
      `;
      return { publicId: event.public_id };
    });
  }

  async listVisible(
    scope: ViewerScope,
    params: {
      limit: number;
      cursor?: { startsAt: string; publicId: string };
      category?: string;
      timing?: EventsCursorQuery['timing'];
      recommended?: boolean;
      from?: string;
      to?: string;
      joined?: boolean;
      q?: string;
      window?: string;
    },
  ) {
    return this.database.sql<EventRow[]>`
      ${this.baseSelect(scope.userId)}
      where e.status = 'published'
        and e.ends_at > now()
        and (${params.q ?? null}::text is null or strpos(lower(translate(e.title,'İI','iı')),lower(translate(${params.q ?? null}::text,'İI','iı'))) > 0)
        and (${params.window === 'active'}=false or e.starts_at<=now())
        and (${params.window === 'today'}=false or (e.starts_at at time zone 'Europe/Istanbul')::date <= (now() at time zone 'Europe/Istanbul')::date)
        and (${params.window === 'weekend'}=false or (extract(isodow from e.starts_at at time zone 'Europe/Istanbul')>=6 and (e.starts_at at time zone 'Europe/Istanbul')::date < (now() at time zone 'Europe/Istanbul')::date+7))
        and (${params.window === 'available'}=false or (e.registration_deadline>now() and e.confirmed_count<e.capacity))
        and (${params.timing === 'active'} = false or e.starts_at <= now())
        and (${params.timing === 'upcoming'} = false or e.starts_at > now())
        and (${params.recommended ?? false} = false or viewer_matches_event_interests(${scope.userId}, e.id) or not exists (
          select 1 from events candidate join event_categories candidate_category on candidate_category.id = candidate.category_id
          where candidate.status = 'published' and candidate.ends_at > now()
            and candidate.province_id = ${scope.provinceId}
            and (candidate.scope = 'province' or candidate.district_id = ${scope.districtId})
            and (${params.timing === 'active'} = false or candidate.starts_at <= now())
            and (${params.timing === 'upcoming'} = false or candidate.starts_at > now())
            and (${params.category ?? null}::text is null or candidate_category.slug = ${params.category ?? null})
            and (${params.from ?? null}::timestamptz is null or candidate.starts_at >= ${params.from ?? null}::timestamptz)
            and (${params.to ?? null}::timestamptz is null or candidate.starts_at < ${params.to ?? null}::timestamptz)
            and (${params.joined ?? false} = false or exists (select 1 from event_participations joined where joined.event_id = candidate.id and joined.user_id = ${scope.userId} and joined.status in ('confirmed', 'waitlisted', 'checked_in')))
            and viewer_matches_event_interests(${scope.userId}, candidate.id)
        ))
        and e.province_id = ${scope.provinceId}
        and (e.scope = 'province' or (e.scope = 'district' and e.district_id = ${scope.districtId}))
        and (${params.category ?? null}::text is null or ec.slug = ${params.category ?? null})
        and (${params.from ?? null}::timestamptz is null or e.starts_at >= ${params.from ?? null}::timestamptz)
        and (${params.to ?? null}::timestamptz is null or e.starts_at < ${params.to ?? null}::timestamptz)
        and (${params.joined ?? false} = false or ep.status in ('confirmed', 'waitlisted', 'checked_in'))
        and (
          ${params.cursor?.startsAt ?? null}::timestamptz is null
          or e.starts_at > ${params.cursor?.startsAt ?? null}::timestamptz
          or (e.starts_at = ${params.cursor?.startsAt ?? null}::timestamptz and e.public_id < ${params.cursor?.publicId ?? null}::uuid)
        )
      order by e.starts_at asc, e.public_id desc
      limit ${params.limit}
    `;
  }

  async listDiscoverCalendar(
    scope: ViewerScope,
    params: {
      from: string;
      to: string;
      limit: number;
      category?: string;
      joined?: boolean;
      cursor?: { startsAt: string; publicId: string };
    },
  ) {
    return this.database.sql<EventRow[]>`
      ${this.baseSelect(scope.userId)}
      where e.status in ('published', 'completed')
        and e.province_id = ${scope.provinceId}
        and (e.scope = 'province' or (e.scope = 'district' and e.district_id = ${scope.districtId}))
        and (${params.category ?? null}::text is null or ec.slug = ${params.category ?? null})
        and e.starts_at >= ${params.from}::timestamptz
        and e.starts_at < ${params.to}::timestamptz
 and (${params.cursor?.startsAt ?? null}::timestamptz is null or e.starts_at>${params.cursor?.startsAt ?? null}::timestamptz or (e.starts_at=${params.cursor?.startsAt ?? null}::timestamptz and e.public_id<${params.cursor?.publicId ?? null}::uuid))
        and (${params.joined ?? false} = false or ep.status in ('confirmed', 'waitlisted', 'checked_in'))
      order by e.starts_at asc, e.public_id desc
      limit ${params.limit}
    `;
  }

  async findVisibleByPublicIds(scope: ViewerScope, publicIds: readonly string[]) {
    if (publicIds.length === 0) {
      return [];
    }
    return this.database.sql<EventRow[]>`
      ${this.baseSelect(scope.userId)}
      where e.status = 'published'
        and e.province_id = ${scope.provinceId}
        and (e.scope = 'province' or (e.scope = 'district' and e.district_id = ${scope.districtId}))
        and e.public_id = any(${publicIds}::uuid[])
    `;
  }

  async listMine(userId: string, limit: number, cursor?: { createdAt: string; publicId: string }) {
    return this.database.sql<EventRow[]>`
      ${this.baseSelect(userId)}
      where (
          e.organizer_user_id = ${userId}
          or egm.user_id = ${userId}
          or exists (
            select 1
            from community_role_assignments mine_cra
            where mine_cra.group_id = e.organizer_group_id
              and mine_cra.user_id = ${userId}
              and egm.user_id is not null
              and mine_cra.role = 'group_representative'
              and mine_cra.active = true
              and mine_cra.revoked_at is null
          )
          or ep.user_id = ${userId}
        )
        and (
          ${cursor?.createdAt ?? null}::timestamptz is null
          or (e.created_at, e.public_id) < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.publicId ?? null}::uuid)
        )
      order by e.created_at desc, e.public_id desc
      limit ${limit}
    `;
  }

  async listCalendar(
    userId: string,
    params: {
      limit: number;
      order: 'asc' | 'desc';
      cursor?: { startsAt: string; publicId: string };
      from?: string;
      to?: string;
    },
  ) {
    const ascending = params.order !== 'desc';
    return this.database.sql<EventRow[]>`
      ${this.baseSelect(userId)}
      where e.status in ('published', 'completed')
        and ep.status in ('confirmed', 'checked_in')
        and (${params.from ?? null}::timestamptz is null or e.starts_at >= ${params.from ?? null}::timestamptz)
        and (${params.to ?? null}::timestamptz is null or e.starts_at < ${params.to ?? null}::timestamptz)
        and (
          ${params.cursor?.startsAt ?? null}::timestamptz is null
          or (
            ${ascending} = true
            and (
              e.starts_at > ${params.cursor?.startsAt ?? null}::timestamptz
              or (e.starts_at = ${params.cursor?.startsAt ?? null}::timestamptz and e.public_id < ${params.cursor?.publicId ?? null}::uuid)
            )
          )
          or (
            ${ascending} = false
            and (
              e.starts_at < ${params.cursor?.startsAt ?? null}::timestamptz
              or (e.starts_at = ${params.cursor?.startsAt ?? null}::timestamptz and e.public_id < ${params.cursor?.publicId ?? null}::uuid)
            )
          )
        )
      order by
        case when ${ascending} then e.starts_at end asc,
        case when ${ascending} then null else e.starts_at end desc,
        e.public_id desc
      limit ${params.limit}
    `;
  }

  async listPendingForAdmin(
    scope: ViewerScope,
    limit: number,
    cursor?: { submittedAt: string; publicId: string },
  ) {
    return this.database.sql<EventRow[]>`
      ${this.baseSelect(scope.userId)}
      where e.status = 'pending_approval'
        and (
          ${scope.platformRole} = 'super_admin'
          or (${scope.platformRole} = 'province_admin' and e.province_id = ${scope.adminProvinceId})
          or (${scope.platformRole} = 'district_admin' and e.scope = 'district' and e.province_id = ${scope.adminProvinceId} and e.district_id = ${scope.adminDistrictId})
        )
        and (
          ${cursor?.submittedAt ?? null}::timestamptz is null
          or (e.submitted_at, e.public_id) < (${cursor?.submittedAt ?? null}::timestamptz, ${cursor?.publicId ?? null}::uuid)
        )
      order by e.submitted_at desc nulls last, e.public_id desc
      limit ${limit}
    `;
  }

  async listForAdmin(scope: ViewerScope, query: AdminEventsQuery) {
    return this.database.sql<EventRow[]>`
      ${this.baseSelect(scope.userId)}
      where (
        ${scope.platformRole} = 'super_admin'
        or (${scope.platformRole} = 'province_admin' and e.province_id = ${scope.adminProvinceId})
        or (${scope.platformRole} = 'district_admin' and e.scope = 'district' and e.province_id = ${scope.adminProvinceId} and e.district_id = ${scope.adminDistrictId})
      )
      and (${query.status ?? null}::text is null or e.status::text = ${query.status ?? null})
      and (${query.cursor ?? null}::uuid is null or e.public_id < ${query.cursor ?? null}::uuid)
      order by e.public_id desc limit ${query.limit + 1}
    `;
  }

  async findBySlugForViewer(scope: ViewerScope, slug: string, includeManaged = false) {
    const rows = await this.database.sql<EventRow[]>`
      ${this.baseSelect(scope.userId)}
      where e.slug = ${slug}
        and (
          (e.status in ('published', 'completed') and e.province_id = ${scope.provinceId}
            and (e.scope = 'province' or (e.scope = 'district' and e.district_id = ${scope.districtId})))
          or (${includeManaged} and (
            e.organizer_user_id = ${scope.userId}
            or egm.role in ('owner', 'admin')
            or exists (
              select 1
              from community_role_assignments managed_cra
              where managed_cra.group_id = e.organizer_group_id
                and managed_cra.user_id = ${scope.userId}
                and egm.user_id is not null
                and managed_cra.role = 'group_representative'
                and managed_cra.active = true
                and managed_cra.revoked_at is null
            )
          ))
          or (${includeManaged} and (
            ${scope.platformRole} = 'super_admin'
            or (${scope.platformRole} = 'province_admin' and e.province_id = ${scope.adminProvinceId})
            or (${scope.platformRole} = 'district_admin' and e.scope = 'district' and e.province_id = ${scope.adminProvinceId} and e.district_id = ${scope.adminDistrictId})
          ))
        )
      limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    return this.withAttendanceSummary(row);
  }

  async findByPublicIdForAdmin(publicId: string, adminUserId: string) {
    const rows = await this.database.sql<EventRow[]>`
      ${this.baseSelect(adminUserId)}
      where e.public_id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async updateEvent(
    slug: string,
    values: Record<string, unknown>,
    scope: ViewerScope,
    now: Date,
    adminManaged = false,
  ) {
    const timestamp = now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const category = values.categorySlug
        ? (
            await sql<{ id: string }[]>`
              select id from event_categories where slug = ${values.categorySlug as string} and active = true limit 1
            `
          )[0]
        : null;
      if (values.categorySlug && !category) return null;
      const current = (
        await sql<
          EventRow[]
        >`${this.baseSelect(scope.userId)} where e.slug = ${slug} for update of e`
      )[0];
      if (!current) return null;
      const admin = canAdminModerateEvent(scope, current);
      if (adminManaged && !admin) throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
      if (!canManageEventParticipants(scope, current))
        throw new HttpException({ code: 'EVENT_NOT_FOUND' }, 404);
      if (hasEventEnded(current, now)) return 'event_ended';
      if (['cancelled', 'suspended'].includes(current.status))
        throw new HttpException({ code: 'EVENT_READ_ONLY' }, 409);
      const gps =
        values.gpsAttendance === undefined
          ? current.gpsAttendance
          : (values.gpsAttendance as EventGps | null);
      if (
        gps &&
        ((values.hostingMode ?? current.hostingMode) !== 'direct_venue' ||
          (values.attendanceMode ?? current.attendanceMode) !== 'event_code')
      )
        throw new HttpException({ code: 'GPS_DIRECT_VENUE_REQUIRED' }, 400);
      const before = current.gpsAttendance;
      if (
        current.status === 'published' &&
        (before || gps) &&
        new Date(current.startsAt).getTime() - 900000 <= now.getTime() &&
        (before?.mode !== gps?.mode ||
          before?.latitude !== gps?.latitude ||
          before?.longitude !== gps?.longitude ||
          before?.radius !== gps?.radius)
      )
        throw new HttpException({ code: 'EVENT_GPS_LOCKED' }, 409);
      if (gps) values.mapsUrl = gpsMapsUrl(gps);
      const dateChanged = (key: 'startsAt' | 'endsAt' | 'registrationDeadline') =>
        values[key] instanceof Date &&
        (values[key] as Date).getTime() !== new Date(current[key]).getTime();
      const scheduleChanged =
        dateChanged('startsAt') || dateChanged('endsAt') || dateChanged('registrationDeadline');
      const capacityChanged =
        typeof values.capacity === 'number' && values.capacity !== Number(current.capacity);
      if (current.eventType === 'instant' && scheduleChanged)
        throw new HttpException({ code: 'EVENT_INSTANT_TIME_EDIT_REJECTED' }, 409);
      // Re-read after acquiring the event lock. Offer/assignment writers acquire this lock too.
      const [commitment] = await sql<{ exists: boolean }[]>`
        select exists (
          select 1 from auction_bids ab join event_auctions ea on ea.id = ab.auction_id
          where ea.event_id = ${current.id}
          union all
          select 1 from event_host_assignments where event_id = ${current.id}
        ) as exists
      `;
      if (!admin && (scheduleChanged || capacityChanged) && commitment?.exists)
        throw new HttpException({ code: 'EVENT_HOSTING_EDIT_LOCKED' }, 409);
      if (
        !admin &&
        current.status === 'published' &&
        ((values.scope !== undefined && values.scope !== current.scope) ||
          (values.hostingMode !== undefined && values.hostingMode !== current.hostingMode))
      )
        throw new HttpException({ code: 'EVENT_PUBLISHED_CRITICAL_EDIT_REJECTED' }, 409);
      const simpleMember =
        scope.platformRole === 'standard_user' &&
        !current.viewerHasOrganizerGroup &&
        current.organizerType === 'user';
      if (capacityChanged) {
        if (
          (current.eventType === 'instant' || simpleMember) &&
          Number(values.capacity) > SMALL_EVENT_MAX_CAPACITY
        )
          throw new HttpException({ code: 'EVENT_CAPACITY_MAX_FOUR' }, 400);
        if (Number(values.capacity) < Number(current.confirmedCount))
          throw new HttpException({ code: 'EVENT_CAPACITY_BELOW_PARTICIPANTS' }, 409);
      }
      if (scheduleChanged) {
        const startsAt =
          values.startsAt instanceof Date ? values.startsAt : new Date(current.startsAt);
        const endsAt = values.endsAt instanceof Date ? values.endsAt : new Date(current.endsAt);
        if (simpleMember) values.registrationDeadline = startsAt;
        const deadline =
          values.registrationDeadline instanceof Date
            ? values.registrationDeadline
            : new Date(current.registrationDeadline);
        if (endsAt <= startsAt) throw new HttpException({ code: 'EVENT_ENDS_BEFORE_START' }, 400);
        if (deadline > startsAt)
          throw new HttpException({ code: 'EVENT_REGISTRATION_AFTER_START' }, 400);
        if (simpleMember && !isMemberEventStartAllowed(startsAt, now))
          throw new HttpException({ code: 'EVENT_MEMBER_START_OUT_OF_RANGE' }, 400);
      }
      const districtId =
        values.scope === 'district'
          ? scope.districtId
          : values.scope === 'province'
            ? null
            : current.districtId;
      const hostingMaterialChange = isMaterialHostingEventChange(current, {
        ...(values.startsAt instanceof Date ? { startsAt: values.startsAt } : {}),
        ...(values.endsAt instanceof Date ? { endsAt: values.endsAt } : {}),
        ...(typeof values.capacity === 'number' ? { capacity: values.capacity } : {}),
        ...(typeof values.hostingMode === 'string'
          ? { hostingMode: values.hostingMode as EventHostingMode }
          : {}),
        ...(Object.prototype.hasOwnProperty.call(values, 'scope') ? { districtId } : {}),
      });
      const affectedAssignments = hostingMaterialChange
        ? await sql<
            {
              public_id: string;
              organization_id: string;
              participant_benefit: string | null;
              official_venue: Record<string, unknown>;
            }[]
          >`
            select eha.public_id, op.organization_id,
              eha.participant_benefit_snapshot as participant_benefit,
              eha.official_venue_snapshot as official_venue
            from event_host_assignments eha
            join organization_profiles op on op.id = eha.organization_profile_id
            where eha.event_id = ${current.id} and eha.status = 'active'
            for update of eha
          `
        : [];
      const rows = await sql<{ public_id: string }[]>`
        update events
        set
          title = coalesce(${(values.title as string | undefined) ?? null}, title),
          description = coalesce(${(values.description as string | undefined) ?? null}, description),
          category_id = coalesce(${category?.id ?? null}::uuid, category_id),
          scope = coalesce(${(values.scope as EventScope | undefined) ?? null}::event_scope, scope),
          district_id = ${districtId},
          capacity = coalesce(${(values.capacity as number | undefined) ?? null}, capacity),
          starts_at = coalesce(${(values.startsAt as Date | undefined)?.toISOString() ?? null}::timestamptz, starts_at),
          ends_at = coalesce(${(values.endsAt as Date | undefined)?.toISOString() ?? null}::timestamptz, ends_at),
          registration_deadline = coalesce(${(values.registrationDeadline as Date | undefined)?.toISOString() ?? null}::timestamptz, registration_deadline),
          hosting_mode = coalesce(${(values.hostingMode as EventHostingMode | undefined) ?? null}::event_hosting_mode, hosting_mode),
          venue_name = ${Object.prototype.hasOwnProperty.call(values, 'venueName') ? (values.venueName as string | null) : current.venueName},
          address_text = ${Object.prototype.hasOwnProperty.call(values, 'addressText') ? (values.addressText as string | null) : current.addressText},
          maps_url = ${Object.prototype.hasOwnProperty.call(values, 'mapsUrl') ? (values.mapsUrl as string | null) : current.mapsUrl},
          summary = ${Object.prototype.hasOwnProperty.call(values, 'summary') ? (values.summary as string | null) : current.summary},
          agenda_text = ${Object.prototype.hasOwnProperty.call(values, 'agendaText') ? (values.agendaText as string | null) : current.agendaText},
          participant_notes = ${Object.prototype.hasOwnProperty.call(values, 'participantNotes') ? (values.participantNotes as string | null) : current.participantNotes},
          contact_name = ${Object.prototype.hasOwnProperty.call(values, 'contactName') ? (values.contactName as string | null) : current.contactName},
          contact_phone = ${Object.prototype.hasOwnProperty.call(values, 'contactPhone') ? (values.contactPhone as string | null) : current.contactPhone},
          contact_email = ${Object.prototype.hasOwnProperty.call(values, 'contactEmail') ? (values.contactEmail as string | null) : current.contactEmail},
          contact_url = ${Object.prototype.hasOwnProperty.call(values, 'contactUrl') ? (values.contactUrl as string | null) : current.contactUrl},
          public_participant_list = coalesce(${(values.publicParticipantList as boolean | undefined) ?? null}, public_participant_list),
          gps_attendance=${gps ? JSON.stringify(gps) : null}::jsonb,
          attendance_mode = coalesce(${(values.attendanceMode as string | undefined) ?? null}::event_attendance_mode, attendance_mode),
          updated_at = ${timestamp}
        where id = ${current.id}
          and status <> 'completed' and ends_at > clock_timestamp()
          and ends_at > ${timestamp}::timestamptz
        returning public_id
      `;
      if (!rows[0]) return 'event_ended';
      if (adminManaged) {
        await sql`
          insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (${scope.userId}, 'event.update', 'event', ${current.publicId},
            ${JSON.stringify({ fields: Object.keys(values), provinceId: current.provinceId, districtId: current.districtId })}::jsonb,
            ${auditScopeColumns(sql, scope.userId)})
        `;
      }
      for (const assignment of affectedAssignments) {
        const venue = assignment.official_venue ?? {};
        const metadata = {
          action: 'hosting.official_host.material_change',
          assignmentPublicId: assignment.public_id,
          registeredParticipantCount: current.confirmedCount,
          participantCountLabel: 'Kayıtlı katılımcı',
          event: {
            publicId: current.publicId,
            slug: current.slug,
            title: typeof values.title === 'string' ? values.title : current.title,
            startsAt: (values.startsAt instanceof Date
              ? values.startsAt
              : new Date(current.startsAt)
            ).toISOString(),
            endsAt: (values.endsAt instanceof Date
              ? values.endsAt
              : new Date(current.endsAt)
            ).toISOString(),
          },
          business: {
            publicId: venue.businessPublicId ?? null,
            profilePublicId: venue.businessProfilePublicId ?? null,
            name: venue.displayName ?? null,
          },
          venue: {
            name: venue.venueName ?? null,
            addressText: venue.addressText ?? null,
            provinceName: venue.provinceName ?? null,
            districtName: venue.districtName ?? null,
          },
          participantBenefit: assignment.participant_benefit,
        };
        await sql`
          insert into notifications (
            recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
            title_key, message_key, metadata_json, dedupe_key
          )
          select recipients.user_id, ${scope.userId}, 'event_update', 'event', ${current.publicId},
            'notifications.event_update.title', 'notifications.event_update.message',
            ${JSON.stringify(metadata)}::jsonb,
            ${`hosting.official_host.material_change:${assignment.public_id}:${timestamp}:`} || recipients.user_id::text
          from (
            select ep.user_id
            from event_participations ep
            where ep.event_id = ${current.id}
              and ep.status in ('confirmed', 'waitlisted', 'checked_in')
            union
            select om.user_id
            from organization_memberships om
            where om.organization_id = ${assignment.organization_id}
              and om.status = 'active' and om.role in ('owner', 'admin')
          ) recipients
          where recipients.user_id <> ${scope.userId}
          on conflict (recipient_user_id, dedupe_key) do nothing
        `;
        await sql`
          insert into admin_audit_events (
            actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id
          ) values (
            ${scope.userId}, 'hosting.assignment.reevaluation_required',
            'event_host_assignment', ${assignment.public_id}, ${JSON.stringify(metadata)}::jsonb,
            ${auditScopeColumns(sql, scope.userId)}
          )
        `;
      }
      return rows[0]?.public_id ?? null;
    });
  }

  async endInstantEvent(eventId: string, now: Date) {
    const timestamp = now.toISOString();
    const rows = await this.database.sql<{ public_id: string }[]>`
      update events
      set ends_at = ${timestamp},
          registration_deadline = ${timestamp},
          updated_at = ${timestamp}
      where id = ${eventId}
        and event_type = 'instant'
        and status = 'published'
        and ends_at > ${timestamp}
      returning public_id
    `;
    return rows[0]?.public_id ?? null;
  }

  async transitionEvent(params: {
    eventId: string;
    actorUserId: string;
    toStatus: EventStatus;
    reason?: string;
    now: Date;
    fromStatus: EventStatus;
    directPublish: boolean;
    adminScope?: ViewerScope;
    sideEffects?: (sql: TransactionSql) => Promise<void>;
  }) {
    const timestamp = params.now.toISOString();
    let delivered: PublicationNotification[] = [];
    const result = await this.database.sql.begin(async (sql) => {
      const current = (
        await sql<
          EventRow[]
        >`${this.baseSelect(params.actorUserId)} where e.id = ${params.eventId} for update of e`
      )[0];
      if (!current) return false;
      if (params.adminScope && !canAdminModerateEvent(params.adminScope, current)) {
        throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
      }
      const allowEnded =
        params.toStatus === 'completed' ||
        canRejectPendingEvent(params.adminScope, current, params.toStatus);
      if (!allowEnded && hasEventEnded(current)) {
        throw new HttpException({ code: 'EVENT_ENDED_READ_ONLY' }, 409);
      }
      if (
        current.status !== params.fromStatus ||
        !assertEventTransitionAllowed({
          from: current.status,
          to: params.toStatus,
          isDirectPlatformAdminPublish: params.directPublish,
        })
      ) {
        throw new HttpException({ code: 'EVENT_INVALID_TRANSITION' }, 409);
      }
      // Hosting, ledger reversals, status, tickets, history and audit share this transaction.
      await params.sideEffects?.(sql);
      const changed = await sql<{ id: string }[]>`
        update events
        set status = ${params.toStatus},
            rejection_reason = case when ${params.toStatus} in ('rejected', 'changes_requested') then ${params.reason ?? null} when ${params.toStatus} = 'published' then null else rejection_reason end,
            cancellation_reason = case when ${params.toStatus} = 'cancelled' then ${params.reason ?? null} else cancellation_reason end,
            submitted_at = case when ${params.toStatus} = 'pending_approval' then ${timestamp} else submitted_at end,
            published_at = case when ${params.toStatus} = 'published' then ${timestamp} else published_at end,
            approved_by_user_id = case when ${params.toStatus} = 'published' then ${params.actorUserId}::uuid else approved_by_user_id end,
            cancelled_at = case when ${params.toStatus} = 'cancelled' then ${timestamp} else cancelled_at end,
            completed_at = case when ${params.toStatus} = 'completed' then ${timestamp} else completed_at end,
            updated_at = ${timestamp}
        where id = ${params.eventId}
          and (${allowEnded} or ends_at > clock_timestamp())
        returning id
      `;
      // If refund processing crosses the end boundary, roll it back as well.
      if (!changed[0]) throw new HttpException({ code: 'EVENT_ENDED_READ_ONLY' }, 409);
      if (params.toStatus === 'cancelled') {
        await sql`
          update event_tickets
          set revoked_at = coalesce(revoked_at, ${timestamp}), revoke_reason = coalesce(revoke_reason, 'event_cancelled')
          where event_id = ${params.eventId} and used_at is null and revoked_at is null
        `;
        await notifyEventCancellation(sql, params.eventId, params.actorUserId);
      }
      await sql`
        insert into event_status_history (event_id, from_status, to_status, actor_user_id, reason, created_at)
        values (${params.eventId}, ${current.status}, ${params.toStatus}, ${params.actorUserId}, ${params.reason ?? null}, ${timestamp})
      `;
      if (params.adminScope) {
        await sql`
          insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (${params.actorUserId}, ${params.toStatus === 'cancelled' ? 'event.cancel' : 'event.moderate'}, 'event', ${current.publicId},
            ${JSON.stringify({ reason: params.reason, fromStatus: current.status, toStatus: params.toStatus, provinceId: current.provinceId, districtId: current.districtId })}::jsonb,
            ${auditScopeColumns(sql, params.actorUserId)})
        `;
        if (
          ['published', 'changes_requested', 'rejected', 'cancelled', 'suspended'].includes(
            params.toStatus,
          )
        ) {
          const managers = await sql<{ user_id: string }[]>`
            select user_id from group_memberships
            where group_id = ${current.organizerGroupId} and status = 'active' and role in ('owner', 'admin')
            union
            select cra.user_id from community_role_assignments cra
            join group_memberships gm on gm.group_id = cra.group_id
              and gm.user_id = cra.user_id and gm.status = 'active'
            where cra.group_id = ${current.organizerGroupId} and cra.role = 'group_representative'
              and cra.active = true and cra.revoked_at is null
          `;
          delivered = await this.notifications.createDecisionInTransaction(sql, {
            recipientUserIds: [
              current.creatorUserId,
              current.organizerUserId,
              ...managers.map((row) => row.user_id),
            ].filter((id): id is string => typeof id === 'string'),
            actorUserId: params.actorUserId,
            type: 'event_update',
            entityType: 'event',
            entityPublicId: current.publicId,
            decision: params.toStatus,
            reason: params.reason ?? null,
            title: current.title,
            targetPath: `/etkinlikler/${current.slug}/yonet`,
            dedupeKey: `event-review:${current.publicId}:${params.toStatus}:${timestamp}`,
          });
        }
      }
      return true;
    });
    this.notifications.announceCommitted(delivered);
    return result;
  }

  async joinEvent(params: {
    eventSlug: string;
    userId: string;
    ticketPublicId: string;
    tokenHash: string;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const event = (
        await sql<
          {
            id: string;
            status: EventStatus;
            capacity: number;
            confirmed_count: number;
            waitlist_count: number;
            starts_at: Date | string;
            ends_at: Date | string;
            registration_deadline: Date | string;
            event_type: EventType;
          }[]
        >`select id, status, capacity, confirmed_count, waitlist_count, starts_at, ends_at, registration_deadline, event_type
          from events where slug = ${params.eventSlug} for update`
      )[0];
      if (!event) return { ok: false as const, reason: 'not_found' as const };
      const now = params.now;
      if (
        event.status !== 'published' ||
        (event.event_type === 'scheduled'
          ? new Date(event.starts_at) <= now
          : new Date(event.starts_at) > now || new Date(event.ends_at) <= now) ||
        new Date(event.registration_deadline) < now
      ) {
        return { ok: false as const, reason: 'closed' as const };
      }
      const existing = (
        await sql<{ id: string; public_id: string; status: EventParticipationStatus }[]>`
          select id, public_id, status from event_participations
          where event_id = ${event.id} and user_id = ${params.userId}
            and status in ('confirmed', 'waitlisted', 'checked_in')
          limit 1
        `
      )[0];
      if (existing)
        return {
          ok: true as const,
          participationPublicId: existing.public_id,
          status: existing.status,
        };

      const isConfirmed = Number(event.confirmed_count) < Number(event.capacity);
      const nextWaitlistPosition = Number(event.waitlist_count) + 1;
      const status: EventParticipationStatus = isConfirmed ? 'confirmed' : 'waitlisted';
      const participation = (
        await sql<{ id: string; public_id: string }[]>`
          insert into event_participations (
            event_id, user_id, status, waitlist_position, joined_at, confirmed_at, created_at, updated_at
          )
          values (
            ${event.id}, ${params.userId}, ${status},
            ${isConfirmed ? null : nextWaitlistPosition}, ${timestamp},
            ${isConfirmed ? timestamp : null}, ${timestamp}, ${timestamp}
          )
          returning id, public_id
        `
      )[0];
      if (!participation) return { ok: false as const, reason: 'not_found' as const };
      await sql`
        update events
        set confirmed_count = confirmed_count + ${isConfirmed ? 1 : 0},
            waitlist_count = waitlist_count + ${isConfirmed ? 0 : 1},
            updated_at = ${timestamp}
        where id = ${event.id}
      `;
      if (isConfirmed) {
        await sql`
          insert into event_tickets (public_id, event_id, participation_id, token_hash, issued_at, expires_at, created_at)
          values (${params.ticketPublicId}, ${event.id}, ${participation.id}, ${params.tokenHash}, ${timestamp}, ${new Date(event.ends_at).toISOString()}, ${timestamp})
        `;
      } else {
        await sql`
          with ordered as (
            select id, row_number() over (order by joined_at asc, public_id asc) as rn
            from event_participations
            where event_id = ${event.id} and status = 'waitlisted'
          )
          update event_participations ep
          set waitlist_position = ordered.rn
          from ordered
          where ep.id = ordered.id
        `;
      }
      return { ok: true as const, participationPublicId: participation.public_id, status };
    });
  }

  async cancelParticipation(params: {
    eventSlug: string;
    participationPublicId: string;
    actorUserId: string;
    admin: boolean;
    self: boolean;
    promotionTicketPublicId?: string;
    promotionTokenHash?: string;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const target = (
        await sql<{ id: string; event_id: string; status: EventParticipationStatus }[]>`
          select ep.id, ep.event_id, ep.status
          from event_participations ep
          join events e on e.id = ep.event_id
          where e.slug = ${params.eventSlug} and ep.public_id = ${params.participationPublicId}
            and (${params.self} = false or (ep.user_id = ${params.actorUserId} and e.status='published' and
 (case when e.event_type='instant' then e.ends_at else e.starts_at end)>clock_timestamp()
 and not exists (select 1 from event_check_ins ci where ci.participation_id=ep.id and ci.verified_at is not null)))
          for update
        `
      )[0];
      if (!target || !['confirmed', 'waitlisted', 'checked_in'].includes(target.status))
        return false;
      if (params.self && target.status === 'checked_in') return false;
      const nextStatus = params.self
        ? 'cancelled_by_participant'
        : params.admin
          ? 'cancelled_by_admin'
          : 'cancelled_by_organizer';
      await sql`
        update event_participations
        set status = ${nextStatus}, waitlist_position = null, cancelled_at = ${timestamp}, updated_at = ${timestamp}
        where id = ${target.id}
      `;
      await sql`
        update event_tickets
        set revoked_at = coalesce(revoked_at, ${timestamp}), revoke_reason = coalesce(revoke_reason, ${nextStatus})
        where participation_id = ${target.id} and used_at is null and revoked_at is null
      `;
      if (target.status === 'waitlisted') {
        await sql`update events set waitlist_count = greatest(waitlist_count - 1, 0), updated_at = ${timestamp} where id = ${target.event_id}`;
        await sql`
          with ordered as (
            select id, row_number() over (order by joined_at asc, public_id asc) as rn
            from event_participations
            where event_id = ${target.event_id} and status = 'waitlisted'
          )
          update event_participations ep
          set waitlist_position = ordered.rn
          from ordered
          where ep.id = ordered.id
        `;
        return true;
      }
      await sql`update events set confirmed_count = greatest(confirmed_count - 1, 0), updated_at = ${timestamp} where id = ${target.event_id}`;
      const promoted = (
        await sql<{ id: string; ends_at: Date | string }[]>`
          select ep.id, e.ends_at
          from event_participations ep
          join events e on e.id = ep.event_id
          where ep.event_id = ${target.event_id} and ep.status = 'waitlisted'
          and e.status='published' and e.ends_at>clock_timestamp()
          order by ep.joined_at asc, ep.public_id asc
          limit 1
          for update skip locked
        `
      )[0];
      if (promoted && params.promotionTicketPublicId && params.promotionTokenHash) {
        await sql`
          update event_participations
          set status = 'confirmed', waitlist_position = null, confirmed_at = ${timestamp}, updated_at = ${timestamp}
          where id = ${promoted.id}
        `;
        await sql`
          insert into event_tickets (public_id, event_id, participation_id, token_hash, issued_at, expires_at, created_at)
          values (${params.promotionTicketPublicId}, ${target.event_id}, ${promoted.id}, ${params.promotionTokenHash}, ${timestamp}, ${new Date(promoted.ends_at).toISOString()}, ${timestamp})
        `;
        await sql`
          insert into notifications (recipient_user_id,actor_user_id,type,entity_type,entity_public_id,title_key,message_key,metadata_json,dedupe_key)
 select ep.user_id,null,'event_update','event',e.public_id,'notifications.event_update.title','notifications.event_update.message',
 jsonb_build_object('action','event.promoted','eventSlug',e.slug,'eventTitle',e.title,'ticketId',${params.promotionTicketPublicId}::text,'startsAt',e.starts_at,'venue',e.venue_name),
 'event.promoted:' || ep.public_id::text || ':' || ${params.promotionTicketPublicId}::text
 from event_participations ep join events e on e.id=ep.event_id left join notification_preferences pref on pref.user_id=ep.user_id
 where ep.id=${promoted.id} and coalesce(pref.event_update,true)
 on conflict (recipient_user_id,dedupe_key) do nothing
 `;
        await sql`
          update events
          set confirmed_count = confirmed_count + 1, waitlist_count = greatest(waitlist_count - 1, 0), updated_at = ${timestamp}
          where id = ${target.event_id}
        `;
        await sql`
          with ordered as (
            select id, row_number() over (order by joined_at asc, public_id asc) as rn
            from event_participations
            where event_id = ${target.event_id} and status = 'waitlisted'
          )
          update event_participations ep
          set waitlist_position = ordered.rn
          from ordered
          where ep.id = ordered.id
        `;
      }
      return true;
    });
  }

  async listParticipants(
    slug: string,
    userId: string,
    status: 'confirmed' | 'waitlisted',
    limit: number,
    cursor?: { joinedAt: string; publicId: string },
  ) {
    return this.database.sql<EventParticipantRow[]>`
      select ep.public_id as "publicId", up.username, up.first_name as "firstName",
        up.last_name as "lastName", up.hide_last_name as "hideLastName", up.avatar_key as "avatarKey",
        ep.status, ep.waitlist_position as "waitlistPosition", ep.joined_at as "joinedAt",
        ep.checked_in_at as "checkedInAt",
        coalesce(eci.attendance_level::text, 'none') as "attendanceLevel"
      from event_participations ep
      join events e on e.id = ep.event_id
      join user_profiles up on up.user_id = ep.user_id
      left join event_check_ins eci on eci.participation_id = ep.id
      left join group_memberships egm on egm.group_id = e.organizer_group_id and egm.user_id = ${userId} and egm.status = 'active'
      where e.slug = ${slug}
        and (
          (${status} = 'confirmed' and ep.status in ('confirmed', 'checked_in'))
          or ep.status = ${status}
        )
        and (e.public_participant_list = true or e.organizer_user_id = ${userId} or egm.role in ('owner', 'admin'))
        and (
          ${cursor?.joinedAt ?? null}::timestamptz is null
          or (ep.joined_at, ep.public_id) > (${cursor?.joinedAt ?? null}::timestamptz, ${cursor?.publicId ?? null}::uuid)
        )
      order by ep.joined_at asc, ep.public_id asc
      limit ${limit}
    `;
  }

  async participationForUser(slug: string, userId: string) {
    const rows = await this.database.sql<
      {
        publicId: string;
        eventSlug: string;
        eventTitle: string;
        status: EventParticipationStatus;
        waitlistPosition: number | null;
        joinedAt: Date | string;
        checkedInAt: Date | string | null;
      }[]
    >`
      select ep.public_id as "publicId", e.slug as "eventSlug", e.title as "eventTitle",
        ep.status, ep.waitlist_position as "waitlistPosition", ep.joined_at as "joinedAt",
        ep.checked_in_at as "checkedInAt"
      from event_participations ep
      join events e on e.id = ep.event_id
      where e.slug = ${slug} and ep.user_id = ${userId}
        and ep.status in ('confirmed', 'waitlisted', 'checked_in')
      limit 1
    `;
    return rows[0] ?? null;
  }

  async listTickets(
    userId: string,
    limit: number,
    cursor?: { startsAt: string; publicId: string },
  ) {
    return this.database.sql<EventTicketRow[]>`
      ${this.ticketSelect()}
      where ep.user_id = ${userId}
        and (
          ${cursor?.startsAt ?? null}::timestamptz is null
          or (e.starts_at, et.public_id) < (${cursor?.startsAt ?? null}::timestamptz, ${cursor?.publicId ?? null}::uuid)
        )
      order by e.starts_at desc, et.public_id desc
      limit ${limit}
    `;
  }

  async ticketByPublicId(publicId: string, userId: string, includeTokenHash = false) {
    const rows = await this.database.sql<EventTicketRow[]>`
      ${this.ticketSelect(includeTokenHash)}
      where et.public_id = ${publicId} and ep.user_id = ${userId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  async openCheckInSession(params: {
    eventId: string;
    officialHostAssignmentPublicId: string | null;
    actorUserId: string;
    openedAt: Date;
    closesAt: Date;
  }) {
    const openedAt = params.openedAt.toISOString();
    const closesAt = params.closesAt.toISOString();
    const rows = await this.database.sql<
      {
        publicId: string;
        officialHostAssignmentPublicId: string | null;
        openedAt: Date | string;
        closesAt: Date | string;
      }[]
    >`
      insert into event_check_in_sessions (
        event_id, official_host_assignment_id, opened_by_user_id, opened_at, closes_at, created_at
      )
      values (
        ${params.eventId},
        (select id from event_host_assignments
          where public_id = ${params.officialHostAssignmentPublicId}::uuid
            and event_id = ${params.eventId} and status = 'active'),
        ${params.actorUserId}, ${openedAt}, ${closesAt}, ${openedAt}
      )
      returning public_id as "publicId",
        ${params.officialHostAssignmentPublicId}::uuid as "officialHostAssignmentPublicId",
        opened_at as "openedAt", closes_at as "closesAt"
    `;
    return rows[0] ?? null;
  }

  async closeCheckInSession(sessionPublicId: string, eventId: string, now: Date) {
    const rows = await this.database.sql<{ public_id: string }[]>`
      update event_check_in_sessions
      set closed_at = ${now.toISOString()}
      where public_id = ${sessionPublicId} and event_id = ${eventId} and closed_at is null
      returning public_id
    `;
    return rows.length > 0;
  }

  async checkIn(params: {
    eventSlug: string;
    sessionPublicId?: string;
    officialHostAssignmentPublicId?: string | null;
    tokenHash: string;
    actorUserId: string;
    now: Date;
  }) {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const ticket = (
        await sql<
          {
            ticket_id: string;
            event_id: string;
            participation_id: string;
            participation_status: EventParticipationStatus;
            ticket_public_id: string;
            event_status: EventStatus;
            ends_at: Date | string;
            expires_at: Date | string;
            used_at: Date | string | null;
            revoked_at: Date | string | null;
            session_id: string;
            official_host_assignment_id: string | null;
          }[]
        >`
          select et.id as ticket_id, e.id as event_id, ep.id as participation_id,
            ep.status as participation_status, et.public_id as ticket_public_id,
            e.status as event_status, e.ends_at, et.expires_at, et.used_at, et.revoked_at,
            ecs.id as session_id,
            ecs.official_host_assignment_id
          from event_tickets et
          join event_participations ep on ep.id = et.participation_id
          join events e on e.id = et.event_id
          join event_check_in_sessions ecs on ecs.event_id = e.id and ecs.kind = 'ticket_scan'
          left join event_host_assignments check_in_host
            on check_in_host.id = ecs.official_host_assignment_id
          where e.slug = ${params.eventSlug}
            and e.gps_attendance->>'mode' is distinct from 'gps_qr'
            and et.token_hash = ${params.tokenHash}
            and (${params.sessionPublicId ?? null}::uuid is null or ecs.public_id = ${params.sessionPublicId ?? null}::uuid)
            and (${params.officialHostAssignmentPublicId ?? null}::uuid is null
              or check_in_host.public_id = ${params.officialHostAssignmentPublicId ?? null}::uuid)
            and ecs.closed_at is null and ecs.closes_at >= ${timestamp}
            and (
              (ecs.official_host_assignment_id is null and not exists (
                select 1 from event_host_assignments active_host
                where active_host.event_id = e.id and active_host.status = 'active'
              ))
              or (check_in_host.event_id = e.id and check_in_host.status = 'active')
            )
          order by ecs.opened_at desc
          limit 1
          for update of e, et, ep
        `
      )[0];
      if (!ticket) return { ok: false as const, reason: 'invalid' as const };
      const registered =
        ticket.participation_status === 'confirmed' || ticket.participation_status === 'checked_in';
      // A personal ticket is single-use, even if attendance is already verified.
      // Decide replay from the locked ticket, not an unlocked attendance snapshot.
      if (
        ticket.event_status !== 'published' ||
        !registered ||
        ticket.used_at ||
        ticket.revoked_at ||
        new Date(ticket.expires_at) < params.now ||
        new Date(ticket.ends_at) < params.now
      ) {
        return { ok: false as const, reason: ticket.used_at ? 'used' : 'invalid' };
      }
      await sql`
        update event_tickets set used_at = ${timestamp}
        where id = ${ticket.ticket_id} and used_at is null and revoked_at is null
      `;
      await sql`
        update event_participations
        set status = 'checked_in', checked_in_at = coalesce(checked_in_at, ${timestamp}), updated_at = ${timestamp}
        where id = ${ticket.participation_id} and status in ('confirmed', 'checked_in')
      `;
      await this.upsertAttendance(sql, {
        eventId: ticket.event_id,
        participationId: ticket.participation_id,
        actorUserId: params.actorUserId,
        timestamp,
        level: 'verified',
        source: 'ticket_scan',
        ticketId: ticket.ticket_id,
        sessionId: ticket.session_id,
        ...(ticket.official_host_assignment_id
          ? { officialHostAssignmentId: ticket.official_host_assignment_id }
          : {}),
        verifiedByUserId: params.actorUserId,
      });
      const participant = await this.loadParticipant(sql, ticket.participation_id);
      return participant
        ? { ok: true as const, participant }
        : { ok: false as const, reason: 'invalid' as const };
    });
  }

  async markPresent(params: { eventSlug: string; userId: string; now: Date }): Promise<
    | {
        ok: true;
        level: 'self_present' | 'verified';
        selfPresentAt: Date | string | null;
        verifiedAt: Date | string | null;
      }
    | { ok: false; reason: 'not_registered' | 'window_closed' | 'cancelled' | 'invalid' }
  > {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const row = (
        await sql<
          {
            event_id: string;
            participation_id: string;
            participation_status: EventParticipationStatus;
            event_status: EventStatus;
            starts_at: Date | string;
            ends_at: Date | string;
            existing_level: 'self_present' | 'verified' | null;
            self_present_at: Date | string | null;
            verified_at: Date | string | null;
            official_host_assignment_id: string | null;
          }[]
        >`
          select e.id as event_id, ep.id as participation_id, ep.status as participation_status,
            e.status as event_status, e.starts_at, e.ends_at,
            eci.attendance_level as existing_level, eci.self_present_at, eci.verified_at,
            active_host.id as official_host_assignment_id
          from events e
          left join event_participations ep on ep.event_id = e.id and ep.user_id = ${params.userId}
          left join event_check_ins eci on eci.participation_id = ep.id
          left join event_host_assignments active_host
            on active_host.event_id = e.id and active_host.status = 'active'
          where e.slug = ${params.eventSlug}
          limit 1
          for update of e
        `
      )[0];
      if (!row?.participation_id) return { ok: false as const, reason: 'not_registered' as const };
      if (row.event_status === 'cancelled' || row.event_status === 'suspended') {
        return { ok: false as const, reason: 'cancelled' as const };
      }
      if (row.participation_status !== 'confirmed' && row.participation_status !== 'checked_in') {
        return { ok: false as const, reason: 'not_registered' as const };
      }
      const start = new Date(row.starts_at).getTime();
      const end = new Date(row.ends_at).getTime();
      const at = params.now.getTime();
      if (
        at < start - ATTENDANCE_WINDOW.selfPresentOpenBeforeMs ||
        at > end + ATTENDANCE_WINDOW.selfPresentCloseAfterMs
      ) {
        return { ok: false as const, reason: 'window_closed' as const };
      }
      if (row.existing_level === 'self_present' || row.existing_level === 'verified') {
        return {
          ok: true as const,
          level: row.existing_level,
          selfPresentAt: row.self_present_at,
          verifiedAt: row.verified_at,
        };
      }
      const saved = await this.upsertAttendance(sql, {
        eventId: row.event_id,
        participationId: row.participation_id,
        actorUserId: params.userId,
        timestamp,
        level: 'self_present',
        source: 'none',
        ...(row.official_host_assignment_id
          ? { officialHostAssignmentId: row.official_host_assignment_id }
          : {}),
      });
      return saved
        ? {
            ok: true as const,
            level: saved.attendance_level,
            selfPresentAt: saved.self_present_at,
            verifiedAt: saved.verified_at,
          }
        : { ok: false as const, reason: 'invalid' as const };
    });
  }

  async verifyGps(event: EventRow, userId: string, ready: () => boolean) {
    return this.database.sql.begin(async (sql) => {
      const [row] = await sql<{ id: string }[]>`
        select ep.id from events e join event_participations ep on ep.event_id=e.id
        where e.id=${event.id} and e.status='published' and ep.status='confirmed'
        and ep.user_id=${userId} and ep.public_id=${event.viewerParticipationPublicId}
        and e.gps_attendance->>'mode'='gps' and e.gps_attendance=${JSON.stringify(event.gpsAttendance)}::jsonb
        and date_trunc('milliseconds',e.starts_at)=${new Date(event.startsAt).toISOString()}::timestamptz
        and date_trunc('milliseconds',e.ends_at)=${new Date(event.endsAt).toISOString()}::timestamptz
        and now()>=e.starts_at-interval '15 minutes' and now()<e.ends_at
        for update of e,ep`;
      if (!row || !ready()) throw new HttpException({ code: 'EVENT_GPS_INACTIVE' }, 409);
      const timestamp = new Date().toISOString();
      await sql`update event_participations set status='checked_in',checked_in_at=${timestamp},updated_at=${timestamp} where id=${row.id}`;
      await this.upsertAttendance(sql, {
        eventId: event.id,
        participationId: row.id,
        actorUserId: userId,
        timestamp,
        level: 'verified',
        source: 'gps',
      });
    });
  }

  async verifyWithCode(params: {
    proof?: { event: EventRow; ready: () => boolean };
    eventSlug: string;
    userId: string;
    codeHash: string;
    now: Date;
    source: 'event_code' | 'event_qr';
  }): Promise<
    | {
        ok: true;
        level: 'verified';
        selfPresentAt: Date | string | null;
        verifiedAt: Date | string | null;
      }
    | { ok: false; reason: 'not_registered' | 'invalid' | 'cancelled' }
  > {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const row = (
        await sql<
          {
            event_id: string;
            participation_id: string;
            participation_status: EventParticipationStatus;
            event_status: EventStatus;
            session_id: string;
            existing_level: 'self_present' | 'verified' | null;
            official_host_assignment_id: string | null;
            self_present_at: Date | string | null;
            verified_at: Date | string | null;
          }[]
        >`
          select e.id as event_id, ep.id as participation_id, ep.status as participation_status,
            e.status as event_status, ecs.id as session_id,
            eci.attendance_level as existing_level, eci.self_present_at, eci.verified_at,
            ecs.official_host_assignment_id
          from events e
          join event_check_in_sessions ecs on ecs.event_id = e.id and ecs.kind = 'shared_code'
          left join event_host_assignments check_in_host
            on check_in_host.id = ecs.official_host_assignment_id
          left join event_participations ep on ep.event_id = e.id and ep.user_id = ${params.userId}
          left join event_check_ins eci on eci.participation_id = ep.id
          where e.slug = ${params.eventSlug}
            and (e.gps_attendance->>'mode' is distinct from 'gps_qr' or
              (e.gps_attendance=${params.proof ? JSON.stringify(params.proof.event.gpsAttendance) : null}::jsonb
              and ep.public_id=${params.proof?.event.viewerParticipationPublicId ?? null}::uuid
              and date_trunc('milliseconds',e.starts_at)=${params.proof ? new Date(params.proof.event.startsAt).toISOString() : null}::timestamptz
              and date_trunc('milliseconds',e.ends_at)=${params.proof ? new Date(params.proof.event.endsAt).toISOString() : null}::timestamptz
              and e.status='published' and now()>=e.starts_at-interval '15 minutes' and now()<e.ends_at))
            and ecs.closed_at is null and ecs.closes_at >= ${timestamp}
            and ecs.code_hash = ${params.codeHash}
            and (
              (ecs.official_host_assignment_id is null and not exists (
                select 1 from event_host_assignments active_host
                where active_host.event_id = e.id and active_host.status = 'active'
              ))
              or (check_in_host.event_id = e.id and check_in_host.status = 'active')
            )
          order by ecs.opened_at desc
          limit 1
          for update of e
        `
      )[0];
      if (params.proof && !params.proof.ready())
        return { ok: false as const, reason: 'invalid' as const };
      if (!row) return { ok: false as const, reason: 'invalid' as const };
      if (row.event_status === 'cancelled' || row.event_status === 'suspended') {
        return { ok: false as const, reason: 'cancelled' as const };
      }
      if (
        !row.participation_id ||
        (row.participation_status !== 'confirmed' && row.participation_status !== 'checked_in')
      ) {
        return { ok: false as const, reason: 'not_registered' as const };
      }
      if (row.existing_level === 'verified') {
        return {
          ok: true as const,
          level: 'verified' as const,
          selfPresentAt: row.self_present_at,
          verifiedAt: row.verified_at,
        };
      }
      await sql`
        update event_participations
        set status = 'checked_in', checked_in_at = coalesce(checked_in_at, ${timestamp}), updated_at = ${timestamp}
        where id = ${row.participation_id}
      `;
      const saved = await this.upsertAttendance(sql, {
        eventId: row.event_id,
        participationId: row.participation_id,
        actorUserId: params.userId,
        timestamp,
        level: 'verified',
        source: params.source,
        sessionId: row.session_id,
        ...(row.official_host_assignment_id
          ? { officialHostAssignmentId: row.official_host_assignment_id }
          : {}),
        verifiedByUserId: params.userId,
      });
      return saved
        ? {
            ok: true as const,
            level: 'verified' as const,
            selfPresentAt: saved.self_present_at,
            verifiedAt: saved.verified_at,
          }
        : { ok: false as const, reason: 'invalid' as const };
    });
  }

  async confirmAttendance(params: {
    eventId: string;
    participationPublicId: string;
    actorUserId: string;
    now: Date;
  }): Promise<
    | { ok: true; userId: string; level: 'verified' }
    | { ok: false; reason: 'invalid' | 'not_registered' }
  > {
    const timestamp = params.now.toISOString();
    return this.database.sql.begin(async (sql) => {
      const row = (
        await sql<
          {
            participation_id: string;
            user_id: string;
            status: EventParticipationStatus;
            existing_level: 'self_present' | 'verified' | null;
            official_host_assignment_id: string | null;
          }[]
        >`
          select ep.id as participation_id, ep.user_id, ep.status,
            eci.attendance_level as existing_level,
            active_host.id as official_host_assignment_id
          from event_participations ep
          left join event_check_ins eci on eci.participation_id = ep.id
          left join event_host_assignments active_host
            on active_host.event_id = ep.event_id and active_host.status = 'active'
          join events locked_event on locked_event.id=ep.event_id
          where ep.event_id = ${params.eventId} and ep.public_id = ${params.participationPublicId}
            and locked_event.gps_attendance->>'mode' is distinct from 'gps_qr'
          limit 1
          for update of locked_event,ep
        `
      )[0];
      if (!row) return { ok: false as const, reason: 'invalid' as const };
      if (row.status !== 'confirmed' && row.status !== 'checked_in') {
        return { ok: false as const, reason: 'not_registered' as const };
      }
      await sql`
        update event_participations
        set status = 'checked_in', checked_in_at = coalesce(checked_in_at, ${timestamp}), updated_at = ${timestamp}
        where id = ${row.participation_id}
      `;
      await this.upsertAttendance(sql, {
        eventId: params.eventId,
        participationId: row.participation_id,
        actorUserId: params.actorUserId,
        timestamp,
        level: 'verified',
        source: 'organizer',
        ...(row.official_host_assignment_id
          ? { officialHostAssignmentId: row.official_host_assignment_id }
          : {}),
        verifiedByUserId: params.actorUserId,
      });
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (
          ${params.actorUserId},
          'event.attendance.confirm',
          'event_participation',
          ${params.participationPublicId},
          ${JSON.stringify({ eventId: params.eventId, source: 'organizer' })}::jsonb,
          ${auditScopeColumns(sql, params.actorUserId)}
        )
      `;
      return { ok: true as const, userId: row.user_id, level: 'verified' as const };
    });
  }

  async openSharedCode(params: {
    eventId: string;
    officialHostAssignmentPublicId: string | null;
    actorUserId: string;
    codeHash: string;
    openedAt: Date;
    closesAt: Date;
  }) {
    const openedAt = params.openedAt.toISOString();
    const closesAt = params.closesAt.toISOString();
    return this.database.sql.begin(async (sql) => {
      await sql`
        update event_check_in_sessions
        set closed_at = ${openedAt}
        where event_id = ${params.eventId} and kind = 'shared_code' and closed_at is null
      `;
      const rows = await sql<
        { publicId: string; openedAt: Date | string; closesAt: Date | string }[]
      >`
        insert into event_check_in_sessions (
          event_id, official_host_assignment_id, opened_by_user_id,
          opened_at, closes_at, created_at, kind, code_hash
        )
        values (
          ${params.eventId},
          (select id from event_host_assignments
            where public_id = ${params.officialHostAssignmentPublicId}::uuid
              and event_id = ${params.eventId} and status = 'active'),
          ${params.actorUserId}, ${openedAt}, ${closesAt}, ${openedAt},
          'shared_code', ${params.codeHash}
        )
        returning public_id as "publicId", opened_at as "openedAt", closes_at as "closesAt"
      `;
      return rows[0] ?? null;
    });
  }

  private async withAttendanceSummary(row: EventRow): Promise<EventRow> {
    const [summary] = await this.database.sql<{ present: number; verified: number }[]>`
      select
        count(*) filter (where attendance_level in ('self_present', 'verified'))::int as present,
        count(*) filter (where attendance_level = 'verified')::int as verified
      from event_check_ins
      where event_id = ${row.id}
    `;
    return {
      ...row,
      presentCount: summary?.present ?? 0,
      verifiedCount: summary?.verified ?? 0,
    };
  }

  private async loadParticipant(sql: AttendanceSql, participationId: string) {
    const rows = await sql<EventParticipantRow[]>`
      select ep.user_id as "userId", ep.public_id as "publicId", up.username, up.first_name as "firstName",
        up.last_name as "lastName", up.hide_last_name as "hideLastName", up.avatar_key as "avatarKey",
        ep.status, ep.waitlist_position as "waitlistPosition", ep.joined_at as "joinedAt",
        ep.checked_in_at as "checkedInAt",
        coalesce(eci.attendance_level::text, 'none') as "attendanceLevel"
      from event_participations ep
      join user_profiles up on up.user_id = ep.user_id
      left join event_check_ins eci on eci.participation_id = ep.id
      where ep.id = ${participationId}
    `;
    return rows[0] ?? null;
  }

  private async upsertAttendance(
    sql: AttendanceSql,
    params: {
      eventId: string;
      participationId: string;
      actorUserId: string;
      timestamp: string;
      level: 'self_present' | 'verified';
      source: 'gps' | 'none' | 'event_qr' | 'event_code' | 'organizer' | 'ticket_scan';
      officialHostAssignmentId?: string;
      ticketId?: string;
      sessionId?: string;
      verifiedByUserId?: string;
    },
  ) {
    const rows = await sql<
      {
        attendance_level: 'self_present' | 'verified';
        self_present_at: Date | string | null;
        verified_at: Date | string | null;
      }[]
    >`
      insert into event_check_ins (
        event_id, official_host_assignment_id, participation_id, ticket_id,
        check_in_session_id, checked_in_by_user_id, checked_in_at,
        attendance_level, verification_source, self_present_at, verified_at, verified_by_user_id, created_at
      )
      values (
        ${params.eventId},
        ${params.officialHostAssignmentId ?? null},
        ${params.participationId},
        ${params.ticketId ?? null},
        ${params.sessionId ?? null},
        ${params.actorUserId},
        ${params.timestamp},
        ${params.level},
        ${params.source},
        ${params.timestamp},
        ${params.level === 'verified' ? params.timestamp : null},
        ${params.verifiedByUserId ?? null},
        ${params.timestamp}
      )
      on conflict (participation_id) do update set
        attendance_level = case
          when event_check_ins.attendance_level = 'verified' then 'verified'
          else excluded.attendance_level
        end,
        verification_source = case
          when event_check_ins.attendance_level = 'verified' then event_check_ins.verification_source
          else excluded.verification_source
        end,
        self_present_at = coalesce(event_check_ins.self_present_at, excluded.self_present_at),
        verified_at = coalesce(event_check_ins.verified_at, excluded.verified_at),
        verified_by_user_id = coalesce(event_check_ins.verified_by_user_id, excluded.verified_by_user_id),
        ticket_id = coalesce(event_check_ins.ticket_id, excluded.ticket_id),
        check_in_session_id = coalesce(event_check_ins.check_in_session_id, excluded.check_in_session_id)
        , official_host_assignment_id = coalesce(
          event_check_ins.official_host_assignment_id,
          excluded.official_host_assignment_id
        )
      returning attendance_level, self_present_at, verified_at
    `;
    return rows[0] ?? null;
  }

  private baseSelect(viewerUserId: string) {
    return this.database.sql`
      select
        e.id,
        e.public_id as "publicId",
        coalesce(e.organizer_user_id, og.creator_user_id) as "creatorUserId",
        e.slug,
        e.title,
        e.description,
        ec.slug as "categorySlug",
        ec.name_key as "categoryNameKey",
        e.organizer_type as "organizerType",
        e.organizer_user_id as "organizerUserId",
        e.organizer_group_id as "organizerGroupId",
        oup.username as "organizerUsername",
        oup.first_name as "organizerFirstName",
        oup.last_name as "organizerLastName",
        oup.hide_last_name as "organizerHideLastName",
        og.slug as "organizerGroupSlug",
        og.name as "organizerGroupName",
        e.province_id as "provinceId",
        e.district_id as "districtId",
        pv.name as "provinceName",
        dt.name as "districtName",
        pv.slug as "provinceSlug",
        dt.slug as "districtSlug",
        e.scope,
        e.event_type as "eventType",
        e.status,
        e.hosting_mode as "hostingMode",
        e.is_free as "isFree",
        e.capacity,
        exists (
          select 1 from auction_bids ab join event_auctions ea on ea.id = ab.auction_id
          where ea.event_id = e.id
          union all
          select 1 from event_host_assignments eha where eha.event_id = e.id
        ) as "hasHostingCommitment",
        exists (
          select 1 from groups managed_group
          join group_memberships managed_member on managed_member.group_id = managed_group.id
            and managed_member.user_id = ${viewerUserId} and managed_member.status = 'active'
          where managed_group.status = 'active' and (
            managed_member.role in ('owner', 'admin') or exists (
              select 1 from community_role_assignments cra
              where cra.group_id = managed_group.id and cra.user_id = ${viewerUserId}
                and cra.role = 'group_representative' and cra.active = true and cra.revoked_at is null
            )
          )
        ) as "viewerHasOrganizerGroup",
        e.confirmed_count as "confirmedCount",
        e.waitlist_count as "waitlistCount",
        e.starts_at as "startsAt",
        e.ends_at as "endsAt",
        e.registration_deadline as "registrationDeadline",
        e.venue_name as "venueName",
        e.address_text as "addressText",
        e.maps_url as "mapsUrl",
        official_host.public_id as "officialHostAssignmentPublicId",
        official_host.official_venue_snapshot->>'businessProfilePublicId'
          as "officialHostBusinessProfilePublicId",
        official_host.official_venue_snapshot->>'businessPublicId'
          as "officialHostBusinessPublicId",
        official_host.official_venue_snapshot->>'businessSlug' as "officialHostBusinessSlug",
        official_host.official_venue_snapshot->>'logoUrl' as "officialHostLogoUrl",
        official_host.official_venue_snapshot->>'displayName' as "officialHostDisplayName",
        official_host.official_venue_snapshot->>'venueName' as "officialHostVenueName",
        official_host.official_venue_snapshot->>'addressText' as "officialHostAddressText",
        official_host.official_venue_snapshot->>'mapsUrl' as "officialHostMapsUrl",
        official_host.official_venue_snapshot->>'provinceName' as "officialHostProvinceName",
        official_host.official_venue_snapshot->>'districtName' as "officialHostDistrictName",
        official_host.participant_benefit_snapshot as "officialHostParticipantBenefit",
        official_host.official_venue_snapshot->'facilities' as "officialHostFacilities",
        e.summary,
        e.agenda_text as "agendaText",
        e.participant_notes as "participantNotes",
        e.contact_name as "contactName",
        e.contact_phone as "contactPhone",
        e.contact_email as "contactEmail",
        e.contact_url as "contactUrl",
        e.public_participant_list as "publicParticipantList",
        e.cover_key as "coverKey",
        e.gps_attendance as "gpsAttendance",e.attendance_mode as "attendanceMode",
        e.rejection_reason as "rejectionReason",
        e.submitted_at as "submittedAt",
        e.published_at as "publishedAt",
        e.cancelled_at as "cancelledAt",
        e.cancellation_reason as "cancellationReason",
        e.completed_at as "completedAt",
        e.created_at as "createdAt",
        egm.role as "viewerGroupRole",
        exists (
          select 1
          from community_role_assignments viewer_cra
          where viewer_cra.group_id = e.organizer_group_id
            and viewer_cra.user_id = ${viewerUserId}
            and viewer_cra.role = 'group_representative'
            and viewer_cra.active = true
            and viewer_cra.revoked_at is null
        ) as "viewerIsGroupRepresentative",
        ep.public_id as "viewerParticipationPublicId",
        ep.status as "viewerParticipationStatus",
        ep.waitlist_position as "viewerWaitlistPosition",
        ep.joined_at as "viewerJoinedAt",
        ep.checked_in_at as "viewerCheckedInAt",
        eci.attendance_level as "viewerAttendanceLevel",
        eci.self_present_at as "viewerSelfPresentAt",
        eci.verified_at as "viewerVerifiedAt"
      from events e
      join event_categories ec on ec.id = e.category_id
      join provinces pv on pv.id = e.province_id
      left join districts dt on dt.id = e.district_id
      left join user_profiles oup on oup.user_id = e.organizer_user_id
      left join groups og on og.id = e.organizer_group_id
      left join lateral (
        select eha.public_id, eha.official_venue_snapshot, eha.participant_benefit_snapshot
        from event_host_assignments eha
        where eha.event_id = e.id and eha.status = 'active'
        limit 1
      ) official_host on true
      left join group_memberships egm on egm.group_id = e.organizer_group_id and egm.user_id = ${viewerUserId} and egm.status = 'active'
      left join event_participations ep on ep.event_id = e.id and ep.user_id = ${viewerUserId} and ep.status in ('confirmed', 'waitlisted', 'checked_in')
      left join event_check_ins eci on eci.participation_id = ep.id
    `;
  }

  async updateCoverKey(slug: string, coverKey: string | null, now: Date): Promise<boolean> {
    const timestamp = now.toISOString();
    const rows = await this.database.sql<{ id: string }[]>`
      update events
      set cover_key = ${coverKey}, updated_at = ${timestamp}
      where slug = ${slug}
        and status <> 'completed' and ends_at > clock_timestamp()
        and ends_at > ${timestamp}::timestamptz
      returning id
    `;
    return Boolean(rows[0]?.id);
  }

  private ticketSelect(includeTokenHash = false) {
    return this.database.sql`
      select et.public_id as "publicId", e.slug as "eventSlug", e.title as "eventTitle",
        e.starts_at as "startsAt",
        coalesce(official_host.official_venue_snapshot->>'venueName', e.venue_name) as "venueName",
        ep.public_id as "participationPublicId", et.issued_at as "issuedAt",
        et.expires_at as "expiresAt", et.used_at as "usedAt", et.revoked_at as "revokedAt",
        ep.user_id as "ownerUserId"
        ${includeTokenHash ? this.database.sql`, et.token_hash as "tokenHash"` : this.database.sql``}
      from event_tickets et
      join event_participations ep on ep.id = et.participation_id
      join events e on e.id = et.event_id
      left join lateral (
        select eha.official_venue_snapshot
        from event_host_assignments eha
        where eha.event_id = e.id and eha.status = 'active'
        limit 1
      ) official_host on true
    `;
  }
}
