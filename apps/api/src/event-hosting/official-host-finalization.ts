import { HttpException, HttpStatus } from '@nestjs/common';
import { auditScopeColumns } from '../common/audit-scope.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

type FinalizationInput = {
  auctionId: string;
  obligationId: string;
  ledgerTransactionId: string;
};

type ProvisionalHostRow = {
  id: string;
  publicId: string;
  eventId: string;
  eventPublicId: string;
  eventSlug: string;
  eventTitle: string;
  organizationProfileId: string;
  organizationId: string;
  selectedByUserId: string;
  roundStatus: string;
  roundMode: string;
  eventStatus: string;
  eventStartsAt: Date | string;
  eventEndsAt: Date | string;
  participantBenefit: string;
  officialVenue: Record<string, unknown>;
  eventCapacity: number;
  minimumCapacity: number;
  reservedCapacity: number;
  requiredFacilities: unknown;
  organizationType: string;
  organizationStatus: string;
  profileStatus: string;
  verified: boolean;
  maxCapacity: number | null;
  hasInternet: boolean;
  serviceType: string | null;
  smokingAllowed: boolean;
  hasKidsArea: boolean;
  hasAlcoholService: boolean;
  hasAirConditioning: boolean;
  hasMusic: boolean;
  bidStatus: string;
  obligationStatus: string;
};

/**
 * Promotes a paid provisional winner to the single official host. All mutable
 * eligibility inputs are locked and checked again inside the payment transaction.
 * Generic auctions without an event-host provisional winner are intentionally a no-op.
 */
