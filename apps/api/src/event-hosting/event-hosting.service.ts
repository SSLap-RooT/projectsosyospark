import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import type { UpdateEventHostingRoundRequest } from '@sosyospark/contracts/event-hosting';
import { auditScopeColumns } from '../common/audit-scope.js';
import { FinancialLedgerService } from '../finance/finance.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import {
  HOSTING_SELECTABLE_MODES,
  businessHostingEligibilityReasons,
  canSelectHostingWinner,
  recommendHostingMode,
  sealedBidOpenDecision,
  hostingSubmissionProblem,
  type HostingMode,
} from './event-hosting.policy.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

type RoundMode = Extract<HostingMode, 'hosting_offers' | 'sealed_hosting_bid'>;

type SettingsRow = {
  smallMeetingMax: number;
  hostingOffersMax: number;
  sealedBidSuggestedMin: number;
  sealedBidMinRegistrations: number;
  updatedByUserId: string | null;
  updatedAt: Date | string;
};

type EventContext = {
  id: string;
  publicId: string;
  organizerType: 'user' | 'group' | 'platform_admin';
  organizerGroupId: string | null;
  groupRole: string | null;
  provinceId: string;
  districtId: string | null;
  scope: 'province' | 'district';
  status: string;
  hostingMode: HostingMode;
  capacity: number;
  startsAt: Date | string;
  endsAt: Date | string;
  confirmedCount: number;
};

type RoundRow = {
  approvalStatus: 'pending_approval' | 'approved' | 'changes_requested' | 'rejected';
  approvalReason: string | null;
  reviewedAt: Date | string | null;
  financialModel?: string;
  requiredParticipationCredits?: number | null;
  participationLocked?: boolean;
  id: string;
  publicId: string;
  eventId: string;
  eventPublicId: string;
  eventOrganizerType: EventContext['organizerType'];
  eventOrganizerGroupId: string | null;
  groupRole: string | null;
  eventStatus: string;
  eventHostingMode: HostingMode;
  eventStartsAt: Date | string;
  eventEndsAt: Date | string;
  eventCapacity: number;
  eventTitle: string;
  eventSlug: string;
  eventSummary: string | null;
  eventDescription: string;
  eventCategorySlug: string;
  provinceName: string;
  provinceSlug: string;
  districtName: string | null;
  districtSlug: string | null;
  provinceId: string;
  districtId: string | null;
  scope: 'province' | 'district';
  mode: RoundMode;
  status:
    | 'draft'
    | 'open'
    | 'closed'
    | 'winner_selected'
    | 'payment_pending'
    | 'awarded'
    | 'payment_defaulted'
    | 'cancelled'
    | 'failed';
  minimumRegistrationCount: number;
  minimumCapacity: number;
  paymentWindowHours: number;
  opensAt: Date | string;
  closesAt: Date | string;
  requiredFacilities: unknown;
  selectedOfferId: string | null;
  createdByUserId: string;
  createdAt: Date | string;
  updatedAt: Date | string;
};

type ProfileRow = {
  id: string;
  publicId: string;
  organizationId: string;
  organizationPublicId: string;
  slug: string;
  displayName: string;
  hasLogo: boolean;
  organizationType: string;
  organizationStatus: string;
  profileStatus: string;
  verified: boolean;
  provinceId: string;
  districtId: string;
  addressText: string | null;
  maxCapacity: number | null;
  hasInternet: boolean;
  serviceType: 'SELF_SERVICE' | 'WAITER_SERVICE' | null;
  smokingAllowed: boolean;
  hasKidsArea: boolean;
  hasAlcoholService: boolean;
  hasAirConditioning: boolean;
  hasMusic: boolean;
  provinceName: string;
  districtName: string;
  memberRole: string | null;
  memberStatus: string | null;
  userStatus: string | null;
  activePenalty: boolean;
  activeRestriction: boolean;
};

type OfferRow = {
  id: string;
  publicId: string;
  eventPublicId: string;
  businessProfilePublicId: string;
  hostingRoundPublicId: string;
  organizationProfileId: string;
  financialBidAmountKurus: string | number | null;
  participantBenefit: string | null;
  reservedCapacity: number;
  availableFacilities: unknown;
  businessPublicId: string;
  businessDisplayName: string;
  businessAddressText: string | null;
  businessProvinceName: string;
  businessDistrictName: string;
  message: string | null;
  relevantOfferTerms: unknown;
  status:
    'submitted' | 'withdrawn' | 'disqualified' | 'selected' | 'not_selected' | 'payment_defaulted';
  submittedAt: Date | string;
  updatedAt: Date | string;
};

type AssignmentRow = {
  id: string;
  publicId: string;
  eventId: string;
  eventPublicId: string;
  organizationProfileId: string;
  businessProfilePublicId: string;
  hostingRoundPublicId: string | null;
  sourceOfferPublicId: string | null;
  status: 'provisional' | 'active' | 'cancelled' | 'replaced';
  financialBidAmountKurus: string | number | null;
  participantBenefit: string | null;
  reservedCapacity: number;
  requiredFacilities: unknown;
  officialVenue: unknown;
  relevantOfferTerms: unknown;
  paymentState: string;
  paymentLedgerPublicId: string | null;
  paymentTransactionType: string | null;
  assignedAt: Date | string;
  assignedByUserId: string;
  cancellationReason: string | null;
  cancelledAt: Date | string | null;
  cancelledByUserId: string | null;
  auditMetadata: unknown;
  createdAt: Date | string;
  updatedAt: Date | string;
};

type Eligibility = {
  eligible: boolean;
  reasons: string[];
  businessProfilePublicId: string | null;
  registeredParticipantCount: number;
  participantCountLabel: 'Kayıtlı katılımcı';
  requiredCapacity: number;
  maxCapacity: number | null;
  missingFacilityKeys: string[];
  hasOverlappingOfficialHosting: boolean;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class EventHostingService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async settings() {
    return this.toSettings(await this.requireSettings(this.database.sql));
  }

  async updateSettings(
    scope: ViewerScope,
    patch: {
      smallMeetingMax?: number | undefined;
      hostingOffersMax?: number | undefined;
      sealedBidSuggestedMin?: number | undefined;
      sealedBidMinRegistrations?: number | undefined;
    },
  ): Promise<ReturnType<EventHostingService['toSettings']>> {
    this.assertSuperAdmin(scope);
    return this.database.sql.begin(async (sql) => {
      const before = await this.requireSettings(sql);
      const [updated] = await sql<SettingsRow[]>`
        update event_hosting_settings
        set small_meeting_max = coalesce(${patch.smallMeetingMax ?? null}, small_meeting_max),
            hosting_offers_max = coalesce(${patch.hostingOffersMax ?? null}, hosting_offers_max),
            sealed_bid_suggested_min = coalesce(${patch.sealedBidSuggestedMin ?? null}, sealed_bid_suggested_min),
            sealed_bid_min_registrations = coalesce(${patch.sealedBidMinRegistrations ?? null}, sealed_bid_min_registrations),
            updated_by_user_id = ${scope.userId}, updated_at = now()
        where id = true
        returning small_meeting_max as "smallMeetingMax",
          hosting_offers_max as "hostingOffersMax",
          sealed_bid_suggested_min as "sealedBidSuggestedMin",
          sealed_bid_min_registrations as "sealedBidMinRegistrations",
          updated_by_user_id as "updatedByUserId", updated_at as "updatedAt"
      `;
      if (!updated) this.fail('EVENT_HOSTING_SETTINGS_NOT_FOUND', 'Hosting settings not found');
      await this.audit(
        sql,
        scope.userId,
        'hosting.settings.updated',
        'event_hosting_settings',
        null,
        {
          before: this.toSettings(before),
          after: this.toSettings(updated),
        },
      );
      return this.toSettings(updated);
    });
  }

  async recommendation(scope: ViewerScope, eventPublicId: string) {
    const event = await this.requireEvent(this.database.sql, eventPublicId, scope.userId);
    this.assertEventReadableOrManageable(scope, event);
    const settings = await this.requireSettings(this.database.sql);
    const count = await this.registeredCount(this.database.sql, event.id);
    return {
      registeredParticipantCount: count,
      participantCountLabel: 'Kayıtlı katılımcı' as const,
      recommendedMode: recommendHostingMode(count, settings),
      selectableModes: [...HOSTING_SELECTABLE_MODES],
    };
  }

  async createRound(
    scope: ViewerScope,
    input: {
      eventPublicId: string;
      mode: RoundMode;
      opensAt: string;
      closesAt: string;
      minimumRegistrationCount?: number | undefined;
      minimumCapacity: number;
      requiredParticipationCredits?: number | undefined;
      requiredFacilities?: Record<string, unknown> | undefined;
    },
  ) {
    const publicId = await this.database.sql.begin(async (sql) => {
      const event = await this.requireEvent(sql, input.eventPublicId, scope.userId, true);
      this.assertHostingEventSupported(event);
      this.assertRoundManager(scope, event);
      if (input.mode === 'sealed_hosting_bid') {
        this.assertAdminInScope(scope, event);
        if (
          !Number.isInteger(input.requiredParticipationCredits) ||
          (input.requiredParticipationCredits ?? 0) <= 0
        )
          this.fail(
            'REQUIRED_PARTICIPATION_CREDITS_REQUIRED',
            'Gerekli Katılım Hakkı pozitif tam sayı olmalı.',
          );
      }
      if (event.hostingMode !== input.mode) {
        this.fail('EVENT_HOSTING_MODE_MISMATCH', 'Hosting mode does not match event');
      }
      if (['cancelled', 'completed', 'suspended'].includes(event.status)) {
        this.fail('EVENT_HOSTING_EVENT_UNAVAILABLE', 'Event is not available for hosting');
      }
      const [live] = await sql<{ exists: boolean }[]>`
        select exists (
          select 1 from event_auctions
          where event_id = ${event.id}
            and status in ('draft','open','closed','winner_selected','payment_pending')
        ) as exists
      `;
      if (live?.exists) {
        this.fail(
          'EVENT_HOSTING_ROUND_EXISTS',
          'An active hosting round already exists',
          HttpStatus.CONFLICT,
        );
      }
      const settings = await this.requireSettings(sql);
      const configuredMinimum =
        input.mode === 'sealed_hosting_bid' ? settings.sealedBidMinRegistrations : 0;
      if (
        input.minimumRegistrationCount !== undefined &&
        input.minimumRegistrationCount < configuredMinimum
      ) {
        this.fail(
          'EVENT_HOSTING_MIN_REGISTRATIONS_BELOW_CONFIG',
          'Minimum registration count cannot bypass configured policy',
        );
      }
      const minimumRegistrationCount = Math.max(
        configuredMinimum,
        input.minimumRegistrationCount ?? configuredMinimum,
      );
      const [round] = await sql<{ public_id: string; id: string }[]>`
        insert into event_auctions (
          event_id, mode, province_id, district_id, scope, minimum_capacity,
          minimum_registration_count, opens_at, closes_at, payment_window_hours,
            required_facilities, created_by_user_id, required_participation_credits
        ) values (
          ${event.id}, ${input.mode}, ${event.provinceId}, ${event.districtId}, ${event.scope},
          ${input.minimumCapacity}, ${minimumRegistrationCount}, ${input.opensAt}, ${input.closesAt},
          24, ${JSON.stringify(input.requiredFacilities ?? {})}::jsonb, ${scope.userId}, ${input.mode === 'sealed_hosting_bid' ? (input.requiredParticipationCredits ?? null) : null}
        )
        returning id, public_id
      `;
      if (!round)
        this.fail('EVENT_HOSTING_ROUND_CREATE_FAILED', 'Hosting round could not be created');
      await sql`
        insert into auction_status_history (auction_id, from_status, to_status, actor_user_id)
        values (${round.id}, null, 'draft', ${scope.userId})
      `;
      await this.audit(
        sql,
        scope.userId,
        'hosting.round.created',
        'hosting_round',
        round.public_id,
        {
          eventPublicId: event.publicId,
          mode: input.mode,
        },
      );
      return round.public_id;
    });
    return this.getRound(scope, publicId, false);
  }

  async updateRound(
    scope: ViewerScope,
    roundPublicId: string,
    input: UpdateEventHostingRoundRequest,
  ) {
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertRoundManager(scope, this.eventFromRound(round));
      const closedCorrection =
        ['closed', 'payment_defaulted'].includes(round.status) &&
        ['changes_requested', 'rejected'].includes(round.approvalStatus);
      if (round.status !== 'draft' && !closedCorrection)
        this.fail(
          'EVENT_HOSTING_ROUND_NOT_EDITABLE',
          'Taslak veya yönetimin düzeltme istediği kapalı teklif süreçleri düzenlenebilir.',
        );
      const requirementsLocked = await this.roundRequirementsLocked(sql, round);
      if (
        requirementsLocked &&
        ((input.minimumCapacity !== undefined && input.minimumCapacity !== round.minimumCapacity) ||
          (input.minimumRegistrationCount !== undefined &&
            input.minimumRegistrationCount !== round.minimumRegistrationCount) ||
          (input.requiredFacilities !== undefined &&
            !isDeepStrictEqual(input.requiredFacilities, round.requiredFacilities)))
      )
        this.fail(
          'EVENT_HOSTING_ROUND_MATERIAL_CHANGE_REQUIRES_CANCEL_REOPEN',
          'Teklif süreci daha önce açıldığı için kapasite, kayıt eşiği ve gerekli imkânlar değiştirilemez. Bu koşulları değiştirmek için mevcut süreci iptal edip yeni bir süreç oluşturun.',
        );
      if (
        closedCorrection &&
        ((input.opensAt !== undefined &&
          new Date(input.opensAt).getTime() !== new Date(round.opensAt).getTime()) ||
          (input.closesAt !== undefined &&
            new Date(input.closesAt).getTime() !== new Date(round.closesAt).getTime()))
      )
        this.fail(
          'EVENT_HOSTING_CLOSED_WINDOW_LOCKED',
          'Kapalı teklif sürecinin tarihleri düzeltme sırasında değiştirilemez. Yeniden onay, teklif alımını açmaz.',
        );
      const opensAt = input.opensAt ?? iso(round.opensAt);
      const closesAt = input.closesAt ?? iso(round.closesAt);
      if (new Date(closesAt) <= new Date(opensAt))
        this.fail(
          'EVENT_HOSTING_ROUND_CLOSES_BEFORE_OPEN',
          'Teklif bitişi başlangıcından sonra olmalıdır.',
        );
      const settings = await this.requireSettings(sql);
      const minimum = input.minimumRegistrationCount ?? round.minimumRegistrationCount;
      if (round.mode === 'sealed_hosting_bid' && minimum < settings.sealedBidMinRegistrations)
        this.fail(
          'EVENT_HOSTING_MIN_REGISTRATIONS_BELOW_CONFIG',
          'Asgari kayıtlı katılımcı sayısı platform sınırının altında olamaz.',
        );
      await sql`
        update event_auctions set opens_at = ${opensAt}, closes_at = ${closesAt},
          minimum_capacity = ${input.minimumCapacity ?? round.minimumCapacity}, minimum_registration_count = ${minimum},
          required_facilities = ${JSON.stringify(input.requiredFacilities ?? round.requiredFacilities)}::jsonb,
          approval_status = case when approval_status = 'approved' then 'pending_approval' else approval_status end,
          approval_reason = case when approval_status = 'approved' then null else approval_reason end,
          reviewed_at = case when approval_status = 'approved' then null else reviewed_at end,
          reviewed_by_user_id = case when approval_status = 'approved' then null else reviewed_by_user_id end,
          updated_at = now() where id = ${round.id}
      `;
      await this.audit(
        sql,
        scope.userId,
        'hosting.round.updated',
        'hosting_round',
        round.publicId,
        { eventPublicId: round.eventPublicId },
      );
    });
    return this.getRound(scope, roundPublicId, false);
  }

  async resubmitRound(scope: ViewerScope, roundPublicId: string) {
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertRoundManager(scope, this.eventFromRound(round));
      if (
        !['draft', 'closed', 'payment_defaulted'].includes(round.status) ||
        !['changes_requested', 'rejected'].includes(round.approvalStatus)
      )
        this.fail(
          'EVENT_HOSTING_REVIEW_INVALID_TRANSITION',
          'Bu teklif süreci yeniden onaya gönderilemez.',
        );
      if (round.status === 'draft' && new Date(round.closesAt) <= new Date())
        this.fail(
          'EVENT_HOSTING_WINDOW_ENDED',
          'Teklif bitiş zamanı geçmiş. Yeniden göndermeden önce tarihleri güncelleyin.',
        );
      await sql`update event_auctions set approval_status = 'pending_approval', approval_reason = null,
        reviewed_at = null, reviewed_by_user_id = null, updated_at = now() where id = ${round.id}`;
      await this.audit(
        sql,
        scope.userId,
        'hosting.round.resubmitted',
        'hosting_round',
        round.publicId,
        { eventPublicId: round.eventPublicId },
      );
    });
    return this.getRound(scope, roundPublicId, false);
  }

  async reviewRound(
    scope: ViewerScope,
    roundPublicId: string,
    input: { decision: 'approve' | 'request-changes' | 'reject'; reason?: string | undefined },
  ) {
    const notices = await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertAdminInScope(scope, this.eventFromRound(round));
      if (
        round.approvalStatus !== 'pending_approval' ||
        !['draft', 'open', 'closed', 'payment_defaulted'].includes(round.status)
      )
        this.fail(
          'EVENT_HOSTING_REVIEW_INVALID_TRANSITION',
          'Yalnız onay bekleyen teklif süreçleri incelenebilir.',
        );
      const reason = input.reason?.trim() || null;
      if (input.decision !== 'approve' && !reason)
        this.fail('REASON_REQUIRED', 'Düzeltme veya ret kararının gerekçesini yazın.');
      if (
        input.decision === 'approve' &&
        ['draft', 'open'].includes(round.status) &&
        new Date(round.closesAt) <= new Date()
      )
        this.fail(
          'EVENT_HOSTING_WINDOW_ENDED',
          'Teklif bitiş zamanı geçmiş. Düzenleyiciden tarihleri düzeltmesini isteyin.',
        );
      const status =
        input.decision === 'approve'
          ? 'approved'
          : input.decision === 'reject'
            ? 'rejected'
            : 'changes_requested';
      await sql`update event_auctions set approval_status = ${status}, approval_reason = ${reason},
        status = case when ${status} <> 'approved' and status = 'open' then 'draft' else status end,
        reviewed_at = now(), reviewed_by_user_id = ${scope.userId}, updated_at = now() where id = ${round.id}`;
      if (status !== 'approved' && round.status === 'open') {
        await sql`insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
          values (${round.id}, 'open', 'draft', ${scope.userId}, ${reason})`;
      }
      await this.audit(
        sql,
        scope.userId,
        `hosting.round.${status}`,
        'hosting_round',
        round.publicId,
        { reason, eventPublicId: round.eventPublicId },
      );
      const recipients = await sql<{ user_id: string }[]>`
        select e.organizer_user_id as user_id from events e where e.id = ${round.eventId} and e.organizer_user_id is not null
        union select g.creator_user_id from groups g where g.id = ${round.eventOrganizerGroupId}
        union select ${round.createdByUserId}::uuid
        union select gm.user_id from group_memberships gm where gm.group_id = ${round.eventOrganizerGroupId}
          and gm.status = 'active' and (gm.role in ('owner','admin') or exists (
            select 1 from community_role_assignments cra where cra.group_id = gm.group_id
              and cra.user_id = gm.user_id and cra.role = 'group_representative'
              and cra.active = true and cra.revoked_at is null
          ))
      `;
      return this.notifications.createDecisionInTransaction(sql, {
        recipientUserIds: recipients.map((recipient) => recipient.user_id),
        actorUserId: scope.userId,
        type: 'auction_result',
        entityType: 'auction',
        entityPublicId: round.publicId,
        decision: status,
        reason,
        title: `${round.eventTitle} — ${round.mode === 'hosting_offers' ? 'Ev sahipliği teklifleri' : 'İhale'}`,
        targetPath: `/etkinlikler/${(await sql<{ slug: string }[]>`select slug from events where id = ${round.eventId}`)[0]!.slug}/yonet`,
        dedupeKey: `hosting.review:${round.publicId}:${status}:${iso(round.updatedAt)}`,
      });
    });
    this.notifications.announceCommitted(notices);
    return this.getRound(scope, roundPublicId, false);
  }

  async requestReopenRound(
    scope: ViewerScope,
    roundPublicId: string,
    input: { closesAt: string; reason: string },
  ) {
    this.assertPlatformAdmin(scope);
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertAdminInScope(scope, this.eventFromRound(round));
      const [reopening] = await sql`select participation_round from event_auctions
        where id = ${round.id} and financial_model = 'participation_credits'
          and participation_round > 1 and selected_bid_id is null`;
      if (round.status !== 'closed' || !reopening) {
        this.fail(
          'EVENT_HOSTING_ROUND_NOT_REOPENABLE',
          'Yalnız kazananı çekilen ve kapalı durumdaki katılım süreci yeniden onaya gönderilebilir.',
        );
      }
      if (round.eventStatus !== 'published') {
        this.fail(
          'EVENT_HOSTING_EVENT_NOT_PUBLISHED',
          'Yeniden açılış için etkinlik onaylanıp yayımlanmalıdır.',
        );
      }
      const opensAt = new Date();
      const closesAt = new Date(input.closesAt);
      if (!Number.isFinite(closesAt.getTime()) || closesAt <= opensAt) {
        this.fail(
          'AUCTION_REOPEN_DEADLINE_REQUIRED',
          'Gelecekte bir teklif bitiş zamanı belirleyin.',
        );
      }
      const reason = input.reason.trim();
      if (!reason) this.fail('REASON_REQUIRED', 'Yeniden açılış gerekçesini yazın.');
      await sql`update event_auctions set opens_at = ${opensAt.toISOString()}, closes_at = ${closesAt.toISOString()},
        approval_status = 'pending_approval', approval_reason = null,
        reviewed_at = null, reviewed_by_user_id = null, updated_at = now() where id = ${round.id}`;
      await this.transitionRound(sql, round, 'draft', scope.userId, reason);
      await this.audit(
        sql,
        scope.userId,
        'hosting.round.reopening_requested',
        'hosting_round',
        round.publicId,
        {
          eventPublicId: round.eventPublicId,
          reason,
          previousOpensAt: iso(round.opensAt),
          previousClosesAt: iso(round.closesAt),
          opensAt: opensAt.toISOString(),
          closesAt: closesAt.toISOString(),
        },
      );
    });
    return this.getRound(scope, roundPublicId, false);
  }

  async openRound(
    scope: ViewerScope,
    roundPublicId: string,
    input: {
      adminOverride?: boolean | undefined;
      reason?: string | undefined;
    },
  ) {
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertRoundManager(scope, this.eventFromRound(round));
      if (round.eventStatus !== 'published') {
        this.fail(
          'EVENT_HOSTING_EVENT_NOT_PUBLISHED',
          'Teklif sürecini açmadan önce etkinlik onaylanıp yayımlanmalıdır.',
        );
      }
      if (round.approvalStatus !== 'approved') {
        this.fail(
          'EVENT_HOSTING_APPROVAL_REQUIRED',
          'İhale veya ev sahipliği teklif süreci ayrıca yönetici onayı almalıdır.',
        );
      }
      if (round.status !== 'draft') {
        this.fail('EVENT_HOSTING_ROUND_NOT_DRAFT', 'Only a draft hosting round can be opened');
      }
      if (new Date(round.closesAt) <= new Date()) {
        this.fail(
          'EVENT_HOSTING_WINDOW_ENDED',
          'Teklif bitiş zamanı geçmiş. Teklif tarihlerini düzeltip yeniden onaya gönderin.',
        );
      }
      const registeredCount = await this.registeredCount(sql, round.eventId);
      const openDecision =
        round.mode === 'sealed_hosting_bid'
          ? sealedBidOpenDecision({
              registeredParticipantCount: registeredCount,
              minimumRegistrationCount: round.minimumRegistrationCount,
              adminOverride: input.adminOverride ?? false,
              isSuperAdmin: scope.platformRole === 'super_admin',
              reason: input.reason,
            })
          : { allowed: true, overrideAudited: false, error: null };
      if (!openDecision.allowed) {
        const code = openDecision.error ?? 'EVENT_HOSTING_ROUND_OPEN_REJECTED';
        const status =
          code === 'EVENT_HOSTING_INSUFFICIENT_REGISTRATIONS'
            ? HttpStatus.CONFLICT
            : code === 'SUPER_ADMIN_REQUIRED'
              ? HttpStatus.FORBIDDEN
              : HttpStatus.BAD_REQUEST;
        this.fail(code, 'Hosting round cannot be opened', status);
      }
      if (openDecision.overrideAudited) {
        await this.audit(
          sql,
          scope.userId,
          'hosting.round.registration_threshold_overridden',
          'hosting_round',
          round.publicId,
          {
            reason: input.reason?.trim(),
            registeredParticipantCount: registeredCount,
            participantCountLabel: 'Kayıtlı katılımcı',
            requiredRegistrationCount: round.minimumRegistrationCount,
          },
        );
      }
      await this.transitionRound(sql, round, 'open', scope.userId, input.reason ?? null);
      await this.audit(sql, scope.userId, 'hosting.round.opened', 'hosting_round', round.publicId, {
        eventPublicId: round.eventPublicId,
        registeredParticipantCount: registeredCount,
        participantCountLabel: 'Kayıtlı katılımcı',
      });
    });
    return this.getRound(scope, roundPublicId, false);
  }

  async closeRound(scope: ViewerScope, roundPublicId: string, reason?: string) {
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertRoundManager(scope, this.eventFromRound(round));
      if (round.status !== 'open') {
        this.fail('EVENT_HOSTING_ROUND_NOT_OPEN', 'Only an open hosting round can be closed');
      }
      await this.transitionRound(sql, round, 'closed', scope.userId, reason ?? null);
      await this.audit(
        sql,
        scope.userId,
        'hosting.selection.started',
        'hosting_round',
        round.publicId,
        {
          eventPublicId: round.eventPublicId,
          reason: reason ?? null,
        },
      );
    });
    return this.getRound(scope, roundPublicId, false);
  }

  async cancelRound(scope: ViewerScope, roundPublicId: string, reason: string) {
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertRoundManager(scope, this.eventFromRound(round));
      if (round.financialModel === 'participation_credits' && round.status === 'cancelled') return;
      if (!['draft', 'open', 'closed'].includes(round.status)) {
        this.fail('EVENT_HOSTING_ROUND_NOT_CANCELLABLE', 'Hosting round cannot be cancelled');
      }
      await sql`
        update auction_bids
        set status = 'disqualified', disqualified_at = now(),
            disqualification_reason = ${reason}, updated_at = now()
        where auction_id = ${round.id} and status = 'submitted'
      `;
      await sql`
        update event_auctions
        set status = 'cancelled', cancelled_at = now(), cancellation_reason = ${reason}, updated_at = now()
        where id = ${round.id}
      `;
      await sql`
        insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
        values (${round.id}, ${round.status}, 'cancelled', ${scope.userId}, ${reason})
      `;
      await this.audit(
        sql,
        scope.userId,
        'hosting.round.cancelled',
        'hosting_round',
        round.publicId,
        {
          eventPublicId: round.eventPublicId,
          reason,
        },
      );
    });
    return this.getRound(scope, roundPublicId, false);
  }

  async eligibility(
    scope: ViewerScope,
    roundPublicId: string,
    businessProfilePublicId: string,
  ): Promise<Eligibility> {
    const round = await this.requireRound(this.database.sql, roundPublicId, scope.userId);
    const profile = await this.profileForUser(
      this.database.sql,
      scope.userId,
      businessProfilePublicId,
    );
    this.assertOfferManager(profile);
    const [own] = await this.database.sql<{ exists: boolean }[]>`
      select exists (select 1 from auction_bids where auction_id = ${round.id}
        and organization_profile_id = ${profile.id}) as exists
    `;
    if (
      !own?.exists &&
      (round.eventStatus !== 'published' ||
        round.approvalStatus !== 'approved' ||
        round.status === 'draft' ||
        round.provinceId !== profile.provinceId ||
        (round.scope === 'district' && round.districtId !== profile.districtId))
    ) {
      this.fail('EVENT_HOSTING_ROUND_NOT_FOUND', 'Hosting round not found', HttpStatus.NOT_FOUND);
    }
    const eligibility = await this.evaluateEligibility(
      this.database.sql,
      round,
      profile,
      round.minimumCapacity,
    );
    return this.withSubmissionEligibility(round, eligibility);
  }

  async submitOffer(
    scope: ViewerScope,
    roundPublicId: string,
    input: {
      businessProfilePublicId: string;
      financialBidAmountKurus?: string | null | undefined;
      participantBenefit: string;
      reservedCapacity: number;
      message?: string | null | undefined;
      relevantOfferTerms?: Record<string, unknown> | undefined;
      idempotencyKey?: string | undefined;
    },
    expectedMode: RoundMode = 'hosting_offers',
  ) {
    const offerPublicId = await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertSubmissionWindow(round);
      if (round.mode !== expectedMode) {
        this.fail(
          expectedMode === 'sealed_hosting_bid'
            ? 'EVENT_HOSTING_SEALED_BID_MODE_REQUIRED'
            : 'EVENT_HOSTING_FREE_OFFER_MODE_REQUIRED',
          'This submission endpoint does not match the hosting round mode',
        );
      }
      const amount = input.financialBidAmountKurus ?? null;
      if (round.mode === 'hosting_offers' && input.financialBidAmountKurus !== undefined) {
        this.fail(
          'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN',
          'Free hosting offers cannot contain a financial amount',
        );
      }
      if (round.financialModel === 'participation_credits' && amount !== null)
        this.fail('PARTICIPATION_MONEY_BID_FORBIDDEN', 'Money bids are not accepted');
      if (
        round.mode === 'sealed_hosting_bid' &&
        round.financialModel !== 'participation_credits' &&
        (amount === null || BigInt(amount) <= 0n)
      ) {
        this.fail(
          'EVENT_HOSTING_SEALED_BID_AMOUNT_REQUIRED',
          'Sealed hosting bids require a positive financial amount',
        );
      }
      const profile = await this.profileForUser(
        sql,
        scope.userId,
        input.businessProfilePublicId,
        true,
      );
      const eligibility = await this.evaluateEligibility(
        sql,
        round,
        profile,
        Math.max(round.minimumCapacity, input.reservedCapacity),
      );
      if (!eligibility.eligible || !profile) {
        this.fail('EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE', eligibility.reasons.join(', '));
      }
      if (input.reservedCapacity < round.minimumCapacity) {
        this.fail('EVENT_HOSTING_CAPACITY_TOO_LOW', 'Reserved capacity is below round minimum');
      }
      const snapshot = this.facilitySnapshot(profile);
      if (round.financialModel === 'participation_credits') {
        const [existing] = await sql<
          { id: string; public_id: string; status: string }[]
        >`select id, public_id, status from auction_bids where auction_id = ${round.id} and organization_profile_id = ${profile.id} for update`;
        if (existing?.status === 'submitted') return existing.public_id;
        if (existing) {
          // Only a new participation round may reactivate a previously resolved bid.
          const [allowed] =
            await sql`select 1 from event_auctions a where a.id = ${round.id} and not exists
            (select 1 from participation_reservations r where r.bid_id = ${existing.id} and r.participation_round = a.participation_round)`;
          if (!allowed)
            this.fail(
              'EVENT_HOSTING_OFFER_EXISTS',
              'Participation already resolved for this round',
            );
          await sql`update auction_bids set status = 'submitted', amount_kurus = null, participant_benefit = ${input.participantBenefit.trim()},
            message = ${input.message?.trim() || null}, offer_terms_json = ${JSON.stringify(input.relevantOfferTerms ?? {})}::jsonb,
            capacity_snapshot = ${input.reservedCapacity}, amenity_snapshot_json = ${JSON.stringify(snapshot)}::jsonb,
            revision_number = revision_number + 1, updated_at = now() where id = ${existing.id}`;
          await sql`insert into auction_bid_revisions(bid_id, revision_number, amount_kurus, capacity_snapshot, amenity_snapshot_json,
            participant_benefit, message, offer_terms_json, changed_by_user_id, idempotency_key, request_hash)
            select id, revision_number, amount_kurus, capacity_snapshot, amenity_snapshot_json, participant_benefit, message,
              offer_terms_json, ${scope.userId}, ${input.idempotencyKey ?? null},
              ${createHash('sha256').update(JSON.stringify(input)).digest('hex')}
            from auction_bids where id = ${existing.id}`;
          return existing.public_id;
        }
      }
      const payloadHash = createHash('sha256')
        .update(JSON.stringify({ ...input, financialBidAmountKurus: amount }))
        .digest('hex');
      const [offer] = await sql<{ id: string; public_id: string }[]>`
        insert into auction_bids (
          auction_id, event_id, organization_profile_id, submitted_by_user_id,
          amount_kurus, participant_benefit, message, offer_terms_json,
          capacity_snapshot, amenity_snapshot_json
        ) values (
          ${round.id}, ${round.eventId}, ${profile.id}, ${scope.userId}, ${amount},
          ${input.participantBenefit.trim()}, ${input.message?.trim() || null},
          ${JSON.stringify(input.relevantOfferTerms ?? {})}::jsonb,
          ${input.reservedCapacity}, ${JSON.stringify(snapshot)}::jsonb
        )
        on conflict (auction_id, organization_profile_id) do nothing
        returning id, public_id
      `;
      if (!offer) {
        this.fail(
          'EVENT_HOSTING_OFFER_EXISTS',
          'Business already submitted an offer',
          HttpStatus.CONFLICT,
        );
      }
      await sql`
        insert into auction_bid_revisions (
          bid_id, revision_number, amount_kurus, capacity_snapshot, amenity_snapshot_json,
          participant_benefit, message, offer_terms_json, changed_by_user_id,
          idempotency_key, request_hash
        ) values (
          ${offer.id}, 1, ${amount}, ${input.reservedCapacity}, ${JSON.stringify(snapshot)}::jsonb,
          ${input.participantBenefit.trim()}, ${input.message?.trim() || null},
          ${JSON.stringify(input.relevantOfferTerms ?? {})}::jsonb, ${scope.userId},
          ${input.idempotencyKey ?? null}, ${payloadHash}
        )
      `;
      await this.audit(
        sql,
        scope.userId,
        round.mode === 'sealed_hosting_bid' ? 'hosting.bid.submitted' : 'hosting.offer.submitted',
        'hosting_offer',
        offer.public_id,
        { eventPublicId: round.eventPublicId, hostingRoundPublicId: round.publicId },
      );
      return offer.public_id;
    });
    return this.toOffer(await this.requireOffer(this.database.sql, offerPublicId));
  }

  async submitBid(
    scope: ViewerScope,
    roundPublicId: string,
    input: {
      businessProfilePublicId: string;
      hostingFeeOfferKurus?: string | number | undefined;
      committedCapacity: number;
      participantBenefit: string;
      facilityCommitments: string[];
      message?: string | null | undefined;
      idempotencyKey?: string | undefined;
    },
  ) {
    if (!input.participantBenefit.trim()) {
      this.fail('EVENT_HOSTING_PARTICIPANT_BENEFIT_REQUIRED', 'Participant benefit is required');
    }
    if (
      input.facilityCommitments.length === 0 ||
      input.facilityCommitments.some((item) => !item.trim())
    ) {
      this.fail(
        'EVENT_HOSTING_FACILITY_COMMITMENTS_REQUIRED',
        'At least one facility commitment is required',
      );
    }
    const created = await this.submitOffer(
      scope,
      roundPublicId,
      {
        businessProfilePublicId: input.businessProfilePublicId,
        financialBidAmountKurus:
          input.hostingFeeOfferKurus === undefined ? undefined : String(input.hostingFeeOfferKurus),
        participantBenefit: input.participantBenefit,
        reservedCapacity: input.committedCapacity,
        message: input.message,
        relevantOfferTerms: { facilityCommitments: input.facilityCommitments },
        idempotencyKey: input.idempotencyKey,
      },
      'sealed_hosting_bid',
    );
    return this.toBid(await this.requireOffer(this.database.sql, created.publicId));
  }

  async updateOffer(
    scope: ViewerScope,
    roundPublicId: string,
    offerPublicId: string,
    input: {
      financialBidAmountKurus?: string | null | undefined;
      participantBenefit?: string | undefined;
      reservedCapacity?: number | undefined;
      message?: string | null | undefined;
      relevantOfferTerms?: Record<string, unknown> | undefined;
      idempotencyKey?: string | undefined;
    },
    expectedMode: RoundMode = 'hosting_offers',
  ) {
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertSubmissionWindow(round);
      if (round.mode !== expectedMode) {
        this.fail(
          expectedMode === 'sealed_hosting_bid'
            ? 'EVENT_HOSTING_SEALED_BID_MODE_REQUIRED'
            : 'EVENT_HOSTING_FREE_OFFER_MODE_REQUIRED',
          'This submission endpoint does not match the hosting round mode',
        );
      }
      if (round.mode === 'hosting_offers' && input.financialBidAmountKurus !== undefined) {
        this.fail(
          'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN',
          'Free hosting offers cannot contain a financial amount',
        );
      }
      const offer = await this.requireOffer(sql, offerPublicId, round.id, true);
      if (offer.status !== 'submitted') {
        this.fail('EVENT_HOSTING_OFFER_NOT_EDITABLE', 'Hosting offer is not editable');
      }
      const profile = await this.profileForUser(
        sql,
        scope.userId,
        offer.businessProfilePublicId,
        true,
      );
      if (!profile) {
        this.fail('EVENT_HOSTING_OFFER_NOT_FOUND', 'Hosting offer not found', HttpStatus.NOT_FOUND);
      }
      this.assertOfferManager(profile);
      const reservedCapacity = input.reservedCapacity ?? offer.reservedCapacity;
      const eligibility = await this.evaluateEligibility(
        sql,
        round,
        profile,
        Math.max(round.minimumCapacity, reservedCapacity),
      );
      if (!eligibility.eligible || !profile) {
        this.fail('EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE', eligibility.reasons.join(', '));
      }
      if (reservedCapacity < round.minimumCapacity) {
        this.fail('EVENT_HOSTING_CAPACITY_TOO_LOW', 'Reserved capacity is below round minimum');
      }
      const amount = input.financialBidAmountKurus ?? offer.financialBidAmountKurus;
      if (round.financialModel === 'participation_credits' && amount !== null)
        this.fail('PARTICIPATION_MONEY_BID_FORBIDDEN', 'Money bids are not accepted');
      if (
        round.mode === 'sealed_hosting_bid' &&
        round.financialModel !== 'participation_credits' &&
        (amount === null || BigInt(amount) <= 0n)
      ) {
        this.fail(
          'EVENT_HOSTING_SEALED_BID_AMOUNT_REQUIRED',
          'Sealed hosting bids require a positive financial amount',
        );
      }
      const participantBenefit = input.participantBenefit?.trim() ?? offer.participantBenefit;
      const message = input.message === undefined ? offer.message : input.message?.trim() || null;
      const relevantOfferTerms =
        input.relevantOfferTerms ??
        (isRecord(offer.relevantOfferTerms) ? offer.relevantOfferTerms : {});
      const facilities = this.facilitySnapshot(profile);
      const [revision] = await sql<{ revision_number: number }[]>`
        update auction_bids
        set amount_kurus = ${amount}, participant_benefit = ${participantBenefit},
            message = ${message}, offer_terms_json = ${JSON.stringify(relevantOfferTerms)}::jsonb,
            capacity_snapshot = ${reservedCapacity},
            amenity_snapshot_json = ${JSON.stringify(facilities)}::jsonb,
            revision_number = revision_number + 1, updated_at = now()
        where id = ${offer.id} and status = 'submitted'
        returning revision_number
      `;
      if (!revision) {
        this.fail('EVENT_HOSTING_OFFER_NOT_EDITABLE', 'Hosting offer is not editable');
      }
      const payloadHash = createHash('sha256')
        .update(
          JSON.stringify({
            amount,
            participantBenefit,
            reservedCapacity,
            message,
            relevantOfferTerms,
          }),
        )
        .digest('hex');
      await sql`
        insert into auction_bid_revisions (
          bid_id, revision_number, amount_kurus, capacity_snapshot, amenity_snapshot_json,
          participant_benefit, message, offer_terms_json, changed_by_user_id,
          idempotency_key, request_hash
        ) values (
          ${offer.id}, ${revision.revision_number}, ${amount}, ${reservedCapacity},
          ${JSON.stringify(facilities)}::jsonb, ${participantBenefit}, ${message},
          ${JSON.stringify(relevantOfferTerms)}::jsonb, ${scope.userId},
          ${input.idempotencyKey ?? null}, ${payloadHash}
        )
      `;
      await this.audit(
        sql,
        scope.userId,
        round.mode === 'sealed_hosting_bid' ? 'hosting.bid.updated' : 'hosting.offer.updated',
        'hosting_offer',
        offer.publicId,
        { eventPublicId: round.eventPublicId, hostingRoundPublicId: round.publicId },
      );
    });
    return this.toOffer(await this.requireOffer(this.database.sql, offerPublicId));
  }

  async updateBid(
    scope: ViewerScope,
    roundPublicId: string,
    bidPublicId: string,
    input: {
      hostingFeeOfferKurus?: string | number | undefined;
      committedCapacity?: number | undefined;
      participantBenefit?: string | undefined;
      facilityCommitments?: string[] | undefined;
      message?: string | null | undefined;
      idempotencyKey?: string | undefined;
    },
  ) {
    if (input.participantBenefit !== undefined && !input.participantBenefit.trim()) {
      this.fail('EVENT_HOSTING_PARTICIPANT_BENEFIT_REQUIRED', 'Participant benefit is required');
    }
    if (
      input.facilityCommitments !== undefined &&
      (input.facilityCommitments.length === 0 ||
        input.facilityCommitments.some((item) => !item.trim()))
    ) {
      this.fail(
        'EVENT_HOSTING_FACILITY_COMMITMENTS_REQUIRED',
        'At least one facility commitment is required',
      );
    }
    await this.updateOffer(
      scope,
      roundPublicId,
      bidPublicId,
      {
        financialBidAmountKurus:
          input.hostingFeeOfferKurus === undefined ? undefined : String(input.hostingFeeOfferKurus),
        participantBenefit: input.participantBenefit,
        reservedCapacity: input.committedCapacity,
        message: input.message,
        relevantOfferTerms: input.facilityCommitments
          ? { facilityCommitments: input.facilityCommitments }
          : undefined,
        idempotencyKey: input.idempotencyKey,
      },
      'sealed_hosting_bid',
    );
    return this.toBid(await this.requireOffer(this.database.sql, bidPublicId));
  }

  async withdrawOffer(
    scope: ViewerScope,
    roundPublicId: string,
    offerPublicId: string,
    expectedMode: RoundMode = 'hosting_offers',
  ) {
    await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertSubmissionWindow(round);
      if (round.mode !== expectedMode) {
        this.fail(
          expectedMode === 'sealed_hosting_bid'
            ? 'EVENT_HOSTING_SEALED_BID_MODE_REQUIRED'
            : 'EVENT_HOSTING_FREE_OFFER_MODE_REQUIRED',
          'This submission endpoint does not match the hosting round mode',
        );
      }
      const offer = await this.requireOffer(sql, offerPublicId, round.id, true);
      const profile = await this.profileForUser(
        sql,
        scope.userId,
        offer.businessProfilePublicId,
        true,
      );
      if (!profile) {
        this.fail(
          'EVENT_HOSTING_OFFER_NOT_FOUND',
          'Hosting offer was not found',
          HttpStatus.NOT_FOUND,
        );
      }
      this.assertOfferManager(profile);
      if (offer.status !== 'submitted') {
        this.fail('EVENT_HOSTING_OFFER_NOT_WITHDRAWABLE', 'Hosting offer is not withdrawable');
      }
      await sql`
        update auction_bids
        set status = 'withdrawn', withdrawn_at = now(), updated_at = now()
        where id = ${offer.id} and status = 'submitted'
      `;
      await this.audit(
        sql,
        scope.userId,
        round.mode === 'sealed_hosting_bid' ? 'hosting.bid.withdrawn' : 'hosting.offer.withdrawn',
        'hosting_offer',
        offer.publicId,
        { eventPublicId: round.eventPublicId, hostingRoundPublicId: round.publicId },
      );
    });
    return this.toOffer(await this.requireOffer(this.database.sql, offerPublicId));
  }

  async withdrawBid(scope: ViewerScope, roundPublicId: string, bidPublicId: string) {
    await this.withdrawOffer(scope, roundPublicId, bidPublicId, 'sealed_hosting_bid');
    return this.toBid(await this.requireOffer(this.database.sql, bidPublicId));
  }

  async selectHost(
    scope: ViewerScope,
    roundPublicId: string,
    sourceOfferPublicId: string,
    reason: string,
  ) {
    reason = reason.trim();
    if (!reason) {
      this.fail('EVENT_HOSTING_SELECTION_REASON_REQUIRED', 'Selection reason is required');
    }
    const assignmentPublicId = await this.database.sql.begin(async (sql) => {
      const round = await this.requireRound(sql, roundPublicId, scope.userId, true);
      this.assertWinnerAuthority(scope, round);
      if (round.financialModel === 'participation_credits' && round.status === 'awarded') {
        const current = await this.requireOffer(sql, sourceOfferPublicId, round.id, true);
        if (current.id !== round.selectedOfferId)
          this.fail('AUCTION_WINNER_IMMUTABLE', 'Finalized winner cannot be replaced');
        const [assignment] = await sql<
          { public_id: string }[]
        >`select public_id from event_host_assignments where hosting_round_id = ${round.id} and status = 'active' limit 1`;
        if (assignment) return assignment.public_id;
        this.fail('AUCTION_WINNER_IMMUTABLE', 'Finalized winner cannot be replaced');
      }
      if (!['closed', 'payment_defaulted'].includes(round.status)) {
        this.fail(
          'EVENT_HOSTING_ROUND_NOT_CLOSED',
          'Hosting round must be closed or awaiting next selection',
        );
      }
      if (round.eventStatus !== 'published') {
        this.fail(
          'EVENT_HOSTING_EVENT_NOT_PUBLISHED',
          'Ev sahibi seçmeden önce etkinlik onaylanıp yayımlanmalıdır.',
        );
      }
      if (round.approvalStatus !== 'approved') {
        this.fail(
          'EVENT_HOSTING_APPROVAL_REQUIRED',
          'Ev sahibi seçmeden önce teklif süreci ayrıca yönetici onayı almalıdır.',
        );
      }
      const offer = await this.requireOffer(sql, sourceOfferPublicId, round.id, true);
      if (offer.status !== 'submitted') {
        this.fail('EVENT_HOSTING_OFFER_NOT_SELECTABLE', 'Offer is not selectable');
      }
      if (round.mode === 'hosting_offers' && offer.financialBidAmountKurus !== null) {
        this.fail(
          'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN',
          'Free hosting offers cannot contain a financial amount',
        );
      }
      if (
        round.mode === 'sealed_hosting_bid' &&
        round.financialModel !== 'participation_credits' &&
        (offer.financialBidAmountKurus === null || BigInt(offer.financialBidAmountKurus) <= 0n)
      ) {
        this.fail(
          'EVENT_HOSTING_SEALED_BID_AMOUNT_REQUIRED',
          'Sealed hosting bids require a positive financial amount',
        );
      }
      if (round.mode === 'sealed_hosting_bid') {
        if (!offer.participantBenefit?.trim()) {
          this.fail(
            'EVENT_HOSTING_PARTICIPANT_BENEFIT_REQUIRED',
            'Sealed hosting bids require a participant benefit',
          );
        }
        const terms = isRecord(offer.relevantOfferTerms) ? offer.relevantOfferTerms : {};
        if (
          !Array.isArray(terms.facilityCommitments) ||
          !terms.facilityCommitments.some(
            (value) => typeof value === 'string' && value.trim().length > 0,
          )
        ) {
          this.fail(
            'EVENT_HOSTING_FACILITY_COMMITMENTS_REQUIRED',
            'Sealed hosting bids require facility commitments',
          );
        }
      }
      const requiredCapacity = Math.max(round.minimumCapacity, round.eventCapacity);
      if (offer.reservedCapacity < requiredCapacity) {
        this.fail(
          'EVENT_HOSTING_CAPACITY_TOO_LOW',
          'Reserved capacity no longer satisfies the event requirement',
          HttpStatus.CONFLICT,
        );
      }
      const profile = await this.profileById(sql, offer.organizationProfileId);
      const eligibility = await this.evaluateEligibility(
        sql,
        round,
        profile,
        Math.max(requiredCapacity, offer.reservedCapacity),
      );
      if (!eligibility.eligible || !profile) {
        this.fail('EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE', eligibility.reasons.join(', '));
      }
      if (round.financialModel === 'participation_credits') {
        await sql`select a.organization_profile_id from participation_accounts a
          join participation_reservations r on r.organization_profile_id = a.organization_profile_id
          where r.auction_id = ${round.id} and r.state = 'RESERVED'
          order by a.organization_profile_id for update of a`;
      }
      await sql`update auction_bids set status = 'selected', updated_at = now() where id = ${offer.id}`;
      await sql`
        update auction_bids set status = 'not_selected', updated_at = now()
        where auction_id = ${round.id} and id <> ${offer.id} and status = 'submitted'
      `;
      const amount = offer.financialBidAmountKurus;
      const hasPayment = amount !== null && BigInt(amount) > 0n;
      const nextStatus = hasPayment ? 'payment_pending' : 'awarded';
      const dueAt = new Date(Date.now() + round.paymentWindowHours * 60 * 60 * 1000).toISOString();
      await sql`
        update event_auctions
        set selected_bid_id = ${offer.id}, winner_selected_at = now(),
            payment_due_at = ${hasPayment ? dueAt : null}::timestamptz,
            awarded_at = case when ${hasPayment} then null else now() end,
            status = ${nextStatus}, updated_at = now()
        where id = ${round.id}
      `;
      await sql`
        insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
        values (${round.id}, ${round.status}, ${nextStatus}, ${scope.userId}, ${reason})
      `;
      let obligationId: string | null = null;
      if (hasPayment) {
        const [obligation] = await sql<{ id: string }[]>`
          insert into auction_payment_obligations (
            auction_id, bid_id, organization_profile_id, amount_due_kurus, due_at
          ) values (${round.id}, ${offer.id}, ${profile.id}, ${amount}, ${dueAt})
          returning id
        `;
        obligationId = obligation?.id ?? null;
      }
      const assignment = hasPayment
        ? await this.insertProvisionalWinner(sql, {
            eventId: round.eventId,
            eventPublicId: round.eventPublicId,
            profile,
            actorUserId: scope.userId,
            round,
            offer,
            reason,
            obligationId,
          })
        : await this.insertAssignment(sql, {
            eventId: round.eventId,
            eventPublicId: round.eventPublicId,
            profile,
            actorUserId: scope.userId,
            round,
            offer,
            reason,
            paymentState: 'not_required',
            obligationId: null,
          });
      await this.audit(
        sql,
        scope.userId,
        hasPayment ? 'hosting.provisional_winner.selected' : 'hosting.host.selected',
        'event_host_assignment',
        assignment,
        {
          eventPublicId: round.eventPublicId,
          hostingRoundPublicId: round.publicId,
          sourceOfferPublicId: offer.publicId,
          mode: round.mode,
          reason,
        },
      );
      if (!hasPayment) {
        await this.enqueueEventNotifications(
          sql,
          round.eventId,
          round.eventPublicId,
          profile.organizationId,
          scope.userId,
          assignment,
          'hosting.official_host.assigned',
        );
      }
      return assignment;
    });
    return this.getAssignment(assignmentPublicId);
  }

  async assignDirectHost(
    scope: ViewerScope,
    eventPublicId: string,
    businessProfilePublicId: string,
    reason: string,
  ) {
    const assignmentPublicId = await this.database.sql.begin(async (sql) => {
      const event = await this.requireEvent(sql, eventPublicId, scope.userId, true);
      this.assertHostingEventSupported(event);
      this.assertRoundManager(scope, event);
      if (event.hostingMode !== 'direct_venue') {
        this.fail('EVENT_HOSTING_DIRECT_MODE_REQUIRED', 'Event is not in direct venue mode');
      }
      const profile = await this.profileByPublicId(sql, businessProfilePublicId);
      const round = this.directEligibilityRound(event);
      const eligibility = await this.evaluateEligibility(sql, round, profile, event.capacity);
      if (!eligibility.eligible || !profile) {
        this.fail('EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE', eligibility.reasons.join(', '));
      }
      const assignment = await this.insertAssignment(sql, {
        eventId: event.id,
        eventPublicId: event.publicId,
        profile,
        actorUserId: scope.userId,
        round: null,
        offer: null,
        reason,
        paymentState: 'not_required',
        obligationId: null,
      });
      await this.audit(
        sql,
        scope.userId,
        'hosting.host.direct_assigned',
        'event_host_assignment',
        assignment,
        {
          eventPublicId: event.publicId,
          businessProfilePublicId,
          reason,
        },
      );
      await this.enqueueEventNotifications(
        sql,
        event.id,
        event.publicId,
        profile.organizationId,
        scope.userId,
        assignment,
        'hosting.host.direct_assigned',
      );
      return assignment;
    });
    return this.getAssignment(assignmentPublicId);
  }

  async cancelAssignment(scope: ViewerScope, assignmentPublicId: string, reason: string) {
    this.assertPlatformAdmin(scope);
    await this.database.sql.begin(async (sql) => {
      const assignment = await this.requireAssignment(sql, assignmentPublicId, true);
      const event = await this.requireEvent(sql, assignment.eventPublicId, scope.userId);
      this.assertAdminInScope(scope, event);
      if (assignment.status !== 'active') {
        this.fail('EVENT_HOSTING_ASSIGNMENT_NOT_ACTIVE', 'Host assignment is not active');
      }
      const resolution = await this.cancelActiveAssignmentInTransaction(
        sql,
        assignment,
        scope.userId,
        reason,
        true,
      );
      await this.audit(
        sql,
        scope.userId,
        'hosting.assignment.cancelled',
        'event_host_assignment',
        assignment.publicId,
        { reason, eventPublicId: assignment.eventPublicId, financialResolution: resolution },
      );
      const profile = await this.profileForAssignment(sql, assignment.id);
      if (profile) {
        await this.enqueueEventNotifications(
          sql,
          assignment.eventId,
          assignment.eventPublicId,
          profile.organizationId,
          scope.userId,
          assignment.publicId,
          'hosting.assignment.cancelled',
        );
      }
    });
    return this.getAssignment(assignmentPublicId);
  }

  async cancelAssignmentsForEvent(
    scope: ViewerScope,
    eventPublicId: string,
    reason: string,
    transaction?: TransactionSql,
  ) {
    const cancel = async (sql: TransactionSql) => {
      const event = await this.requireEvent(sql, eventPublicId, scope.userId, true);
      this.assertRoundManager(scope, event);
      const rows = await sql<{ public_id: string }[]>`
        select public_id from event_host_assignments
        where event_id = ${event.id} and status = 'active'
        for update
      `;
      for (const row of rows) {
        const assignment = await this.requireAssignment(sql, row.public_id, true);
        const resolution = await this.cancelActiveAssignmentInTransaction(
          sql,
          assignment,
          scope.userId,
          reason,
          true,
        );
        await this.audit(
          sql,
          scope.userId,
          'hosting.assignment.cancelled_with_event',
          'event_host_assignment',
          assignment.publicId,
          { reason, eventPublicId, financialResolution: resolution },
        );
      }
      const provisionalRows = await sql<
        {
          id: string;
          public_id: string;
          hosting_round_id: string;
          source_bid_id: string;
          obligation_id: string;
        }[]
      >`
        select id, public_id, hosting_round_id, source_bid_id,
          auction_payment_obligation_id as obligation_id
        from event_host_provisional_winners
        where event_id = ${event.id} and state = 'payment_pending'
        for update
      `;
      for (const provisional of provisionalRows) {
        await sql`
          update event_host_provisional_winners
          set state = 'cancelled', payment_state = 'failed', cancelled_at = now(), updated_at = now()
          where id = ${provisional.id} and state = 'payment_pending'
        `;
        await sql`
          update auction_payment_obligations
          set status = 'cancelled', updated_at = now()
          where id = ${provisional.obligation_id} and status = 'pending'
        `;
        await sql`
          update auction_bids set status = 'not_selected', updated_at = now()
          where id = ${provisional.source_bid_id} and status = 'selected'
        `;
        const [round] = await sql<{ status: string }[]>`
          update event_auctions
          set status = 'cancelled', cancelled_at = now(), cancellation_reason = ${reason},
              payment_due_at = null, updated_at = now()
          where id = ${provisional.hosting_round_id} and status = 'payment_pending'
          returning status::text
        `;
        if (round) {
          await sql`
            insert into auction_status_history (
              auction_id, from_status, to_status, actor_user_id, reason
            ) values (
              ${provisional.hosting_round_id}, 'payment_pending', 'cancelled',
              ${scope.userId}, ${reason}
            )
          `;
        }
        await this.audit(
          sql,
          scope.userId,
          'hosting.provisional_winner.cancelled_with_event',
          'event_host_assignment',
          provisional.public_id,
          { reason, eventPublicId, paymentState: 'failed' },
        );
      }
    };
    if (transaction) await cancel(transaction);
    else await this.database.sql.begin(cancel);
  }

  async withdrawSelectedHost(
    scope: ViewerScope,
    assignmentPublicId: string,
    reason: string,
  ): Promise<{ ok: true }> {
    reason = reason.trim();
    if (!reason) this.fail('EVENT_HOSTING_WITHDRAWAL_REASON_REQUIRED', 'Reason is required');
    await this.database.sql.begin(async (sql) => {
      const assignment = await this.findAssignment(sql, assignmentPublicId, true);
      if (assignment) {
        const profile = await this.profileForUser(
          sql,
          scope.userId,
          assignment.businessProfilePublicId,
          true,
        );
        this.assertOfferManager(profile);
        if (assignment.status !== 'active') {
          this.fail('EVENT_HOSTING_ASSIGNMENT_NOT_ACTIVE', 'Host assignment is not active');
        }
        await this.cancelActiveAssignmentInTransaction(
          sql,
          assignment,
          scope.userId,
          reason,
          false,
        );
        await this.resetRoundAfterWinnerWithdrawal(
          sql,
          assignment.hostingRoundPublicId,
          scope.userId,
          reason,
        );
        await this.auditBusinessWithdrawal(
          sql,
          scope.userId,
          assignment.publicId,
          assignment.eventPublicId,
          reason,
          assignment.paymentState,
        );
        return;
      }

      const provisional = await this.findProvisionalWinner(sql, assignmentPublicId, true);
      if (!provisional || provisional.paymentState !== 'payment_pending') {
        this.fail(
          'EVENT_HOSTING_ASSIGNMENT_NOT_FOUND',
          'Host assignment not found',
          HttpStatus.NOT_FOUND,
        );
      }
      const profile = await this.profileForUser(
        sql,
        scope.userId,
        provisional.businessProfilePublicId,
        true,
      );
      this.assertOfferManager(profile);
      await sql`
        update event_host_provisional_winners
        set state = 'cancelled', payment_state = 'failed', cancelled_at = now(), updated_at = now()
        where id = ${provisional.id} and state = 'payment_pending'
      `;
      await sql`
        update auction_payment_obligations
        set status = 'cancelled', updated_at = now()
        where id = (
          select auction_payment_obligation_id
          from event_host_provisional_winners where id = ${provisional.id}
        ) and status = 'pending'
      `;
      await this.resetRoundAfterWinnerWithdrawal(
        sql,
        provisional.hostingRoundPublicId,
        scope.userId,
        reason,
      );
      await this.auditBusinessWithdrawal(
        sql,
        scope.userId,
        provisional.publicId,
        provisional.eventPublicId,
        reason,
        'payment_pending',
      );
    });
    return { ok: true };
  }

  private async cancelActiveAssignmentInTransaction(
    sql: Query,
    assignment: AssignmentRow,
    actorUserId: string,
    reason: string,
    applyExistingRefundPolicy: boolean,
  ): Promise<'not_required' | 'refunded_wallet' | 'refund_pending' | 'admin_review'> {
    let paymentState = assignment.paymentState;
    let refundLedgerTransactionId: string | null = null;
    let resolution: 'not_required' | 'refunded_wallet' | 'refund_pending' | 'admin_review' =
      'not_required';

    if (assignment.financialBidAmountKurus !== null) {
      if (!applyExistingRefundPolicy) {
        resolution = 'admin_review';
      } else if (
        assignment.paymentState === 'paid' &&
        assignment.paymentTransactionType === 'auction_business_wallet_payment' &&
        assignment.paymentLedgerPublicId
      ) {
        const reversal = await this.ledger.reverseInTransaction(
          sql,
          assignment.paymentLedgerPublicId,
          {
            actorUserId,
            idempotencyKey: `event-host-refund:${assignment.publicId}`,
            reasonCode: 'event_host_assignment_cancelled',
          },
        );
        paymentState = 'refunded';
        refundLedgerTransactionId = reversal.id;
        resolution = 'refunded_wallet';
      } else if (assignment.paymentState === 'paid') {
        paymentState = 'refund_pending';
        resolution = 'refund_pending';
      } else {
        resolution = 'admin_review';
      }
    }

    await sql`
      update event_host_assignments
      set status = 'cancelled', cancellation_reason = ${reason}, cancelled_at = now(),
          cancelled_by_user_id = ${actorUserId}, payment_state = ${paymentState},
          refund_ledger_transaction_id = coalesce(${refundLedgerTransactionId}, refund_ledger_transaction_id),
          updated_at = now()
      where id = ${assignment.id} and status = 'active'
    `;
    return resolution;
  }

  private async resetRoundAfterWinnerWithdrawal(
    sql: Query,
    roundPublicId: string | null,
    actorUserId: string,
    reason: string,
  ): Promise<void> {
    if (!roundPublicId) return;
    const [creditRound] = await sql<
      { id: string }[]
    >`select id from event_auctions where public_id = ${roundPublicId} and financial_model = 'participation_credits' for update`;
    if (creditRound) {
      // Consumed rights stay consumed. No former losing bid is reactivated.
      await sql`update event_auctions set status = 'closed', selected_bid_id = null, payment_due_at = null,
        awarded_at = null, participation_round = participation_round + 1, updated_at = now() where id = ${creditRound.id} and status = 'awarded'`;
      await sql`insert into auction_status_history(auction_id, from_status, to_status, actor_user_id, reason)
        values (${creditRound.id}, 'awarded', 'closed', ${actorUserId}, ${reason})`;
      return;
    }
    const [round] = await sql<
      { id: string; status: string; selected_bid_id: string | null; amount_kurus: string | null }[]
    >`
      select ea.id, ea.status, ea.selected_bid_id, b.amount_kurus::text
      from event_auctions ea
      left join auction_bids b on b.id = ea.selected_bid_id
      where ea.public_id = ${roundPublicId}
      for update of ea
    `;
    if (!round?.selected_bid_id) return;
    const paymentRequired = BigInt(round.amount_kurus ?? '0') > 0n;
    await sql`
      update auction_bids
      set status = ${paymentRequired ? 'payment_defaulted' : 'disqualified'},
          disqualified_at = case when ${paymentRequired} then disqualified_at else now() end,
          disqualification_reason = case when ${paymentRequired} then disqualification_reason else ${reason} end,
          updated_at = now()
      where id = ${round.selected_bid_id} and status = 'selected'
    `;
    await sql`
      update auction_bids set status = 'submitted', updated_at = now()
      where auction_id = ${round.id} and status = 'not_selected'
    `;
    const nextStatus = paymentRequired ? 'payment_defaulted' : 'closed';
    await sql`
      update event_auctions
      set status = ${nextStatus}, selected_bid_id = null, payment_due_at = null,
          awarded_at = null, updated_at = now()
      where id = ${round.id}
    `;
    await sql`
      insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
      values (${round.id}, ${round.status}, ${nextStatus}, ${actorUserId}, ${reason})
    `;
  }

  private async auditBusinessWithdrawal(
    sql: Query,
    actorUserId: string,
    assignmentPublicId: string,
    eventPublicId: string,
    reason: string,
    paymentState: string,
  ): Promise<void> {
    const metadata = {
      eventPublicId,
      reason,
      paymentState,
      adminReviewRequired: true,
      financialDecisionRequired: true,
      hostingEligibilityReviewRequired: true,
      automaticPenaltyApplied: false,
    };
    await this.audit(
      sql,
      actorUserId,
      'hosting.assignment.business_withdrawn',
      'event_host_assignment',
      assignmentPublicId,
      metadata,
    );
    await this.audit(
      sql,
      actorUserId,
      'hosting.withdrawal.admin_review_requested',
      'event_host_assignment',
      assignmentPublicId,
      metadata,
    );
  }

  async reevaluateAssignment(scope: ViewerScope, assignmentPublicId: string, reason: string) {
    this.assertPlatformAdmin(scope);
    const replacementPublicId = await this.database.sql.begin(async (sql) => {
      const old = await this.requireAssignment(sql, assignmentPublicId, true);
      if (
        old.status !== 'cancelled' ||
        ![
          'event_material_change_requires_admin_reevaluation',
          'business_became_ineligible_requires_admin_reevaluation',
        ].includes(old.cancellationReason ?? '')
      ) {
        this.fail(
          'EVENT_HOSTING_REEVALUATION_NOT_REQUIRED',
          'Assignment does not require re-evaluation',
        );
      }
      const event = await this.requireEvent(sql, old.eventPublicId, scope.userId, true);
      this.assertAdminInScope(scope, event);
      const profile = await this.profileForAssignment(sql, old.id);
      const round = old.hostingRoundPublicId
        ? await this.requireRound(sql, old.hostingRoundPublicId, scope.userId, true)
        : this.directEligibilityRound(event);
      if (round.financialModel === 'participation_credits') {
        this.fail(
          'AUCTION_FRESH_PARTICIPATION_REQUIRED',
          'İhale yeniden katılıma açılmalı; işletme yeniden hak ayırmalıdır.',
          HttpStatus.CONFLICT,
        );
      }
      const eligibility = await this.evaluateEligibility(
        sql,
        round,
        profile,
        Math.max(event.capacity, old.reservedCapacity),
      );
      if (!eligibility.eligible || !profile) {
        await this.audit(
          sql,
          scope.userId,
          'hosting.assignment.reevaluation_failed',
          'event_host_assignment',
          old.publicId,
          { reason, eligibilityReasons: eligibility.reasons, eventPublicId: event.publicId },
        );
        this.fail(
          'EVENT_HOSTING_BUSINESS_NOT_ELIGIBLE',
          eligibility.reasons.join(', '),
          HttpStatus.CONFLICT,
        );
      }
      const offer = old.sourceOfferPublicId
        ? await this.requireOffer(
            sql,
            old.sourceOfferPublicId,
            'id' in round ? round.id : undefined,
          )
        : null;
      const replacement = await this.insertAssignment(sql, {
        eventId: event.id,
        eventPublicId: event.publicId,
        profile,
        actorUserId: scope.userId,
        round: old.hostingRoundPublicId && 'id' in round ? round : null,
        offer,
        reason,
        paymentState: old.paymentState,
        obligationId: null,
      });
      await this.audit(
        sql,
        scope.userId,
        'hosting.assignment.reevaluated',
        'event_host_assignment',
        replacement,
        { reason, previousAssignmentPublicId: old.publicId, eventPublicId: event.publicId },
      );
      await this.enqueueEventNotifications(
        sql,
        event.id,
        event.publicId,
        profile.organizationId,
        scope.userId,
        replacement,
        'hosting.assignment.reevaluated',
      );
      return replacement;
    });
    return this.getAssignment(replacementPublicId);
  }

  async getRound(scope: ViewerScope, roundPublicId: string, includeAllOffers: boolean) {
    const round = await this.requireRound(this.database.sql, roundPublicId, scope.userId);
    const event = this.eventFromRound(round);
    const canManage = this.canManageRound(scope, event);
    let businessProfile: ProfileRow | null = null;
    if (!canManage) {
      businessProfile = await this.profileForRoundViewer(this.database.sql, scope.userId, round);
      if (!businessProfile)
        this.fail('EVENT_HOSTING_ROUND_NOT_FOUND', 'Hosting round not found', HttpStatus.NOT_FOUND);
    }
    const base = await this.toRound(this.database.sql, round, canManage);
    if (includeAllOffers && canManage) {
      if (round.mode === 'sealed_hosting_bid' && !this.canAdminInScope(scope, event)) {
        return { ...base, sealedBidsHidden: true };
      }
      if (round.mode === 'sealed_hosting_bid') {
        // Tur kapanmadan teklifler açıklanmaz. Ancak tur bilgileri gizli
        // değildir; isteği reddetmek yöneticinin liste kaydını hiç
        // açamamasına yol açıyordu, bu yüzden yalnız teklifler gizlenir.
        if (!['closed', 'payment_pending', 'awarded', 'payment_defaulted'].includes(round.status)) {
          return { ...base, sealedBidsHidden: true };
        }
        return { ...base, bids: await this.adminBidsForRound(this.database.sql, round) };
      }
      return { ...base, offers: await this.offersForRound(this.database.sql, round.id) };
    }
    if (businessProfile) {
      const [own] = await this.database.sql<{ public_id: string }[]>`
        select public_id from auction_bids
        where auction_id = ${round.id} and organization_profile_id = ${businessProfile.id}
        limit 1
      `;
      return {
        ...base,
        ...(round.mode === 'sealed_hosting_bid'
          ? {
              myBid: own
                ? this.toBid(await this.requireOffer(this.database.sql, own.public_id, round.id))
                : null,
            }
          : {
              myOffer: own
                ? this.toOffer(await this.requireOffer(this.database.sql, own.public_id, round.id))
                : null,
            }),
      };
    }
    return base;
  }

  async listBusinessOpportunities(scope: ViewerScope, businessProfilePublicId: string) {
    const profile = await this.profileForUser(
      this.database.sql,
      scope.userId,
      businessProfilePublicId,
    );
    this.assertOfferManager(profile);
    const rows = await this.database.sql<RoundRow[]>`
      select ea.id, ea.public_id as "publicId", ea.event_id as "eventId",
        e.public_id as "eventPublicId", e.organizer_type as "eventOrganizerType",
        e.organizer_group_id as "eventOrganizerGroupId", case when gm.role in ('owner','admin') then gm.role::text
          when gm.user_id is not null and exists (
            select 1 from community_role_assignments cra
            where cra.group_id = e.organizer_group_id and cra.user_id = gm.user_id
              and cra.role = 'group_representative' and cra.active = true and cra.revoked_at is null
          ) then 'group_representative' else gm.role::text end as "groupRole",
        e.status as "eventStatus", e.hosting_mode as "eventHostingMode",
        e.starts_at as "eventStartsAt", e.ends_at as "eventEndsAt", e.capacity as "eventCapacity",
        e.title as "eventTitle", e.slug as "eventSlug", e.summary as "eventSummary", e.description as "eventDescription",
        ec.slug as "eventCategorySlug", p.name as "provinceName", p.slug as "provinceSlug",
        d.name as "districtName", d.slug as "districtSlug",
        ea.province_id as "provinceId", ea.district_id as "districtId", ea.scope,
        ea.financial_model as "financialModel", ea.required_participation_credits as "requiredParticipationCredits",
        (ea.participation_locked_at is not null) as "participationLocked",
        ea.mode, ea.status, ea.approval_status as "approvalStatus",
        ea.approval_reason as "approvalReason", ea.reviewed_at as "reviewedAt",
        ea.minimum_registration_count as "minimumRegistrationCount",
        ea.minimum_capacity as "minimumCapacity", ea.opens_at as "opensAt",
        ea.closes_at as "closesAt", ea.payment_window_hours as "paymentWindowHours",
        ea.required_facilities as "requiredFacilities",
        ea.selected_bid_id as "selectedOfferId", ea.created_by_user_id as "createdByUserId",
        ea.created_at as "createdAt", ea.updated_at as "updatedAt"
      from event_auctions ea
      join events e on e.id = ea.event_id
      join event_categories ec on ec.id = e.category_id
      join provinces p on p.id = ea.province_id
      left join districts d on d.id = ea.district_id
      left join group_memberships gm on gm.group_id = e.organizer_group_id
        and gm.user_id = ${scope.userId} and gm.status = 'active'
      where e.status = 'published' and ea.mode = 'hosting_offers' and ea.approval_status = 'approved'
        and e.ends_at > now()
        and ea.status in ('open','closed','winner_selected','payment_pending','awarded','payment_defaulted')
        and ea.province_id = ${profile.provinceId}
        and (ea.scope = 'province' or ea.district_id = ${profile.districtId})
      order by
        case when ea.status = 'open' and now() >= ea.opens_at and now() < ea.closes_at then 0 else 1 end,
        ea.closes_at asc, e.starts_at asc
      limit 60
    `;
    const opportunities = [];
    for (const round of rows) {
      const [own] = await this.database.sql<{ public_id: string }[]>`
        select public_id from auction_bids
        where auction_id = ${round.id} and organization_profile_id = ${profile.id}
        limit 1
      `;
      const eligibility = await this.evaluateEligibility(
        this.database.sql,
        round,
        profile,
        round.minimumCapacity,
      );
      if (!eligibility.eligible && !own) continue;
      const base = await this.toRound(this.database.sql, round);
      opportunities.push({
        ...base,
        eligibility: this.withSubmissionEligibility(round, eligibility),
        ...(round.mode === 'sealed_hosting_bid'
          ? {
              myBid: own
                ? this.toBid(await this.requireOffer(this.database.sql, own.public_id, round.id))
                : null,
            }
          : {
              myOffer: own
                ? this.toOffer(await this.requireOffer(this.database.sql, own.public_id, round.id))
                : null,
            }),
      });
    }
    return opportunities;
  }

  async listManagedRounds(scope: ViewerScope, groupSlug?: string) {
    if (!groupSlug) this.assertPlatformAdmin(scope);
    const rows = await this.database.sql<RoundRow[]>`
      select ea.id, ea.public_id as "publicId", ea.event_id as "eventId",
        ea.financial_model as "financialModel", ea.required_participation_credits as "requiredParticipationCredits",
        (ea.participation_locked_at is not null) as "participationLocked",
        e.public_id as "eventPublicId", e.organizer_type as "eventOrganizerType",
        e.organizer_group_id as "eventOrganizerGroupId", case when gm.role in ('owner','admin') then gm.role::text
          when gm.user_id is not null and exists (
            select 1 from community_role_assignments cra
            where cra.group_id = e.organizer_group_id and cra.user_id = gm.user_id
              and cra.role = 'group_representative' and cra.active = true and cra.revoked_at is null
          ) then 'group_representative' else gm.role::text end as "groupRole",
        e.status as "eventStatus", e.hosting_mode as "eventHostingMode",
        e.starts_at as "eventStartsAt", e.ends_at as "eventEndsAt", e.capacity as "eventCapacity",
        e.title as "eventTitle", e.slug as "eventSlug", e.summary as "eventSummary", e.description as "eventDescription",
        ec.slug as "eventCategorySlug", p.name as "provinceName", p.slug as "provinceSlug",
        d.name as "districtName", d.slug as "districtSlug",
        ea.province_id as "provinceId", ea.district_id as "districtId", ea.scope,
        ea.mode, ea.status, ea.approval_status as "approvalStatus",
        ea.approval_reason as "approvalReason", ea.reviewed_at as "reviewedAt",
        ea.minimum_registration_count as "minimumRegistrationCount",
        ea.minimum_capacity as "minimumCapacity", ea.opens_at as "opensAt",
        ea.closes_at as "closesAt", ea.payment_window_hours as "paymentWindowHours",
        ea.required_facilities as "requiredFacilities",
        ea.selected_bid_id as "selectedOfferId", ea.created_by_user_id as "createdByUserId",
        ea.created_at as "createdAt", ea.updated_at as "updatedAt"
      from event_auctions ea
      join events e on e.id = ea.event_id
      join event_categories ec on ec.id = e.category_id
      join provinces p on p.id = ea.province_id
      left join districts d on d.id = ea.district_id
      left join groups g on g.id = e.organizer_group_id
      left join group_memberships gm on gm.group_id = e.organizer_group_id
        and gm.user_id = ${scope.userId} and gm.status = 'active'
      where (
        (${groupSlug ?? null}::text is not null
          and g.slug = ${groupSlug ?? null}
          and gm.user_id is not null
          and (gm.role in ('owner','admin') or exists (
            select 1 from community_role_assignments cra where cra.group_id = g.id
              and cra.user_id = ${scope.userId} and cra.role = 'group_representative'
              and cra.active = true and cra.revoked_at is null
          )))
        or
        (${groupSlug ?? null}::text is null and (
          ${scope.platformRole} = 'super_admin'
          or (${scope.platformRole} = 'province_admin' and ea.province_id = ${scope.adminProvinceId})
          or (${scope.platformRole} = 'district_admin' and ea.scope = 'district'
            and ea.province_id = ${scope.adminProvinceId}
            and ea.district_id = ${scope.adminDistrictId})
        ))
      )
      order by e.starts_at desc, ea.created_at desc
      limit 80
    `;
    return Promise.all(
      rows.map(async (round) => ({
        ...(await this.toRound(this.database.sql, round, true)),
        assignment: await this.latestAssignmentForRound(round.id),
      })),
    );
  }

  async getManagedRound(scope: ViewerScope, roundPublicId: string, adminOnly = false) {
    const row = await this.requireRound(this.database.sql, roundPublicId, scope.userId);
    if (adminOnly) this.assertAdminInScope(scope, this.eventFromRound(row));
    else this.assertRoundManager(scope, this.eventFromRound(row));
    const round = await this.getRound(scope, roundPublicId, true);
    return { ...round, assignment: await this.latestAssignmentForRound(row.id) };
  }

  async getAssignment(publicId: string) {
    const assignment = await this.findAssignment(this.database.sql, publicId);
    if (assignment) return this.toAssignment(assignment);
    const provisional = await this.findProvisionalWinner(this.database.sql, publicId);
    if (provisional) return this.toAssignment(provisional);
    this.fail(
      'EVENT_HOSTING_ASSIGNMENT_NOT_FOUND',
      'Host assignment not found',
      HttpStatus.NOT_FOUND,
    );
  }

  private async latestAssignmentForRound(roundId: string) {
    const [row] = await this.database.sql<{ publicId: string }[]>`
      select x.public_id as "publicId"
      from (
        select public_id, updated_at from event_host_assignments where hosting_round_id = ${roundId}
        union all
        select public_id, updated_at from event_host_provisional_winners where hosting_round_id = ${roundId}
      ) x
      order by x.updated_at desc
      limit 1
    `;
    return row ? this.getAssignment(row.publicId) : null;
  }

  async participantAggregate(scope: ViewerScope, assignmentPublicId: string) {
    const assignment = await this.requireAssignment(this.database.sql, assignmentPublicId);
    const profile = await this.profileForUser(
      this.database.sql,
      scope.userId,
      assignment.businessProfilePublicId,
    );
    this.assertOfferManager(profile);
    const [aggregate] = await this.database.sql<
      {
        eventSlug: string;
        eventTitle: string;
        startsAt: Date | string;
        endsAt: Date | string;
        registeredParticipantCount: number;
        selfPresentCount: number;
        verifiedAttendanceCount: number;
        newFollowersAfterEventCount: number;
      }[]
    >`
      select e.slug as "eventSlug", e.title as "eventTitle", e.starts_at as "startsAt",
        e.ends_at as "endsAt",
        count(distinct ep.id) filter (
          where ep.status in ('confirmed', 'checked_in')
        )::int as "registeredParticipantCount",
        count(distinct eci.id) filter (
          where eci.attendance_level = 'self_present'
            and eci.official_host_assignment_id = eha.id
        )::int as "selfPresentCount",
        count(distinct eci.id) filter (
          where eci.attendance_level = 'verified'
            and eci.official_host_assignment_id = eha.id
        )::int as "verifiedAttendanceCount",
        (
          select count(*)::int
          from organization_follows follow
          where follow.organization_profile_id = eha.organization_profile_id
            and follow.created_at > e.ends_at
        ) as "newFollowersAfterEventCount"
      from event_host_assignments eha
      join events e on e.id = eha.event_id
      left join event_participations ep on ep.event_id = e.id
      left join event_check_ins eci on eci.participation_id = ep.id
      where eha.id = ${assignment.id}
      group by e.id, eha.organization_profile_id
    `;
    if (!aggregate) {
      this.fail(
        'EVENT_HOSTING_ASSIGNMENT_NOT_FOUND',
        'Host assignment not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return {
      assignmentPublicId: assignment.publicId,
      eventPublicId: assignment.eventPublicId,
      eventSlug: aggregate.eventSlug,
      eventTitle: aggregate.eventTitle,
      startsAt: iso(aggregate.startsAt),
      endsAt: iso(aggregate.endsAt),
      registeredParticipantCount: aggregate.registeredParticipantCount,
      selfPresentCount: aggregate.selfPresentCount,
      verifiedAttendanceCount: aggregate.verifiedAttendanceCount,
      benefitUsedCount: null,
      newFollowersAfterEventCount: aggregate.newFollowersAfterEventCount,
    };
  }

  private async evaluateEligibility(
    sql: Query,
    round: RoundRow,
    profile: ProfileRow | null,
    requiredCapacity: number,
  ): Promise<Eligibility> {
    const missingFacilityKeys = this.missingFacilities(round.requiredFacilities, profile);
    const hasOverlappingOfficialHosting = profile
      ? await this.hasOverlap(
          sql,
          profile.id,
          round.eventId,
          round.eventStartsAt,
          round.eventEndsAt,
        )
      : false;
    const reasons = businessHostingEligibilityReasons({
      profileExists: profile !== null,
      organizationType: profile?.organizationType ?? null,
      verified: profile?.verified ?? false,
      organizationActive: profile?.organizationStatus === 'active',
      profileActive: profile?.profileStatus === 'active',
      membershipAllowed:
        profile?.memberRole === null || ['owner', 'admin'].includes(profile?.memberRole ?? ''),
      membershipActive: profile?.memberStatus === null || profile?.memberStatus === 'active',
      userActive: profile?.userStatus === null || profile?.userStatus === 'active',
      restricted: Boolean(profile?.activePenalty || profile?.activeRestriction),
      locationMatches: Boolean(
        profile &&
        profile.provinceId === round.provinceId &&
        (round.scope === 'province' || profile.districtId === round.districtId),
      ),
      maxCapacity: profile?.maxCapacity ?? null,
      requiredCapacity,
      missingFacilityKeys,
      hasOverlappingOfficialHosting,
    });
    return {
      eligible: reasons.length === 0,
      reasons: [...new Set(reasons)],
      businessProfilePublicId: profile?.publicId ?? null,
      registeredParticipantCount: await this.registeredCount(sql, round.eventId),
      participantCountLabel: 'Kayıtlı katılımcı',
      requiredCapacity,
      maxCapacity: profile?.maxCapacity ?? null,
      missingFacilityKeys,
      hasOverlappingOfficialHosting,
    };
  }

  private async insertAssignment(
    sql: Query,
    params: {
      eventId: string;
      eventPublicId: string;
      profile: ProfileRow;
      actorUserId: string;
      round: RoundRow | null;
      offer: OfferRow | null;
      reason: string;
      paymentState: string;
      obligationId: string | null;
    },
  ): Promise<string> {
    const venue = {
      businessProfilePublicId: params.profile.publicId,
      businessPublicId: params.profile.organizationPublicId,
      businessSlug: params.profile.slug,
      logoUrl: params.profile.hasLogo
        ? `/api/v1/organizations/${params.profile.slug}/media/logo`
        : null,
      displayName: params.profile.displayName,
      venueName: params.profile.displayName,
      addressText: params.profile.addressText,
      mapsUrl: null,
      provinceName: params.profile.provinceName,
      districtName: params.profile.districtName,
      facilities: this.facilitySnapshot(params.profile),
    };
    const [inserted] = await sql<{ public_id: string }[]>`
      insert into event_host_assignments (
        event_id, organization_profile_id, hosting_round_id, source_offer_id,
        assigned_by_user_id, financial_bid_amount_kurus, participant_benefit_snapshot,
        reserved_capacity_snapshot, required_facilities_snapshot, official_venue_snapshot,
        relevant_offer_terms_snapshot, payment_state, auction_payment_obligation_id,
        audit_metadata
      ) values (
        ${params.eventId}, ${params.profile.id}, ${params.round?.id ?? null}, ${params.offer?.id ?? null},
        ${params.actorUserId}, ${params.offer?.financialBidAmountKurus ?? null},
        ${params.offer?.participantBenefit ?? null},
        ${params.offer?.reservedCapacity ?? params.profile.maxCapacity},
        ${JSON.stringify(params.round?.requiredFacilities ?? {})}::jsonb,
        ${JSON.stringify(venue)}::jsonb,
        ${JSON.stringify((params.offer?.relevantOfferTerms as Record<string, unknown>) ?? {})}::jsonb,
        ${params.paymentState}, ${params.obligationId},
        ${JSON.stringify({ reason: params.reason, eventPublicId: params.eventPublicId })}::jsonb
      ) returning public_id
    `;
    if (!inserted)
      this.fail('EVENT_HOSTING_ASSIGNMENT_FAILED', 'Host assignment could not be created');
    return inserted.public_id;
  }

  private async insertProvisionalWinner(
    sql: Query,
    params: {
      eventId: string;
      eventPublicId: string;
      profile: ProfileRow;
      actorUserId: string;
      round: RoundRow;
      offer: OfferRow;
      reason: string;
      obligationId: string | null;
    },
  ): Promise<string> {
    if (!params.obligationId || params.offer.financialBidAmountKurus === null) {
      this.fail(
        'EVENT_HOSTING_PAYMENT_OBLIGATION_REQUIRED',
        'Selected sealed bid requires a payment obligation',
      );
    }
    const venue = {
      businessProfilePublicId: params.profile.publicId,
      businessPublicId: params.profile.organizationPublicId,
      businessSlug: params.profile.slug,
      logoUrl: params.profile.hasLogo
        ? `/api/v1/organizations/${params.profile.slug}/media/logo`
        : null,
      displayName: params.profile.displayName,
      venueName: params.profile.displayName,
      addressText: params.profile.addressText,
      mapsUrl: null,
      provinceName: params.profile.provinceName,
      districtName: params.profile.districtName,
      facilities: this.facilitySnapshot(params.profile),
    };
    const [inserted] = await sql<{ public_id: string }[]>`
      insert into event_host_provisional_winners (
        event_id, organization_profile_id, hosting_round_id, source_bid_id,
        selected_by_user_id, financial_bid_amount_kurus, participant_benefit_snapshot,
        reserved_capacity_snapshot, required_facilities_snapshot, official_venue_snapshot,
        relevant_offer_terms_snapshot, auction_payment_obligation_id, selection_reason,
        audit_metadata
      ) values (
        ${params.eventId}, ${params.profile.id}, ${params.round.id}, ${params.offer.id},
        ${params.actorUserId}, ${params.offer.financialBidAmountKurus},
        ${params.offer.participantBenefit}, ${params.offer.reservedCapacity},
        ${JSON.stringify(params.round.requiredFacilities)}::jsonb,
        ${JSON.stringify(venue)}::jsonb,
        ${JSON.stringify((params.offer.relevantOfferTerms as Record<string, unknown>) ?? {})}::jsonb,
        ${params.obligationId}, ${params.reason},
        ${JSON.stringify({ reason: params.reason, eventPublicId: params.eventPublicId })}::jsonb
      ) returning public_id
    `;
    if (!inserted) {
      this.fail(
        'EVENT_HOSTING_PROVISIONAL_WINNER_FAILED',
        'Provisional winner could not be created',
      );
    }
    return inserted.public_id;
  }

  private async enqueueEventNotifications(
    sql: Query,
    eventId: string,
    eventPublicId: string,
    organizationId: string,
    actorUserId: string,
    assignmentPublicId: string,
    action: string,
  ): Promise<void> {
    const registeredCount = await this.registeredCount(sql, eventId);
    const [context] = await sql<
      {
        eventSlug: string;
        eventTitle: string;
        startsAt: Date | string;
        endsAt: Date | string;
        participantBenefit: string | null;
        businessPublicId: string | null;
        businessProfilePublicId: string | null;
        businessName: string | null;
        venueName: string | null;
        addressText: string | null;
        provinceName: string | null;
        districtName: string | null;
      }[]
    >`
      select e.slug as "eventSlug", e.title as "eventTitle", e.starts_at as "startsAt",
        e.ends_at as "endsAt", eha.participant_benefit_snapshot as "participantBenefit",
        eha.official_venue_snapshot->>'businessPublicId' as "businessPublicId",
        eha.official_venue_snapshot->>'businessProfilePublicId' as "businessProfilePublicId",
        eha.official_venue_snapshot->>'displayName' as "businessName",
        eha.official_venue_snapshot->>'venueName' as "venueName",
        eha.official_venue_snapshot->>'addressText' as "addressText",
        eha.official_venue_snapshot->>'provinceName' as "provinceName",
        eha.official_venue_snapshot->>'districtName' as "districtName"
      from events e
      join event_host_assignments eha on eha.event_id = e.id
      where e.id = ${eventId} and eha.public_id = ${assignmentPublicId}
      limit 1
    `;
    const metadata = {
      action,
      assignmentPublicId,
      registeredParticipantCount: registeredCount,
      participantCountLabel: 'Kayıtlı katılımcı',
      event: context
        ? {
            publicId: eventPublicId,
            slug: context.eventSlug,
            title: context.eventTitle,
            startsAt: iso(context.startsAt),
            endsAt: iso(context.endsAt),
          }
        : { publicId: eventPublicId },
      business: context
        ? {
            publicId: context.businessPublicId,
            profilePublicId: context.businessProfilePublicId,
            name: context.businessName,
          }
        : null,
      venue: context
        ? {
            name: context.venueName,
            addressText: context.addressText,
            provinceName: context.provinceName,
            districtName: context.districtName,
          }
        : null,
      participantBenefit: context?.participantBenefit ?? null,
    };
    await sql`
      insert into notifications (
        recipient_user_id, actor_user_id, type, entity_type, entity_public_id,
        title_key, message_key, metadata_json, dedupe_key
      )
      select recipients.user_id, ${actorUserId}, 'event_update', 'event', ${eventPublicId},
        'notifications.event_update.title', 'notifications.event_update.message',
        ${JSON.stringify(metadata)}::jsonb,
        ${`${action}:${assignmentPublicId}:`} || recipients.user_id::text
      from (
        select ep.user_id
        from event_participations ep
        where ep.event_id = ${eventId}
          and ep.status in ('confirmed', 'waitlisted', 'checked_in')
        union
        select om.user_id
        from organization_memberships om
        where om.organization_id = ${organizationId}
          and om.status = 'active'
          and om.role in ('owner', 'admin')
      ) recipients
      where recipients.user_id <> ${actorUserId}
      on conflict (recipient_user_id, dedupe_key) do nothing
    `;
  }

  private async requireSettings(sql: Query): Promise<SettingsRow> {
    const [row] = await sql<SettingsRow[]>`
      select small_meeting_max as "smallMeetingMax", hosting_offers_max as "hostingOffersMax",
        sealed_bid_suggested_min as "sealedBidSuggestedMin",
        sealed_bid_min_registrations as "sealedBidMinRegistrations",
        updated_by_user_id as "updatedByUserId", updated_at as "updatedAt"
      from event_hosting_settings where id = true
    `;
    if (!row) this.fail('EVENT_HOSTING_SETTINGS_NOT_FOUND', 'Hosting settings not found');
    return row;
  }

  private async requireEvent(
    sql: Query,
    publicId: string,
    userId: string,
    lock = false,
  ): Promise<EventContext> {
    if (!UUID_RE.test(publicId))
      this.fail('EVENT_NOT_FOUND', 'Event not found', HttpStatus.NOT_FOUND);
    const rows = await sql<EventContext[]>`
      select e.id, e.public_id as "publicId", e.organizer_type as "organizerType",
        e.organizer_group_id as "organizerGroupId", case when gm.role in ('owner','admin') then gm.role::text
          when gm.user_id is not null and exists (
            select 1 from community_role_assignments cra
            where cra.group_id = e.organizer_group_id and cra.user_id = gm.user_id
              and cra.role = 'group_representative' and cra.active = true and cra.revoked_at is null
          ) then 'group_representative' else gm.role::text end as "groupRole",
        e.province_id as "provinceId", e.district_id as "districtId", e.scope,
        e.status, e.hosting_mode as "hostingMode", e.capacity,
        e.starts_at as "startsAt", e.ends_at as "endsAt", e.confirmed_count as "confirmedCount"
      from events e
      left join group_memberships gm on gm.group_id = e.organizer_group_id
        and gm.user_id = ${userId} and gm.status = 'active'
      where e.public_id = ${publicId}
      limit 1
      ${lock ? this.database.sql`for update of e` : this.database.sql``}
    `;
    const row = rows[0];
    if (!row) this.fail('EVENT_NOT_FOUND', 'Event not found', HttpStatus.NOT_FOUND);
    return row;
  }

  private async requireRound(
    sql: Query,
    publicId: string,
    userId: string,
    lock = false,
  ): Promise<RoundRow> {
    if (!UUID_RE.test(publicId))
      this.fail('EVENT_HOSTING_ROUND_NOT_FOUND', 'Hosting round not found', HttpStatus.NOT_FOUND);
    if (lock) {
      // Event edits and every bid/host writer acquire locks in the same order.
      await sql`select e.id from events e join event_auctions ea on ea.event_id = e.id
        where ea.public_id = ${publicId} for update of e`;
    }
    const rows = await sql<RoundRow[]>`
      select ea.id, ea.public_id as "publicId", ea.event_id as "eventId",
        ea.financial_model as "financialModel", ea.required_participation_credits as "requiredParticipationCredits",
        (ea.participation_locked_at is not null) as "participationLocked",
        e.public_id as "eventPublicId", e.organizer_type as "eventOrganizerType",
        e.organizer_group_id as "eventOrganizerGroupId", case when gm.role in ('owner','admin') then gm.role::text
          when gm.user_id is not null and exists (
            select 1 from community_role_assignments cra
            where cra.group_id = e.organizer_group_id and cra.user_id = gm.user_id
              and cra.role = 'group_representative' and cra.active = true and cra.revoked_at is null
          ) then 'group_representative' else gm.role::text end as "groupRole",
        e.status as "eventStatus", e.hosting_mode as "eventHostingMode",
        e.starts_at as "eventStartsAt", e.ends_at as "eventEndsAt", e.capacity as "eventCapacity",
        e.title as "eventTitle", e.slug as "eventSlug", e.summary as "eventSummary", e.description as "eventDescription",
        ec.slug as "eventCategorySlug", p.name as "provinceName", p.slug as "provinceSlug",
        d.name as "districtName", d.slug as "districtSlug",
        ea.province_id as "provinceId", ea.district_id as "districtId", ea.scope,
        ea.mode, ea.status, ea.approval_status as "approvalStatus",
        ea.approval_reason as "approvalReason", ea.reviewed_at as "reviewedAt",
        ea.minimum_registration_count as "minimumRegistrationCount",
        ea.minimum_capacity as "minimumCapacity", ea.opens_at as "opensAt",
        ea.closes_at as "closesAt", ea.payment_window_hours as "paymentWindowHours",
        ea.required_facilities as "requiredFacilities",
        ea.selected_bid_id as "selectedOfferId", ea.created_by_user_id as "createdByUserId",
        ea.created_at as "createdAt", ea.updated_at as "updatedAt"
      from event_auctions ea
      join events e on e.id = ea.event_id
      join event_categories ec on ec.id = e.category_id
      join provinces p on p.id = ea.province_id
      left join districts d on d.id = ea.district_id
      left join group_memberships gm on gm.group_id = e.organizer_group_id
        and gm.user_id = ${userId} and gm.status = 'active'
      where ea.public_id = ${publicId}
      limit 1
      ${lock ? this.database.sql`for update of ea` : this.database.sql``}
    `;
    const row = rows[0];
    if (!row)
      this.fail('EVENT_HOSTING_ROUND_NOT_FOUND', 'Hosting round not found', HttpStatus.NOT_FOUND);
    return row;
  }

  private async requireOffer(
    sql: Query,
    publicId: string,
    roundId?: string,
    lock = false,
  ): Promise<OfferRow> {
    if (!UUID_RE.test(publicId))
      this.fail('EVENT_HOSTING_OFFER_NOT_FOUND', 'Hosting offer not found', HttpStatus.NOT_FOUND);
    const rows = await sql<OfferRow[]>`
      select b.id, b.public_id as "publicId", e.public_id as "eventPublicId",
        op.public_id as "businessProfilePublicId", ea.public_id as "hostingRoundPublicId",
        b.organization_profile_id as "organizationProfileId",
        b.amount_kurus as "financialBidAmountKurus", b.participant_benefit as "participantBenefit",
        b.capacity_snapshot as "reservedCapacity",
        b.amenity_snapshot_json as "availableFacilities", b.message,
        o.public_id as "businessPublicId", op.display_name as "businessDisplayName",
        op.address_text as "businessAddressText", p.name as "businessProvinceName",
        d.name as "businessDistrictName",
        b.offer_terms_json as "relevantOfferTerms", b.status,
        b.submitted_at as "submittedAt", b.updated_at as "updatedAt"
      from auction_bids b
      join event_auctions ea on ea.id = b.auction_id
      join events e on e.id = b.event_id
      join organization_profiles op on op.id = b.organization_profile_id
      join organizations o on o.id = op.organization_id
      join provinces p on p.id = op.province_id
      join districts d on d.id = op.district_id
      where b.public_id = ${publicId}
        and (${roundId ?? null}::uuid is null or b.auction_id = ${roundId ?? null}::uuid)
      limit 1
      ${lock ? this.database.sql`for update of b` : this.database.sql``}
    `;
    const row = rows[0];
    if (!row)
      this.fail('EVENT_HOSTING_OFFER_NOT_FOUND', 'Hosting offer not found', HttpStatus.NOT_FOUND);
    return row;
  }

  private async requireAssignment(
    sql: Query,
    publicId: string,
    lock = false,
  ): Promise<AssignmentRow> {
    if (!UUID_RE.test(publicId))
      this.fail(
        'EVENT_HOSTING_ASSIGNMENT_NOT_FOUND',
        'Host assignment not found',
        HttpStatus.NOT_FOUND,
      );
    const row = await this.findAssignment(sql, publicId, lock);
    if (!row)
      this.fail(
        'EVENT_HOSTING_ASSIGNMENT_NOT_FOUND',
        'Host assignment not found',
        HttpStatus.NOT_FOUND,
      );
    return row;
  }

  private async findAssignment(
    sql: Query,
    publicId: string,
    lock = false,
  ): Promise<AssignmentRow | null> {
    if (!UUID_RE.test(publicId)) return null;
    if (lock) {
      await sql`select e.id from events e
        join event_host_assignments eha on eha.event_id = e.id
        where eha.public_id = ${publicId} for update of e`;
    }
    const rows = await sql<AssignmentRow[]>`
      ${this.assignmentSelect()}
      where eha.public_id = ${publicId}
      limit 1
      ${lock ? this.database.sql`for update of eha` : this.database.sql``}
    `;
    return rows[0] ?? null;
  }

  private async findProvisionalWinner(
    sql: Query,
    publicId: string,
    lock = false,
  ): Promise<AssignmentRow | null> {
    if (!UUID_RE.test(publicId)) return null;
    if (lock) {
      await sql`select e.id from events e
        join event_host_provisional_winners hpw on hpw.event_id = e.id
        where hpw.public_id = ${publicId} for update of e`;
    }
    const [row] = await sql<AssignmentRow[]>`
      select hpw.id, hpw.public_id as "publicId", hpw.event_id as "eventId",
        e.public_id as "eventPublicId", op.public_id as "businessProfilePublicId",
        hpw.organization_profile_id as "organizationProfileId",
        ea.public_id as "hostingRoundPublicId", b.public_id as "sourceOfferPublicId",
        'provisional'::text as status,
        hpw.financial_bid_amount_kurus as "financialBidAmountKurus",
        hpw.participant_benefit_snapshot as "participantBenefit",
        hpw.reserved_capacity_snapshot as "reservedCapacity",
        hpw.required_facilities_snapshot as "requiredFacilities",
        hpw.official_venue_snapshot as "officialVenue",
        hpw.relevant_offer_terms_snapshot as "relevantOfferTerms",
        hpw.payment_state as "paymentState", null::uuid as "paymentLedgerPublicId",
        null::text as "paymentTransactionType", hpw.selected_at as "assignedAt",
        hpw.selected_by_user_id as "assignedByUserId",
        null::text as "cancellationReason", null::timestamptz as "cancelledAt",
        null::uuid as "cancelledByUserId", hpw.audit_metadata as "auditMetadata",
        hpw.created_at as "createdAt", hpw.updated_at as "updatedAt"
      from event_host_provisional_winners hpw
      join events e on e.id = hpw.event_id
      join organization_profiles op on op.id = hpw.organization_profile_id
      join event_auctions ea on ea.id = hpw.hosting_round_id
      join auction_bids b on b.id = hpw.source_bid_id
      where hpw.public_id = ${publicId}
      limit 1
      ${lock ? this.database.sql`for update of hpw` : this.database.sql``}
    `;
    return row ?? null;
  }

  private assignmentSelect() {
    return this.database.sql`
      select eha.id, eha.public_id as "publicId", eha.event_id as "eventId",
        e.public_id as "eventPublicId", op.public_id as "businessProfilePublicId",
        eha.organization_profile_id as "organizationProfileId",
        ea.public_id as "hostingRoundPublicId", b.public_id as "sourceOfferPublicId",
        eha.status, eha.financial_bid_amount_kurus as "financialBidAmountKurus",
        eha.participant_benefit_snapshot as "participantBenefit",
        eha.reserved_capacity_snapshot as "reservedCapacity",
        eha.required_facilities_snapshot as "requiredFacilities",
        eha.official_venue_snapshot as "officialVenue",
        eha.relevant_offer_terms_snapshot as "relevantOfferTerms",
        eha.payment_state as "paymentState", plt.public_id as "paymentLedgerPublicId",
        plt.transaction_type as "paymentTransactionType", eha.assigned_at as "assignedAt",
        eha.assigned_by_user_id as "assignedByUserId",
        eha.cancellation_reason as "cancellationReason", eha.cancelled_at as "cancelledAt",
        eha.cancelled_by_user_id as "cancelledByUserId", eha.audit_metadata as "auditMetadata",
        eha.created_at as "createdAt", eha.updated_at as "updatedAt"
      from event_host_assignments eha
      join events e on e.id = eha.event_id
      join organization_profiles op on op.id = eha.organization_profile_id
      left join ledger_transactions plt on plt.id = eha.payment_ledger_transaction_id
      left join event_auctions ea on ea.id = eha.hosting_round_id
      left join auction_bids b on b.id = eha.source_offer_id
    `;
  }

  private async profileForUser(sql: Query, userId: string, publicId: string, lock = false) {
    return this.profileQuery(sql, publicId, userId, undefined, lock);
  }

  private async profileByPublicId(sql: Query, publicId: string) {
    return this.profileQuery(sql, publicId, undefined, undefined, true);
  }

  private async profileById(sql: Query, id: string) {
    return this.profileQuery(sql, undefined, undefined, id, true);
  }

  private async profileForAssignment(sql: Query, assignmentId: string) {
    const [row] = await sql<{ organization_profile_id: string }[]>`
      select organization_profile_id from event_host_assignments where id = ${assignmentId}
    `;
    return row ? this.profileById(sql, row.organization_profile_id) : null;
  }

  private async profileQuery(
    sql: Query,
    publicId?: string,
    userId?: string,
    id?: string,
    lock = false,
  ): Promise<ProfileRow | null> {
    if (publicId && !UUID_RE.test(publicId)) return null;
    const rows = await sql<ProfileRow[]>`
      select op.id, op.public_id as "publicId", op.organization_id as "organizationId",
        o.public_id as "organizationPublicId", op.slug, op.display_name as "displayName",
        (op.logo_key is not null) as "hasLogo",
        o.type as "organizationType", o.status as "organizationStatus",
        op.status as "profileStatus", op.verified, op.province_id as "provinceId",
        op.district_id as "districtId", op.address_text as "addressText",
        op.max_capacity as "maxCapacity", op.has_internet as "hasInternet",
        op.service_type as "serviceType", op.smoking_allowed as "smokingAllowed",
        op.has_kids_area as "hasKidsArea", op.has_alcohol_service as "hasAlcoholService",
        op.has_air_conditioning as "hasAirConditioning", op.has_music as "hasMusic",
        p.name as "provinceName", d.name as "districtName", om.role as "memberRole",
        om.status as "memberStatus", u.status as "userStatus",
        exists (
          select 1 from auction_penalties ap
          where ap.organization_profile_id = op.id and ap.status = 'active'
            and (ap.ends_at is null or ap.ends_at > now())
        ) as "activePenalty",
        exists (
          select 1 from moderation_sanctions ms
          where ms.target_user_id = ${userId ?? null}::uuid and ms.status = 'active'
            and ms.starts_at <= now() and (ms.expires_at is null or ms.expires_at > now())
            and (ms.sanction_type in ('suspension','permanent_closure')
              or (ms.sanction_type = 'temporary_restriction' and ms.restriction_scope = 'organization_actions'))
        ) as "activeRestriction"
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      join provinces p on p.id = op.province_id
      join districts d on d.id = op.district_id
      left join organization_memberships om on om.organization_id = o.id
        and (om.profile_id is null or om.profile_id = op.id)
        and om.user_id = ${userId ?? null}::uuid
      left join users u on u.id = ${userId ?? null}::uuid
      where (${publicId ?? null}::uuid is null or op.public_id = ${publicId ?? null}::uuid)
        and (${id ?? null}::uuid is null or op.id = ${id ?? null}::uuid)
        and (${userId ?? null}::uuid is null or om.user_id is not null)
      order by case when om.role in ('owner','admin') then 0 else 1 end
      limit 1
      ${lock ? this.database.sql`for update of op` : this.database.sql``}
    `;
    return rows[0] ?? null;
  }

  private async profileForRoundViewer(sql: Query, userId: string, round: RoundRow) {
    const rows = await sql<{ public_id: string }[]>`
      select op.public_id
      from organization_profiles op
      join organization_memberships om on om.organization_id = op.organization_id
        and (om.profile_id is null or om.profile_id = op.id)
      where om.user_id = ${userId} and om.status = 'active' and om.role in ('owner','admin')
        and op.province_id = ${round.provinceId}
        and (${round.scope} = 'province' or op.district_id = ${round.districtId})
      order by op.created_at asc
    `;
    const [existing] = await sql<{ public_id: string }[]>`
      select op.public_id
      from auction_bids b
      join organization_profiles op on op.id = b.organization_profile_id
      join organization_memberships om on om.organization_id = op.organization_id
        and (om.profile_id is null or om.profile_id = op.id)
      where b.auction_id = ${round.id} and om.user_id = ${userId}
        and om.status = 'active' and om.role in ('owner','admin')
      order by b.submitted_at desc
      limit 1
    `;
    if (existing) return this.profileForUser(sql, userId, existing.public_id);
    if (
      round.eventStatus !== 'published' ||
      round.approvalStatus !== 'approved' ||
      round.status === 'draft'
    )
      return null;
    for (const row of rows) {
      const profile = await this.profileForUser(sql, userId, row.public_id);
      const eligibility = await this.evaluateEligibility(
        sql,
        round,
        profile,
        round.minimumCapacity,
      );
      if (profile && eligibility.eligible) return profile;
    }
    return null;
  }

  private async adminBidsForRound(sql: Query, round: RoundRow) {
    const rows = await sql<{ public_id: string }[]>`
      select public_id
      from auction_bids
      where auction_id = ${round.id}
        and status in ('submitted', 'selected', 'not_selected', 'payment_defaulted')
      order by submitted_at asc, public_id asc
    `;
    const comparisons = [];
    for (const row of rows) {
      const offer = await this.requireOffer(sql, row.public_id, round.id);
      const profile = await this.profileById(sql, offer.organizationProfileId);
      const eligibility = await this.evaluateEligibility(
        sql,
        round,
        profile,
        Math.max(round.minimumCapacity, round.eventCapacity, offer.reservedCapacity),
      );
      if (!profile || !eligibility.eligible) continue;
      comparisons.push({
        ...this.toBid(offer),
        facilityMatch: eligibility.missingFacilityKeys.length === 0,
        businessVerification: {
          verified: profile.verified,
          organizationStatus: profile.organizationStatus,
          profileStatus: profile.profileStatus,
        },
        eligibility: {
          eligible: eligibility.eligible,
          reasons: eligibility.reasons,
          requiredCapacity: eligibility.requiredCapacity,
          currentMaxCapacity: eligibility.maxCapacity,
          missingFacilityKeys: eligibility.missingFacilityKeys,
          hasScheduleConflict: eligibility.hasOverlappingOfficialHosting,
        },
        hostingHistory: await this.hostingHistory(sql, profile.id),
      });
    }
    return comparisons;
  }

  private async hostingHistory(sql: Query, profileId: string) {
    const [row] = await sql<{ completedHostingCount: number; paymentDefaultCount: number }[]>`
      select
        (
          select count(distinct eha.event_id)::int
          from event_host_assignments eha
          join events e on e.id = eha.event_id
          where eha.organization_profile_id = ${profileId}
            and e.status = 'completed'
            and eha.status in ('active', 'replaced')
        ) as "completedHostingCount",
        (
          select count(*)::int
          from auction_penalties ap
          where ap.organization_profile_id = ${profileId}
            and ap.type = 'payment_default'
        ) as "paymentDefaultCount"
    `;
    return {
      completedHostingCount: row?.completedHostingCount ?? 0,
      paymentDefaultCount: row?.paymentDefaultCount ?? 0,
    };
  }

  private async offersForRound(sql: Query, roundId: string) {
    const rows = await sql<{ public_id: string }[]>`
      select public_id from auction_bids where auction_id = ${roundId}
      order by submitted_at asc, public_id asc
    `;
    return Promise.all(
      rows.map(async (row: { public_id: string }) =>
        this.toOffer(await this.requireOffer(sql, row.public_id, roundId)),
      ),
    );
  }

  private async hasOverlap(
    sql: Query,
    profileId: string,
    eventId: string,
    startsAt: Date | string,
    endsAt: Date | string,
  ): Promise<boolean> {
    const [row] = await sql<{ exists: boolean }[]>`
      select exists (
        select 1 from (
          select eha.event_id
          from event_host_assignments eha
          where eha.organization_profile_id = ${profileId} and eha.status = 'active'
          union all
          select hpw.event_id
          from event_host_provisional_winners hpw
          where hpw.organization_profile_id = ${profileId} and hpw.state = 'payment_pending'
        ) hosting
        join events e on e.id = hosting.event_id
        where hosting.event_id <> ${eventId}
          and tstzrange(e.starts_at, e.ends_at, '[)')
            && tstzrange(${iso(startsAt)}::timestamptz, ${iso(endsAt)}::timestamptz, '[)')
      ) as exists
    `;
    return Boolean(row?.exists);
  }

  private async registeredCount(sql: Query, eventId: string): Promise<number> {
    const [row] = await sql<{ count: number }[]>`
      select count(*)::int as count
      from event_participations
      where event_id = ${eventId} and status in ('confirmed', 'checked_in')
    `;
    return row?.count ?? 0;
  }

  private missingFacilities(requiredValue: unknown, profile: ProfileRow | null): string[] {
    const required = isRecord(requiredValue) ? requiredValue : {};
    const missing: string[] = [];
    const booleans = [
      'hasInternet',
      'smokingAllowed',
      'hasKidsArea',
      'hasAlcoholService',
      'hasAirConditioning',
      'hasMusic',
    ] as const;
    for (const key of booleans) {
      if (required[key] === true && profile?.[key] !== true) missing.push(key);
    }
    if (typeof required.serviceType === 'string' && profile?.serviceType !== required.serviceType) {
      missing.push('serviceType');
    }
    return missing;
  }

  private facilitySnapshot(profile: ProfileRow) {
    return {
      hasInternet: profile.hasInternet,
      serviceType: profile.serviceType,
      smokingAllowed: profile.smokingAllowed,
      hasKidsArea: profile.hasKidsArea,
      hasAlcoholService: profile.hasAlcoholService,
      hasAirConditioning: profile.hasAirConditioning,
      hasMusic: profile.hasMusic,
    };
  }

  private directEligibilityRound(event: EventContext): RoundRow {
    return {
      approvalStatus: 'approved',
      approvalReason: null,
      reviewedAt: null,
      id: '',
      publicId: '',
      eventId: event.id,
      eventPublicId: event.publicId,
      eventOrganizerType: event.organizerType,
      eventOrganizerGroupId: event.organizerGroupId,
      groupRole: event.groupRole,
      eventStatus: event.status,
      eventHostingMode: event.hostingMode,
      eventStartsAt: event.startsAt,
      eventEndsAt: event.endsAt,
      eventCapacity: event.capacity,
      eventTitle: '',
      eventSlug: '',
      eventSummary: null,
      eventDescription: '',
      eventCategorySlug: '',
      provinceName: '',
      provinceSlug: '',
      districtName: null,
      districtSlug: null,
      provinceId: event.provinceId,
      districtId: event.districtId,
      scope: event.scope,
      mode: 'hosting_offers',
      status: 'closed',
      minimumRegistrationCount: 0,
      minimumCapacity: event.capacity,
      paymentWindowHours: 24,
      opensAt: event.startsAt,
      closesAt: event.endsAt,
      requiredFacilities: {},
      selectedOfferId: null,
      createdByUserId: '',
      createdAt: event.startsAt,
      updatedAt: event.startsAt,
    };
  }

  private eventFromRound(round: RoundRow): EventContext {
    return {
      id: round.eventId,
      publicId: round.eventPublicId,
      organizerType: round.eventOrganizerType,
      organizerGroupId: round.eventOrganizerGroupId,
      groupRole: round.groupRole,
      provinceId: round.provinceId,
      districtId: round.districtId,
      scope: round.scope,
      status: round.eventStatus,
      hostingMode: round.eventHostingMode,
      capacity: round.eventCapacity,
      startsAt: round.eventStartsAt,
      endsAt: round.eventEndsAt,
      confirmedCount: 0,
    };
  }

  private assertHostingEventSupported(event: EventContext): void {
    if (!['group', 'platform_admin'].includes(event.organizerType)) {
      this.fail(
        'EVENT_HOSTING_EVENT_TYPE_NOT_SUPPORTED',
        'Hosting lifecycle is limited to group and platform-admin events',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private assertSubmissionWindow(round: RoundRow): void {
    const problem = hostingSubmissionProblem(round);
    if (problem) this.fail(problem.code, problem.message);
  }

  private withSubmissionEligibility(round: RoundRow, eligibility: Eligibility): Eligibility {
    const problem = hostingSubmissionProblem(round);
    return problem
      ? {
          ...eligibility,
          eligible: false,
          reasons: [...new Set([...eligibility.reasons, problem.code])],
        }
      : eligibility;
  }

  private assertOfferManager(profile: ProfileRow | null): asserts profile is ProfileRow {
    if (
      !profile ||
      !['owner', 'admin'].includes(profile.memberRole ?? '') ||
      profile.memberStatus !== 'active' ||
      profile.userStatus !== 'active'
    ) {
      this.fail(
        'EVENT_HOSTING_OFFER_FORBIDDEN',
        'Active business owner or manager authority is required',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private assertWinnerAuthority(scope: ViewerScope, round: RoundRow): void {
    const event = this.eventFromRound(round);
    if (
      !canSelectHostingWinner({
        mode: round.mode,
        organizerType: event.organizerType,
        groupRole: event.groupRole,
        isAdminInScope: this.canAdminInScope(scope, event),
        isSuperAdmin: scope.platformRole === 'super_admin',
      })
    ) {
      this.fail(
        'EVENT_HOSTING_WINNER_SELECTION_FORBIDDEN',
        'Winner selection authority is required',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private assertRoundManager(scope: ViewerScope, event: EventContext): void {
    this.assertHostingEventSupported(event);
    if (!this.canManageRound(scope, event)) {
      this.fail('EVENT_HOSTING_FORBIDDEN', 'Hosting management is forbidden', HttpStatus.FORBIDDEN);
    }
  }

  private canManageRound(scope: ViewerScope, event: EventContext): boolean {
    if (
      event.organizerType === 'group' &&
      ['owner', 'admin', 'group_representative'].includes(event.groupRole ?? '')
    ) {
      return true;
    }
    return this.canAdminInScope(scope, event);
  }

  private assertEventReadableOrManageable(scope: ViewerScope, event: EventContext): void {
    if (this.canManageRound(scope, event)) return;
    if (
      event.status === 'published' &&
      event.provinceId === scope.provinceId &&
      (event.scope === 'province' || event.districtId === scope.districtId)
    )
      return;
    this.fail('EVENT_NOT_FOUND', 'Event not found', HttpStatus.NOT_FOUND);
  }

  private assertAdminInScope(scope: ViewerScope, event: EventContext): void {
    if (!this.canAdminInScope(scope, event)) {
      this.fail(
        'EVENT_HOSTING_ADMIN_REQUIRED',
        'Admin authority is required',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private canAdminInScope(scope: ViewerScope, event: EventContext): boolean {
    if (scope.platformRole === 'super_admin') return true;
    if (scope.platformRole === 'province_admin') return scope.adminProvinceId === event.provinceId;
    if (scope.platformRole === 'district_admin') {
      return (
        event.scope === 'district' &&
        scope.adminProvinceId === event.provinceId &&
        scope.adminDistrictId === event.districtId
      );
    }
    return false;
  }

  private assertPlatformAdmin(scope: ViewerScope): void {
    if (scope.platformRole === 'standard_user') {
      this.fail(
        'EVENT_HOSTING_ADMIN_REQUIRED',
        'Admin authority is required',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private assertSuperAdmin(scope: ViewerScope): void {
    if (scope.platformRole !== 'super_admin') {
      this.fail('SUPER_ADMIN_REQUIRED', 'Super admin required', HttpStatus.FORBIDDEN);
    }
  }

  private async transitionRound(
    sql: Query,
    round: RoundRow,
    toStatus: 'draft' | 'open' | 'closed',
    actorUserId: string,
    reason: string | null,
  ) {
    await sql`update event_auctions set status = ${toStatus}, updated_at = now() where id = ${round.id}`;
    await sql`
      insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
      values (${round.id}, ${round.status}, ${toStatus}, ${actorUserId}, ${reason})
    `;
  }

  private async audit(
    sql: Query,
    actorUserId: string,
    action: string,
    targetType: string,
    targetPublicId: string | null,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await sql`
      insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
      values (${actorUserId}, ${action}, ${targetType}, ${targetPublicId}, ${JSON.stringify(metadata)}::jsonb, ${auditScopeColumns(sql, actorUserId)})
    `;
  }

  private toSettings(row: SettingsRow) {
    return {
      smallMeetingMax: row.smallMeetingMax,
      hostingOffersMax: row.hostingOffersMax,
      sealedBidSuggestedMin: row.sealedBidSuggestedMin,
      sealedBidMinRegistrations: row.sealedBidMinRegistrations,
      updatedByUserId: row.updatedByUserId,
      updatedAt: iso(row.updatedAt),
    };
  }

  private async roundRequirementsLocked(sql: Query, row: RoundRow): Promise<boolean> {
    if (row.status !== 'draft') return true;
    const [history] = await sql<{ locked: boolean }[]>`
      select exists (
        select 1 from auction_status_history
        where auction_id = ${row.id} and (from_status = 'open' or to_status = 'open')
      ) or exists (
        select 1 from auction_bids where auction_id = ${row.id}
      ) as locked
    `;
    return Boolean(history?.locked);
  }

  private async toRound(sql: Query, row: RoundRow, canManage = false) {
    const [creditModel] =
      await sql`select financial_model, required_participation_credits, participation_locked_at, participation_round from event_auctions where id = ${row.id}`;
    const registeredParticipantCount = await this.registeredCount(sql, row.eventId);
    const expectedDurationMinutes = Math.max(
      1,
      Math.round(
        (new Date(row.eventEndsAt).getTime() - new Date(row.eventStartsAt).getTime()) / 60_000,
      ),
    );
    const requiredFacilities = isRecord(row.requiredFacilities) ? row.requiredFacilities : {};
    return {
      ...(canManage ? { requirementsLocked: await this.roundRequirementsLocked(sql, row) } : {}),
      approvalStatus: row.approvalStatus,
      approvalReason: row.approvalReason,
      reviewedAt: row.reviewedAt ? iso(row.reviewedAt) : null,
      eventStatus: row.eventStatus,
      publicId: row.publicId,
      financialModel: creditModel?.financial_model ?? 'legacy_money',
      participationRound: creditModel?.participation_round ?? 1,
      requiredParticipationCredits: creditModel?.required_participation_credits ?? null,
      participationLocked: Boolean(creditModel?.participation_locked_at),
      eventPublicId: row.eventPublicId,
      mode: row.mode,
      status: row.status,
      opensAt: iso(row.opensAt),
      closesAt: iso(row.closesAt),
      minimumRegistrationCount: row.minimumRegistrationCount,
      minimumCapacity: row.minimumCapacity,
      requiredFacilities,
      event: {
        publicId: row.eventPublicId,
        slug: row.eventSlug,
        title: row.eventTitle,
        summary: row.eventSummary,
        description: row.eventDescription,
        categorySlug: row.eventCategorySlug,
        scope: row.scope,
        startsAt: iso(row.eventStartsAt),
        endsAt: iso(row.eventEndsAt),
        expectedDurationMinutes,
        province: { name: row.provinceName, slug: row.provinceSlug },
        district:
          row.districtName && row.districtSlug
            ? { name: row.districtName, slug: row.districtSlug }
            : null,
        registeredParticipantCount,
        capacityRequirement: row.minimumCapacity,
        requiredFacilities,
      },
      createdByUserId: row.createdByUserId,
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    };
  }

  private toOffer(row: OfferRow) {
    return {
      publicId: row.publicId,
      eventPublicId: row.eventPublicId,
      businessProfilePublicId: row.businessProfilePublicId,
      hostingRoundPublicId: row.hostingRoundPublicId,
      participantBenefit: row.participantBenefit,
      reservedCapacity: row.reservedCapacity,
      availableFacilities: this.normalizeFacilitySnapshot(row.availableFacilities),
      venueIdentity: {
        businessProfilePublicId: row.businessProfilePublicId,
        businessPublicId: row.businessPublicId,
        displayName: row.businessDisplayName,
        venueName: row.businessDisplayName,
        addressText: row.businessAddressText,
        mapsUrl: null,
        provinceName: row.businessProvinceName,
        districtName: row.businessDistrictName,
      },
      message: row.message,
      relevantOfferTerms: isRecord(row.relevantOfferTerms) ? row.relevantOfferTerms : {},
      status: row.status,
      submittedAt: iso(row.submittedAt),
      updatedAt: iso(row.updatedAt),
    };
  }

  private toBid(row: OfferRow) {
    if (row.financialBidAmountKurus !== null && BigInt(row.financialBidAmountKurus) <= 0n) {
      this.fail('EVENT_HOSTING_SEALED_BID_AMOUNT_REQUIRED', 'Sealed hosting bid amount is invalid');
    }
    const terms = isRecord(row.relevantOfferTerms) ? row.relevantOfferTerms : {};
    const facilityCommitments = Array.isArray(terms.facilityCommitments)
      ? terms.facilityCommitments.filter(
          (value): value is string => typeof value === 'string' && value.trim().length > 0,
        )
      : [];
    const normalizedFacilities = this.normalizeFacilitySnapshot(row.availableFacilities);
    const safeCommitments =
      facilityCommitments.length > 0
        ? facilityCommitments
        : Object.entries(normalizedFacilities)
            .filter(([, value]) => value === true)
            .map(([key]) => `Legacy facility snapshot: ${key}`);
    return {
      publicId: row.publicId,
      eventPublicId: row.eventPublicId,
      businessProfilePublicId: row.businessProfilePublicId,
      hostingRoundPublicId: row.hostingRoundPublicId,
      hostingFeeOfferKurus:
        row.financialBidAmountKurus === null ? null : String(row.financialBidAmountKurus),
      participantBenefit:
        row.participantBenefit?.trim() || 'Not recorded (legacy bid; selection is disabled)',
      committedCapacity: row.reservedCapacity,
      facilityCommitments:
        safeCommitments.length > 0
          ? safeCommitments
          : ['Legacy facility commitments were not recorded; selection is disabled'],
      availableFacilities: normalizedFacilities,
      venueIdentity: {
        businessProfilePublicId: row.businessProfilePublicId,
        businessPublicId: row.businessPublicId,
        displayName: row.businessDisplayName,
        venueName: row.businessDisplayName,
        addressText: row.businessAddressText,
        mapsUrl: null,
        provinceName: row.businessProvinceName,
        districtName: row.businessDistrictName,
      },
      message: row.message,
      status: row.status,
      submittedAt: iso(row.submittedAt),
      updatedAt: iso(row.updatedAt),
    };
  }

  private normalizeFacilitySnapshot(value: unknown) {
    const source = isRecord(value) ? value : {};
    const legacySlugs = new Set(
      Array.isArray(value)
        ? value.flatMap((item) => {
            if (!isRecord(item)) return [];
            return [item.slug, item.nameKey].filter(
              (entry): entry is string => typeof entry === 'string',
            );
          })
        : [],
    );
    const legacyHas = (...needles: string[]) =>
      [...legacySlugs].some((slug) => needles.some((needle) => slug.includes(needle)));
    return {
      hasInternet: source.hasInternet === true || legacyHas('wifi', 'internet'),
      serviceType:
        source.serviceType === 'SELF_SERVICE' || source.serviceType === 'WAITER_SERVICE'
          ? source.serviceType
          : null,
      smokingAllowed: source.smokingAllowed === true || legacyHas('smoking'),
      hasKidsArea: source.hasKidsArea === true || legacyHas('kids', 'child'),
      hasAlcoholService: source.hasAlcoholService === true || legacyHas('alcohol'),
      hasAirConditioning:
        source.hasAirConditioning === true || legacyHas('air_condition', 'climate'),
      hasMusic: source.hasMusic === true || legacyHas('music'),
    };
  }

  private toAssignment(row: AssignmentRow) {
    return {
      publicId: row.publicId,
      eventPublicId: row.eventPublicId,
      businessProfilePublicId: row.businessProfilePublicId,
      hostingRoundPublicId: row.hostingRoundPublicId,
      sourceOfferPublicId: row.sourceOfferPublicId,
      status: row.status,
      financialBidAmountKurus:
        row.financialBidAmountKurus === null ? null : String(row.financialBidAmountKurus),
      participantBenefit: row.participantBenefit,
      reservedCapacity: row.reservedCapacity,
      requiredFacilities: isRecord(row.requiredFacilities) ? row.requiredFacilities : {},
      officialVenue: isRecord(row.officialVenue) ? row.officialVenue : {},
      relevantOfferTerms: isRecord(row.relevantOfferTerms) ? row.relevantOfferTerms : {},
      paymentState: row.paymentState,
      assignedAt: iso(row.assignedAt),
      assignedByUserId: row.assignedByUserId,
      cancellationReason: row.cancellationReason,
      cancelledAt: row.cancelledAt ? iso(row.cancelledAt) : null,
      cancelledByUserId: row.cancelledByUserId,
      auditMetadata: isRecord(row.auditMetadata) ? row.auditMetadata : {},
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    };
  }

  private fail(code: string, message: string, status = HttpStatus.BAD_REQUEST): never {
    throw new HttpException({ code, message }, status);
  }
}

function iso(value: Date | string): string {
  return new Date(value).toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