export async function finalizePaidOfficialHost(
  sql: Query,
  input: FinalizationInput,
): Promise<{ assignmentPublicId: string | null }> {
  const [candidate] = await sql<ProvisionalHostRow[]>`
    select hpw.id, hpw.public_id as "publicId", hpw.event_id as "eventId",
      e.public_id as "eventPublicId", e.slug as "eventSlug", e.title as "eventTitle",
      hpw.organization_profile_id as "organizationProfileId",
      op.organization_id as "organizationId", hpw.selected_by_user_id as "selectedByUserId",
      ea.status as "roundStatus", ea.mode as "roundMode", e.status as "eventStatus",
      e.starts_at as "eventStartsAt", e.ends_at as "eventEndsAt",
      hpw.participant_benefit_snapshot as "participantBenefit",
      hpw.official_venue_snapshot as "officialVenue",
      e.capacity as "eventCapacity", ea.minimum_capacity as "minimumCapacity",
      hpw.reserved_capacity_snapshot as "reservedCapacity",
      ea.required_facilities as "requiredFacilities", o.type as "organizationType",
      o.status as "organizationStatus", op.status as "profileStatus", op.verified,
      op.max_capacity as "maxCapacity", op.has_internet as "hasInternet",
      op.service_type as "serviceType", op.smoking_allowed as "smokingAllowed",
      op.has_kids_area as "hasKidsArea", op.has_alcohol_service as "hasAlcoholService",
      op.has_air_conditioning as "hasAirConditioning", op.has_music as "hasMusic",
      b.status as "bidStatus", apo.status as "obligationStatus"
    from event_host_provisional_winners hpw
    join event_auctions ea on ea.id = hpw.hosting_round_id
    join events e on e.id = hpw.event_id
    join auction_bids b on b.id = hpw.source_bid_id
    join auction_payment_obligations apo on apo.id = hpw.auction_payment_obligation_id
    join organization_profiles op on op.id = hpw.organization_profile_id
    join organizations o on o.id = op.organization_id
    where hpw.hosting_round_id = ${input.auctionId}
      and hpw.auction_payment_obligation_id = ${input.obligationId}
      and hpw.state = 'payment_pending'
    for update of hpw, ea, e, b, apo, op, o
  `;
  if (!candidate) return { assignmentPublicId: null };

  await sql`select pg_advisory_xact_lock(hashtextextended(${candidate.organizationProfileId}::text, 0))`;

  const requiredCapacity = Math.max(
    Number(candidate.eventCapacity),
    Number(candidate.minimumCapacity),
    Number(candidate.reservedCapacity),
  );
  const required = isRecord(candidate.requiredFacilities) ? candidate.requiredFacilities : {};
  const facilityValues: Record<string, boolean | string | null> = {
    hasInternet: candidate.hasInternet,
    serviceType: candidate.serviceType,
    smokingAllowed: candidate.smokingAllowed,
    hasKidsArea: candidate.hasKidsArea,
    hasAlcoholService: candidate.hasAlcoholService,
    hasAirConditioning: candidate.hasAirConditioning,
    hasMusic: candidate.hasMusic,
  };
  const missingFacilities = Object.entries(required)
    .filter(([key, value]) =>
      value === true
        ? facilityValues[key] !== true
        : key === 'serviceType' && typeof value === 'string'
          ? facilityValues[key] !== value
          : false,
    )
    .map(([key]) => key);
  const [conflict] = await sql<{ exists: boolean }[]>`
    select exists (
      select 1
      from event_host_assignments existing
      join events hosted_event on hosted_event.id = existing.event_id
      where existing.organization_profile_id = ${candidate.organizationProfileId}
        and existing.status = 'active'
        and existing.event_id <> ${candidate.eventId}
        and tstzrange(hosted_event.starts_at, hosted_event.ends_at, '[)')
          && tstzrange(${candidate.eventStartsAt}::timestamptz, ${candidate.eventEndsAt}::timestamptz, '[)')
    ) as exists
  `;

  const unavailable =
    candidate.roundMode !== 'sealed_hosting_bid' ||
    candidate.roundStatus !== 'payment_pending' ||
    candidate.bidStatus !== 'selected' ||
    candidate.obligationStatus !== 'confirmed' ||
    ['cancelled', 'completed', 'suspended', 'rejected'].includes(candidate.eventStatus) ||
    candidate.organizationType !== 'business' ||
    candidate.organizationStatus !== 'active' ||
    candidate.profileStatus !== 'active' ||
    !candidate.verified ||
    candidate.maxCapacity === null ||
    Number(candidate.maxCapacity) < requiredCapacity ||
    missingFacilities.length > 0 ||
    Boolean(conflict?.exists);
  if (unavailable) {
    throw new HttpException(
      {
        code: 'EVENT_HOSTING_FINALIZATION_INELIGIBLE',
        message: 'Official host eligibility changed before payment finalization',
      },
      HttpStatus.CONFLICT,
    );
  }

  const [assignment] = await sql<{ public_id: string }[]>`
    insert into event_host_assignments (
      public_id, event_id, organization_profile_id, hosting_round_id, source_offer_id,
      assigned_at, assigned_by_user_id, financial_bid_amount_kurus,
      participant_benefit_snapshot, reserved_capacity_snapshot,
      required_facilities_snapshot, official_venue_snapshot,
      relevant_offer_terms_snapshot, payment_state, auction_payment_obligation_id,
      payment_ledger_transaction_id, audit_metadata
    )
    select hpw.public_id, hpw.event_id, hpw.organization_profile_id,
      hpw.hosting_round_id, hpw.source_bid_id, now(), hpw.selected_by_user_id,
      hpw.financial_bid_amount_kurus, hpw.participant_benefit_snapshot,
      hpw.reserved_capacity_snapshot, hpw.required_facilities_snapshot,
      hpw.official_venue_snapshot, hpw.relevant_offer_terms_snapshot, 'paid',
      hpw.auction_payment_obligation_id, ${input.ledgerTransactionId},
      hpw.audit_metadata || ${JSON.stringify({ finalizedBy: 'payment_confirmation' })}::jsonb
    from event_host_provisional_winners hpw
    where hpw.id = ${candidate.id} and hpw.state = 'payment_pending'
    on conflict (public_id) do nothing
    returning public_id
  `;
  if (!assignment) {
    const [existing] = await sql<{ public_id: string }[]>`
      select public_id from event_host_assignments where public_id = ${candidate.publicId}
    `;
    return { assignmentPublicId: existing?.public_id ?? null };
  }

  await sql`
    update event_host_provisional_winners
    set state = 'promoted', payment_state = 'paid', promoted_at = now(), updated_at = now()
    where id = ${candidate.id} and state = 'payment_pending'
  `;
  await sql`
    insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
    values (
      ${candidate.selectedByUserId}, 'hosting.official_host.finalized',
      'event_host_assignment', ${assignment.public_id},
      ${JSON.stringify({
        source: 'payment_confirmation',
        paymentState: 'paid',
        eventPublicId: candidate.eventPublicId,
      })}::jsonb,
      ${auditScopeColumns(sql, candidate.selectedByUserId)}
    )
  `;
  await sql`
    insert into notifications (
      recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
      title_key, message_key, metadata_json, dedupe_key
    )
    select recipients.user_id, ${candidate.selectedByUserId}, 'event_update', 'event',
      ${candidate.eventPublicId}, 'notifications.event_update.title',
      'notifications.event_update.message',
      ${JSON.stringify({
        action: 'hosting.official_host.finalized',
        assignmentPublicId: assignment.public_id,
        event: {
          publicId: candidate.eventPublicId,
          slug: candidate.eventSlug,
          title: candidate.eventTitle,
          startsAt: new Date(candidate.eventStartsAt).toISOString(),
          endsAt: new Date(candidate.eventEndsAt).toISOString(),
        },
        business: {
          publicId: candidate.officialVenue.businessPublicId ?? null,
          profilePublicId: candidate.officialVenue.businessProfilePublicId ?? null,
          name: candidate.officialVenue.displayName ?? null,
        },
        venue: {
          name: candidate.officialVenue.venueName ?? null,
          addressText: candidate.officialVenue.addressText ?? null,
          provinceName: candidate.officialVenue.provinceName ?? null,
          districtName: candidate.officialVenue.districtName ?? null,
        },
        participantBenefit: candidate.participantBenefit,
      })}::jsonb,
      ${`hosting.official_host.finalized:${assignment.public_id}:`}::text || recipients.user_id::text
    from (
      select ep.user_id
      from event_participations ep
      where ep.event_id = ${candidate.eventId}
        and ep.status in ('confirmed', 'waitlisted', 'checked_in')
      union
      select om.user_id
      from organization_memberships om
      where om.organization_id = ${candidate.organizationId}
        and om.status = 'active' and om.role in ('owner', 'admin')
    ) recipients
    on conflict (recipient_user_id, dedupe_key) do nothing
  `;
  return { assignmentPublicId: assignment.public_id };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
