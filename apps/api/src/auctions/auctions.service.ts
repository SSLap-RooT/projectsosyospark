import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  auctionRequiredFacilitiesSchema,
  type AdminAuction,
  type AdminAuctionQuery,
  type AdminAuctionBid,
  type AuctionBidRequest,
  type AuctionCodeHolderBenefit,
  type AuctionEligibility,
  type AuctionEligibilityCheck,
  type AuctionRequiredFacilities,
  type BusinessAuction,
  type CreateAuctionRequest,
  type DisqualifyAuctionBidRequest,
  type MyAuctionBid,
  type SelectAuctionWinnerRequest,
  type UpdateAuctionRequest,
} from '@sosyospark/contracts/auctions';
import type { DatabaseClient } from '@sosyospark/database';
import { EventHostingService } from '../event-hosting/event-hosting.service.js';
import { hostingSubmissionProblem } from '../event-hosting/event-hosting.policy.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { FinancialLedgerService } from '../finance/finance.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface AuctionRow {
  approvalStatus: AdminAuction['approvalStatus'];
  approvalReason: string | null;
  reviewedAt: Date | string | null;
  financialModel: 'legacy_money' | 'participation_credits';
  requiredParticipationCredits: number | null;
  participationLocked: boolean;
  requirementsLocked: boolean;
  id: string;
  publicId: string;
  eventPublicId: string;
  eventSlug: string;
  eventTitle: string;
  eventStatus: AdminAuction['eventStatus'];
  status: AdminAuction['status'];
  provinceId: string;
  districtId: string | null;
  scope: AdminAuction['scope'];
  minimumCapacity: number;
  opensAt: Date | string;
  closesAt: Date | string;
  paymentWindowHours: number;
  organizationDescription: string | null;
  requiredFacilities: unknown;
  eventStartsAt: Date | string;
  eventEndsAt: Date | string;
  venueName: string | null;
  addressText: string | null;
  eventCapacity: number;
  eventAttendanceMode: BusinessAuction['organization']['eventAttendanceMode'];
  eventCategorySlug: string;
  eventCategoryNameKey: string;
  provinceName: string;
  districtName: string | null;
  selectedBidPublicId: string | null;
  winnerSelectedAt: Date | string | null;
  paymentDueAt: Date | string | null;
  awardedAt: Date | string | null;
  cancelledAt: Date | string | null;
  cancellationReason: string | null;
  createdByUserId: string;
  createdAt: Date | string;
  paymentObligationPublicId: string | null;
  amountDueKurus: string | number | null;
  obligationDueAt: Date | string | null;
  obligationStatus: AdminAuction['paymentObligation'] extends infer T
    ? T extends { status: infer S }
      ? S
      : never
    : never;
  confirmedAt: Date | string | null;
  defaultedAt: Date | string | null;
  winnerOrganizationName: string | null;
}

interface ProfileRow {
  id: string;
  publicId: string;
  displayName: string;
  organizationStatus: string;
  profileStatus: string;
  organizationType: string;
  role: string | null;
  provinceId: string;
  districtId: string;
  maxCapacity: number | null;
  hasInternet: boolean;
  serviceType: 'SELF_SERVICE' | 'WAITER_SERVICE' | null;
  smokingAllowed: boolean;
  hasKidsArea: boolean;
  hasAlcoholService: boolean;
  hasAirConditioning: boolean;
  hasMusic: boolean;
  activePenalty: boolean;
}

interface BidRow {
  id: string;
  publicId: string;
  auctionId: string;
  organizationProfileId: string;
  organizationProfilePublicId: string | null;
  organizationDisplayName: string | null;
  amountKurus: string | number | null;
  status: AdminAuctionBid['status'];
  revisionNumber: number;
  capacitySnapshot: number;
  amenitySnapshotJson: unknown;
  submittedAt: Date | string;
  updatedAt: Date | string;
  withdrawnAt: Date | string | null;
  disqualificationReason: string | null;
}

@Injectable()
export class AuctionsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
    @Inject(EventHostingService) private readonly eventHosting: EventHostingService,
  ) {}

  async create(scope: ViewerScope, input: CreateAuctionRequest): Promise<AdminAuction> {
    this.assertSuperAdmin(scope);
    const row = await this.database.sql.begin(async (sql) => {
      const event = (
        await sql<
          { id: string; public_id: string; province_id: string; district_id: string | null }[]
        >`
          select id, public_id, province_id, district_id
          from events
          where public_id = ${input.eventPublicId}
          limit 1
          for update
        `
      )[0];
      if (!event) throwError('EVENT_NOT_FOUND', 'Event not found', HttpStatus.NOT_FOUND);
      await sql`
        update events
        set hosting_mode = 'sealed_hosting_bid', updated_at = now()
        where id = ${event.id}
          and hosting_mode <> 'sealed_hosting_bid'
      `;
      const districtId = input.scope === 'district' ? event.district_id : null;
      if (input.scope === 'district' && !districtId) {
        this.fail('AUCTION_DISTRICT_REQUIRED', 'District scoped event is required');
      }
      const auction = (
        await sql<{ public_id: string }[]>`
          insert into event_auctions (
            event_id, province_id, district_id, scope, minimum_capacity, opens_at, closes_at,
            payment_window_hours, organization_description, required_facilities, created_by_user_id, required_participation_credits
          )
          values (
            ${event.id}, ${event.province_id}, ${districtId}, ${input.scope}, ${input.minimumCapacity},
            ${input.opensAt}, ${input.closesAt}, ${input.paymentWindowHours},
            ${input.organizationDescription ?? null},
            ${JSON.stringify(input.requiredFacilities ?? {})}::jsonb,
            ${scope.userId}, ${input.requiredParticipationCredits}
          )
          returning public_id
        `
      )[0];
      if (!auction) throwError('AUCTION_CREATE_FAILED', 'Auction could not be created');
      const created = (
        await sql<{ id: string }[]>`
          select id from event_auctions where public_id = ${auction.public_id} limit 1
        `
      )[0];
      if (!created) throwError('AUCTION_CREATE_FAILED', 'Auction could not be created');
      await replaceAmenities(sql, created.id, input.requiredAmenitySlugs);
      await replaceCodeHolderBenefits(sql, created.id, input.codeHolderBenefits);
      await sql`
        insert into auction_status_history (auction_id, from_status, to_status, actor_user_id)
        select id, null, 'draft', ${scope.userId} from event_auctions where public_id = ${auction.public_id}
      `;
      return auction.public_id;
    });
    return this.getAdmin(scope, row);
  }

  async update(
    scope: ViewerScope,
    publicId: string,
    input: UpdateAuctionRequest,
  ): Promise<AdminAuction> {
    this.assertSuperAdmin(scope);
    await this.database.sql.begin(async (sql) => {
      const auction = await this.requireAuctionForUpdate(sql, publicId);
      const creditsOnly = Object.entries(input).every(
        ([key, value]) => value === undefined || key === 'requiredParticipationCredits',
      );
      const closedCorrection =
        ['closed', 'payment_defaulted'].includes(auction.status) &&
        ['changes_requested', 'rejected'].includes(auction.approvalStatus);
      if (auction.status !== 'draft' && !closedCorrection && !creditsOnly)
        this.fail(
          'AUCTION_NOT_EDITABLE',
          'Taslak veya yönetimin düzeltme istediği kapalı ihaleler düzenlenebilir.',
        );
      if (creditsOnly && !['draft', 'open', 'closed'].includes(auction.status))
        this.fail('AUCTION_NOT_EDITABLE', 'Bu aşamada Katılım Hakkı değiştirilemez.');
      if (auction.requirementsLocked) {
        const amenitiesChanged =
          input.requiredAmenitySlugs !== undefined &&
          !isDeepStrictEqual(
            [...new Set(input.requiredAmenitySlugs)].sort(),
            (await this.requiredAmenities(auction.id, sql)).map((item) => item.slug).sort(),
          );
        const benefitsChanged =
          input.codeHolderBenefits !== undefined &&
          !isDeepStrictEqual(
            input.codeHolderBenefits,
            await this.codeHolderBenefits(auction.id, sql),
          );
        if (
          (input.scope !== undefined && input.scope !== auction.scope) ||
          (input.minimumCapacity !== undefined &&
            input.minimumCapacity !== auction.minimumCapacity) ||
          (input.requiredFacilities !== undefined &&
            !isDeepStrictEqual(
              input.requiredFacilities,
              parseRequiredFacilities(auction.requiredFacilities),
            )) ||
          (input.paymentWindowHours !== undefined &&
            input.paymentWindowHours !== auction.paymentWindowHours) ||
          amenitiesChanged ||
          benefitsChanged
        )
          this.fail(
            'EVENT_HOSTING_ROUND_MATERIAL_CHANGE_REQUIRES_CANCEL_REOPEN',
            'İhale daha önce açıldığı için kapsam, kapasite, gerekli imkânlar, katılımcı avantajları ve ödeme süresi değiştirilemez. Bu koşulları değiştirmek için mevcut ihaleyi iptal edip yeni bir ihale oluşturun.',
          );
      }
      if (
        closedCorrection &&
        ((input.opensAt !== undefined &&
          new Date(input.opensAt).getTime() !== new Date(auction.opensAt).getTime()) ||
          (input.closesAt !== undefined &&
            new Date(input.closesAt).getTime() !== new Date(auction.closesAt).getTime()))
      )
        this.fail(
          'EVENT_HOSTING_CLOSED_WINDOW_LOCKED',
          'Kapalı ihalenin teklif tarihleri düzeltme sırasında değiştirilemez. Yeniden onay, teklif alımını açmaz.',
        );
      if (
        new Date(input.closesAt ?? auction.closesAt) <= new Date(input.opensAt ?? auction.opensAt)
      )
        this.fail(
          'AUCTION_CLOSES_BEFORE_OPEN',
          'İhale teklif bitişi başlangıcından sonra olmalıdır.',
        );
      if (
        input.requiredParticipationCredits !== undefined &&
        input.requiredParticipationCredits !== auction.requiredParticipationCredits &&
        auction.participationLocked
      )
        this.fail(
          'AUCTION_REQUIRED_CREDITS_LOCKED',
          'İlk işletme katıldıktan sonra Katılım Hakkı değiştirilemez.',
          HttpStatus.CONFLICT,
        );
      if (input.scope === 'district' && !auction.districtId)
        this.fail(
          'AUCTION_DISTRICT_REQUIRED',
          'İlçe kapsamı için etkinliğin ilçesi belirlenmiş olmalıdır.',
        );
      await sql`
        update event_auctions
        set scope = coalesce(${input.scope ?? null}, scope),
            district_id = case
              when ${input.scope ?? null} = 'province' then null
              else district_id
            end,
            minimum_capacity = coalesce(${input.minimumCapacity ?? null}, minimum_capacity),
            required_participation_credits = coalesce(${input.requiredParticipationCredits ?? null}, required_participation_credits),
            opens_at = coalesce(${input.opensAt ?? null}::timestamptz, opens_at),
            closes_at = coalesce(${input.closesAt ?? null}::timestamptz, closes_at),
            payment_window_hours = coalesce(${input.paymentWindowHours ?? null}, payment_window_hours),
            organization_description = coalesce(${input.organizationDescription ?? null}, organization_description),
            required_facilities = coalesce(${input.requiredFacilities ? JSON.stringify(input.requiredFacilities) : null}::jsonb, required_facilities),
            approval_status = case when not ${creditsOnly} and approval_status = 'approved' then 'pending_approval' else approval_status end,
            approval_reason = case when not ${creditsOnly} and approval_status = 'approved' then null else approval_reason end,
            reviewed_at = case when not ${creditsOnly} and approval_status = 'approved' then null else reviewed_at end,
            reviewed_by_user_id = case when not ${creditsOnly} and approval_status = 'approved' then null else reviewed_by_user_id end,
            updated_at = now()
        where public_id = ${publicId}
      `;
      if (input.requiredAmenitySlugs && !auction.requirementsLocked) {
        await replaceAmenities(sql, auction.id, input.requiredAmenitySlugs);
      }
      if (input.codeHolderBenefits && !auction.requirementsLocked) {
        await replaceCodeHolderBenefits(sql, auction.id, input.codeHolderBenefits);
      }
    });
    return this.getAdmin(scope, publicId);
  }

  async hasBusinessAuctionAccess(userId: string): Promise<boolean> {
    const rows = await this.database.sql<{ ok: boolean }[]>`
      select exists (
        select 1
        from organization_memberships om
        join organizations o on o.id = om.organization_id
        where om.user_id = ${userId}
          and om.status = 'active'
          and om.role in ('owner', 'admin')
          and o.type = 'business'
          and o.status = 'active'
      ) as ok
    `;
    return Boolean(rows[0]?.ok);
  }

  private async assertBusinessAuctionAccess(userId: string): Promise<void> {
    if (!(await this.hasBusinessAuctionAccess(userId))) {
      this.fail(
        'AUCTION_FORBIDDEN',
        'Auction access is limited to business owners and admins',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async listBusiness(
    scope: ViewerScope,
    input: { openOnly?: string | undefined; limit: number; cursor?: string | undefined },
  ) {
    await this.assertBusinessAuctionAccess(scope.userId);
    const open = this.database
      .sql`ea.mode='sealed_hosting_bid' and ea.status='open' and ea.approval_status='approved' and e.status='published' and ea.opens_at<=now() and ea.closes_at>now() and ea.province_id=${scope.provinceId} and (ea.scope='province' or ea.district_id=${scope.districtId})`;
    const [summary] = await this.database.sql<
      { total: number }[]
    >`select count(*)::int as total from event_auctions ea join events e on e.id=ea.event_id where ${open}`;
    const rows = await this.database.sql<AuctionRow[]>`
      ${this.auctionSelect()}
      where (${input.openOnly === '1'}=false or (${open})) and ea.mode = 'sealed_hosting_bid'
        and (
          (ea.status in ('open','closed','winner_selected','payment_pending','awarded','payment_defaulted')
            and ea.approval_status = 'approved' and e.status = 'published')
          or exists (
            select 1 from auction_bids own_bid
            join organization_profiles own_profile on own_profile.id = own_bid.organization_profile_id
            join organization_memberships own_membership on own_membership.organization_id = own_profile.organization_id
              and (own_membership.profile_id is null or own_membership.profile_id = own_profile.id)
            where own_bid.auction_id = ea.id and own_membership.user_id = ${scope.userId}
              and own_membership.status = 'active' and own_membership.role in ('owner','admin')
          )
        )
        and ea.province_id = ${scope.provinceId}
        and (ea.scope = 'province' or ea.district_id = ${scope.districtId})
        and (${input.cursor ?? null}::uuid is null or (ea.created_at,ea.public_id)<(select created_at,public_id from event_auctions where public_id=${input.cursor ?? null}::uuid))
      order by ea.created_at desc, ea.public_id desc
      limit ${input.limit}
    `;
    return {
      openCount: summary?.total ?? 0,
      auctions: await Promise.all(rows.map((row) => this.toBusinessAuction(row, scope))),
      nextCursor: next(rows, input.limit),
    };
  }

  async listAdmin(scope: ViewerScope, input: AdminAuctionQuery) {
    this.assertSuperAdmin(scope);
    const search = input.search ? `%${input.search.replace(/[\\%_]/g, '\\$&')}%` : null;
    const location = input.location ? `%${input.location.replace(/[\\%_]/g, '\\$&')}%` : null;
    const rows = await this.database.sql<AuctionRow[]>`
      ${this.auctionSelect()}
      where ea.mode = 'sealed_hosting_bid'
        and (${input.cursor ?? null}::uuid is null or (ea.created_at, ea.public_id) < (select c.created_at, c.public_id from event_auctions c where c.public_id = ${input.cursor ?? null}::uuid))
        and (${input.status ?? null}::text is null or ea.status::text = ${input.status ?? null})
        and (${search}::text is null or e.title ilike ${search})
        and (${location}::text is null or p.name ilike ${location} or d.name ilike ${location})
        and (${input.scope ?? null}::text is null or ea.scope::text = ${input.scope ?? null})
        and (${input.financialModel ?? null}::text is null or ea.financial_model::text = ${input.financialModel ?? null})
        and (${input.startsFrom ?? null}::timestamptz is null or e.starts_at >= ${input.startsFrom ?? null}::timestamptz)
        and (${input.startsTo ?? null}::timestamptz is null or e.starts_at <= ${input.startsTo ?? null}::timestamptz)
        and (${input.minCapacity ?? null}::integer is null or ea.minimum_capacity >= ${input.minCapacity ?? null})
        and (${input.maxCapacity ?? null}::integer is null or ea.minimum_capacity <= ${input.maxCapacity ?? null})
      order by ea.created_at desc, ea.public_id desc
      limit ${input.limit + 1}
    `;
    return {
      auctions: await Promise.all(
        rows.slice(0, input.limit).map((row) => this.toAdminAuction(row)),
      ),
      nextCursor: rows.length > input.limit ? rows[input.limit - 1]!.publicId : null,
    };
  }

  async getBusiness(scope: ViewerScope, publicId: string): Promise<BusinessAuction> {
    await this.assertBusinessAuctionAccess(scope.userId);
    const row = await this.requireAuction(publicId);
    await this.assertBusinessReadable(scope, row);
    return this.toBusinessAuction(row, scope);
  }

  private async assertBusinessReadable(scope: ViewerScope, row: AuctionRow): Promise<void> {
    if (
      row.provinceId !== scope.provinceId ||
      (row.scope === 'district' && row.districtId !== scope.districtId)
    ) {
      this.fail('AUCTION_NOT_FOUND', 'Auction not found', HttpStatus.NOT_FOUND);
    }
    if (
      row.eventStatus === 'published' &&
      row.approvalStatus === 'approved' &&
      row.status !== 'draft'
    )
      return;
    const [ownBid] = await this.database.sql`
      select b.id from auction_bids b
      join organization_profiles op on op.id = b.organization_profile_id
      join organization_memberships om on om.organization_id = op.organization_id
        and (om.profile_id is null or om.profile_id = op.id)
      where b.auction_id = ${row.id} and om.user_id = ${scope.userId}
        and om.status = 'active' and om.role in ('owner','admin')
      limit 1
    `;
    if (!ownBid) this.fail('AUCTION_NOT_FOUND', 'Auction not found', HttpStatus.NOT_FOUND);
  }

  async getAdmin(scope: ViewerScope, publicId: string): Promise<AdminAuction> {
    this.assertSuperAdmin(scope);
    return this.toAdminAuction(await this.requireAuction(publicId));
  }

  async transition(scope: ViewerScope, publicId: string, action: 'open' | 'close') {
    this.assertSuperAdmin(scope);
    await this.requireAuction(publicId);
    if (action === 'open') await this.eventHosting.openRound(scope, publicId, {});
    else await this.eventHosting.closeRound(scope, publicId);
    return this.getAdmin(scope, publicId);
  }

  async cancel(scope: ViewerScope, publicId: string, reason: string) {
    this.assertSuperAdmin(scope);
    const auction = await this.requireAuction(publicId);
    if (auction.financialModel === 'participation_credits') {
      await this.eventHosting.cancelRound(scope, publicId, reason);
      return this.getAdmin(scope, publicId);
    }
    if (!['open', 'closed'].includes(auction.status))
      this.fail('AUCTION_INVALID_TRANSITION', 'Cannot cancel auction');
    await this.database.sql.begin(async (sql) => {
      await sql`
        update event_auctions
        set status = 'cancelled', cancelled_at = now(), cancellation_reason = ${reason}, updated_at = now()
        where id = ${auction.id} and status = ${auction.status}
      `;
      await sql`
        insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
        values (${auction.id}, ${auction.status}, 'cancelled', ${scope.userId}, ${reason})
      `;
    });
    return this.getAdmin(scope, publicId);
  }

  async eligibility(scope: ViewerScope, publicId: string): Promise<AuctionEligibility> {
    await this.assertBusinessAuctionAccess(scope.userId);
    const auction = await this.requireAuction(publicId);
    await this.assertBusinessReadable(scope, auction);
    const profile = await this.bestProfileForUser(scope.userId, auction);
    return this.evaluateEligibility(auction, profile, new Date());
  }

  async upsertBid(
    scope: ViewerScope,
    publicId: string,
    input: AuctionBidRequest,
    updateOnly: boolean,
  ): Promise<MyAuctionBid> {
    await this.assertBusinessAuctionAccess(scope.userId);
    const creditAuction = await this.requireAuction(publicId);
    if (
      creditAuction.requiredParticipationCredits !== null &&
      creditAuction.requiredParticipationCredits !== undefined
    ) {
      if (input.amountKurus !== undefined)
        this.fail('PARTICIPATION_MONEY_BID_FORBIDDEN', 'Money bids are not accepted');
      const profile = await this.profileForPublicId(
        this.database.sql,
        scope.userId,
        input.organizationProfilePublicId,
      );
      const eligibility = await this.evaluateEligibility(
        creditAuction,
        profile,
        new Date(),
        this.database.sql,
      );
      if (!eligibility.eligible || !profile)
        this.fail('AUCTION_NOT_ELIGIBLE', eligibility.reasons.join(', '));
      const creditInput = {
        businessProfilePublicId: input.organizationProfilePublicId,
        committedCapacity: Math.max(creditAuction.minimumCapacity, creditAuction.eventCapacity),
        participantBenefit: input.participantBenefit,
        facilityCommitments: input.facilityCommitments,
        ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      };
      if (updateOnly) {
        const [existing] = await this.database.sql<
          { public_id: string }[]
        >`select public_id from auction_bids where auction_id = ${creditAuction.id} and organization_profile_id = ${profile.id} and status = 'submitted'`;
        if (!existing) this.fail('AUCTION_BID_NOT_FOUND', 'Bid not found', 404);
        await this.eventHosting.updateBid(scope, publicId, existing.public_id, creditInput);
      } else {
        await this.eventHosting.submitBid(scope, publicId, creditInput);
      }
      return (await this.myBid(scope, publicId))!;
    }
    const amount = normalizeAmount(input.amountKurus ?? '');
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          amountKurus: amount,
          organizationProfilePublicId: input.organizationProfilePublicId,
          participantBenefit: input.participantBenefit,
          facilityCommitments: input.facilityCommitments,
        }),
      )
      .digest('hex');
    const bidPublicId = await this.database.sql.begin(async (sql) => {
      const auction = await this.requireAuctionForUpdate(sql, publicId);
      const profile = await this.profileForPublicId(
        sql,
        scope.userId,
        input.organizationProfilePublicId,
      );
      const eligibility = await this.evaluateEligibility(auction, profile, new Date(), sql);
      if (!eligibility.eligible || !profile)
        this.fail('AUCTION_NOT_ELIGIBLE', eligibility.reasons.join(', '));
      const snapshots = {
        ...(await this.snapshot(sql, profile.id)),
        participantBenefit: input.participantBenefit,
        offerTerms: { facilityCommitments: input.facilityCommitments },
      };
      const existing = (
        await sql<{ id: string; public_id: string; revision_number: number; status: string }[]>`
          select id, public_id, revision_number, status
          from auction_bids
          where auction_id = ${auction.id}
            and organization_profile_id = ${profile.id}
            and status in ('submitted','selected')
          for update
          limit 1
        `
      )[0];
      if (updateOnly && !existing)
        this.fail('AUCTION_BID_NOT_FOUND', 'Bid not found', HttpStatus.NOT_FOUND);
      if (!updateOnly && existing)
        this.fail('AUCTION_BID_EXISTS', 'Active bid already exists', HttpStatus.CONFLICT);
      if (!existing) {
        const inserted = (
          await sql<{ id: string; public_id: string }[]>`
            insert into auction_bids (
              auction_id, organization_profile_id, submitted_by_user_id, amount_kurus,
              capacity_snapshot, amenity_snapshot_json, participant_benefit, offer_terms_json
            )
            values (${auction.id}, ${profile.id}, ${scope.userId}, ${amount}, ${snapshots.capacity}, ${JSON.stringify(snapshots.amenities)}::jsonb,
              ${snapshots.participantBenefit}, ${JSON.stringify(snapshots.offerTerms)}::jsonb)
            returning id, public_id
          `
        )[0];
        if (!inserted) throwError('AUCTION_BID_CREATE_FAILED', 'Bid could not be created');
        await this.insertRevision(
          sql,
          inserted.id,
          1,
          amount,
          snapshots,
          scope.userId,
          input.idempotencyKey,
          payloadHash,
        );
        return inserted.public_id;
      }
      const idem = input.idempotencyKey
        ? (
            await sql<{ request_hash: string }[]>`
              select request_hash from auction_bid_revisions
              where bid_id = ${existing.id} and idempotency_key = ${input.idempotencyKey}
            `
          )[0]
        : null;
      if (idem) {
        if (idem.request_hash !== payloadHash)
          this.fail(
            'AUCTION_IDEMPOTENCY_CONFLICT',
            'Idempotency key payload mismatch',
            HttpStatus.CONFLICT,
          );
        return existing.public_id;
      }
      const revision = existing.revision_number + 1;
      await sql`
        update auction_bids
        set amount_kurus = ${amount}, revision_number = ${revision},
            capacity_snapshot = ${snapshots.capacity}, amenity_snapshot_json = ${JSON.stringify(snapshots.amenities)}::jsonb,
            participant_benefit = ${snapshots.participantBenefit}, offer_terms_json = ${JSON.stringify(snapshots.offerTerms)}::jsonb,
            updated_at = now()
        where id = ${existing.id}
      `;
      await this.insertRevision(
        sql,
        existing.id,
        revision,
        amount,
        snapshots,
        scope.userId,
        input.idempotencyKey,
        payloadHash,
      );
      return existing.public_id;
    });
    const bid = await this.myBid(scope, publicId);
    if (!bid || bid.publicId !== bidPublicId)
      this.fail('AUCTION_BID_NOT_FOUND', 'Bid not found', HttpStatus.NOT_FOUND);
    return bid;
  }

  async withdrawBid(scope: ViewerScope, publicId: string): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      const auction = await this.requireAuctionForUpdate(sql, publicId);
      this.assertBidWindow(auction, new Date());
      const updated = await sql`
        update auction_bids b
        set status = 'withdrawn', withdrawn_at = now(), updated_at = now()
        from organization_profiles op
        join organization_memberships om on om.organization_id = op.organization_id
        where b.auction_id = ${auction.id}
          and (om.profile_id is null or om.profile_id = op.id)
          and b.organization_profile_id = op.id
          and om.user_id = ${scope.userId}
          and om.status = 'active'
          and om.role in ('owner','admin')
          and b.status = 'submitted'
      `;
      if (updated.count === 0)
        this.fail('AUCTION_BID_NOT_FOUND', 'Bid not found', HttpStatus.NOT_FOUND);
    });
  }

  async myBid(scope: ViewerScope, publicId: string): Promise<MyAuctionBid | null> {
    await this.assertBusinessAuctionAccess(scope.userId);
    const auction = await this.requireAuction(publicId);
    const row = (
      await this.database.sql<BidRow[]>`
        ${this.bidSelect(true)}
        where b.auction_id = ${auction.id}
          and exists (
            select 1 from organization_memberships om
            join organization_profiles op on op.organization_id = om.organization_id
            where op.id = b.organization_profile_id and om.user_id = ${scope.userId}
              and (om.profile_id is null or om.profile_id = op.id)
              and om.status = 'active' and om.role in ('owner','admin')
          )
        order by b.submitted_at desc
        limit 1
      `
    )[0];
    return row ? this.toMyBid(row, true) : null;
  }

  async myBids(userId: string, input: { limit: number; cursor?: string | undefined }) {
    await this.assertBusinessAuctionAccess(userId);
    const rows = await this.database.sql<
      (BidRow & {
        auctionPublicId: string;
        eventTitle: string;
        auctionStatus: AdminAuction['status'];
        auctionClosesAt: Date | string;
      })[]
    >`
      select b.id, b.public_id as "publicId", b.auction_id as "auctionId",
        b.organization_profile_id as "organizationProfileId", op.public_id as "organizationProfilePublicId",
        op.display_name as "organizationDisplayName", b.amount_kurus as "amountKurus",
        b.status, b.revision_number as "revisionNumber", b.capacity_snapshot as "capacitySnapshot",
        b.amenity_snapshot_json as "amenitySnapshotJson", b.submitted_at as "submittedAt",
        b.updated_at as "updatedAt", b.withdrawn_at as "withdrawnAt",
        b.disqualification_reason as "disqualificationReason",
        ea.public_id as "auctionPublicId", e.title as "eventTitle",
        ea.status as "auctionStatus", ea.closes_at as "auctionClosesAt"
      from auction_bids b
      join event_auctions ea on ea.id = b.auction_id
      join events e on e.id = ea.event_id
      left join organization_profiles op on op.id = b.organization_profile_id
      where exists (
        select 1 from organization_memberships om
        join organization_profiles op on op.organization_id = om.organization_id
        where op.id = b.organization_profile_id and om.user_id = ${userId}
          and (om.profile_id is null or om.profile_id = op.id)
          and om.status = 'active' and om.role in ('owner','admin')
      )
      and (${input.cursor ?? null}::uuid is null or b.public_id < ${input.cursor ?? null}::uuid)
      order by b.submitted_at desc, b.public_id desc
      limit ${input.limit}
    `;
    return {
      bids: await Promise.all(
        rows.map(async (row) => ({
          ...(await this.toMyBid(row, false)),
          auctionPublicId: row.auctionPublicId,
          eventTitle: row.eventTitle,
          auctionStatus: row.auctionStatus,
          auctionClosesAt: iso(row.auctionClosesAt),
        })),
      ),
      nextCursor: next(rows, input.limit),
    };
  }

  async adminBids(
    scope: ViewerScope,
    publicId: string,
    input: { limit: number; cursor?: string | undefined },
  ) {
    this.assertSuperAdmin(scope);
    const auction = await this.requireAuction(publicId);
    const reveal = canRevealBids(auction.status);
    const rows = await this.database.sql<BidRow[]>`
      ${this.bidSelect(reveal)}
      where b.auction_id = ${auction.id}
        and (${input.cursor ?? null}::uuid is null or exists (
          select 1 from auction_bids c where c.public_id = ${input.cursor ?? null}::uuid and c.auction_id = b.auction_id
            and (b.submitted_at > c.submitted_at or (b.submitted_at = c.submitted_at and b.public_id < c.public_id))
        ))
      order by b.submitted_at asc, b.public_id desc
      limit ${input.limit + 1}
    `;
    return {
      bids: rows.slice(0, input.limit).map((row) => this.toAdminBid(row, reveal)),
      nextCursor: rows.length > input.limit ? rows[input.limit - 1]!.publicId : null,
    };
  }

  async disqualify(
    scope: ViewerScope,
    publicId: string,
    bidPublicId: string,
    input: DisqualifyAuctionBidRequest,
  ): Promise<void> {
    this.assertSuperAdmin(scope);
    await this.database.sql.begin(async (sql) => {
      const auction = await this.requireAuctionForUpdate(sql, publicId);
      const bid = await this.requireBid(sql, auction.id, bidPublicId);
      if (auction.financialModel === 'participation_credits' && bid.status !== 'submitted') return;
      await sql`
        update auction_bids
        set status = 'disqualified', disqualified_at = now(), disqualification_reason = ${input.reason}, updated_at = now()
        where id = ${bid.id} and status = 'submitted'
      `;
      if (input.penalty) {
        await sql`
          insert into auction_penalties (organization_profile_id, auction_id, bid_id, type, reason, created_by_user_id)
          values (${bid.organizationProfileId}, ${auction.id}, ${bid.id}, 'false_declaration', ${input.reason}, ${scope.userId})
        `;
      }
    });
  }

  async selectWinner(scope: ViewerScope, publicId: string, input: SelectAuctionWinnerRequest) {
    this.assertSuperAdmin(scope);
    await this.eventHosting.selectHost(scope, publicId, input.bidPublicId, input.reason);
    return this.getAdmin(scope, publicId);
  }

  async paymentAction(scope: ViewerScope, publicId: string, action: 'confirm' | 'default') {
    this.assertSuperAdmin(scope);
    if (action === 'confirm') await this.confirmManual(publicId, scope.userId);
    else await this.markPaymentDefault(publicId, scope.userId, 'Payment deadline defaulted');
    return this.getAdmin(scope, publicId);
  }

  async resolvePenalty(scope: ViewerScope, publicId: string, reason: string): Promise<void> {
    this.assertSuperAdmin(scope);
    const updated = await this.database.sql`
      update auction_penalties
      set status = 'resolved', resolved_by_user_id = ${scope.userId}, resolved_at = now(),
          ends_at = coalesce(ends_at, now())
      where public_id = ${publicId} and status = 'active'
    `;
    if (updated.count === 0) {
      this.fail(
        'AUCTION_PENALTY_NOT_FOUND',
        `Penalty not found or already resolved: ${reason}`,
        HttpStatus.NOT_FOUND,
      );
    }
  }

  async closeDueAuctions(): Promise<number> {
    const rows = await this.database.sql<{ public_id: string }[]>`
      select public_id from event_auctions
      where status = 'open' and closes_at <= now()
      limit 100
    `;
    for (const row of rows)
      await this.changeStatusByPublicId(row.public_id, 'open', 'closed', null, 'auto_close_due');
    return rows.length;
  }

  async defaultDuePayments(): Promise<number> {
    const rows = await this.database.sql<{ public_id: string }[]>`
      select ea.public_id
      from event_auctions ea
      join auction_payment_obligations apo on apo.auction_id = ea.id and apo.status = 'pending'
      where ea.status = 'payment_pending' and apo.due_at <= now()
      limit 100
    `;
    for (const row of rows)
      await this.markPaymentDefault(row.public_id, null, 'Payment deadline defaulted');
    return rows.length;
  }

  private async confirmManual(publicId: string, userId: string): Promise<void> {
    await this.ledger.confirmAuctionManualEft(publicId, userId);
  }

  private async markPaymentDefault(
    publicId: string,
    userId: string | null,
    reason: string,
  ): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      const auction = await this.requireAuctionForUpdate(sql, publicId);
      if (auction.status !== 'payment_pending') return;
      const obligation = (
        await sql<{ bid_id: string; organization_profile_id: string }[]>`
          update auction_payment_obligations
          set status = 'defaulted', defaulted_at = now(), updated_at = now()
          where auction_id = ${auction.id} and status = 'pending'
          returning bid_id, organization_profile_id
        `
      )[0];
      if (!obligation) return;
      await sql`update auction_bids set status = 'payment_defaulted', updated_at = now() where id = ${obligation.bid_id}`;
      await sql`
        update auction_bids set status = 'submitted', updated_at = now()
        where auction_id = ${auction.id} and status = 'not_selected'
      `;
      await sql`update event_auctions set status = 'payment_defaulted', updated_at = now() where id = ${auction.id}`;
      await sql`
        update event_host_provisional_winners
        set state = 'cancelled', payment_state = 'failed', cancelled_at = now(), updated_at = now()
        where hosting_round_id = ${auction.id}
          and source_bid_id = ${obligation.bid_id}
          and state = 'payment_pending'
      `;
      await sql`
        insert into auction_penalties (organization_profile_id, auction_id, bid_id, type, reason, created_by_user_id)
        values (${obligation.organization_profile_id}, ${auction.id}, ${obligation.bid_id}, 'payment_default', ${reason}, ${userId})
      `;
      await sql`
        insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
        values (${auction.id}, 'payment_pending', 'payment_defaulted', ${userId}, ${reason})
      `;
    });
  }

  private async requireAuction(publicId: string): Promise<AuctionRow> {
    if (!UUID_RE.test(publicId))
      this.fail('AUCTION_NOT_FOUND', 'Auction not found', HttpStatus.NOT_FOUND);
    const row = (
      await this.database.sql<
        AuctionRow[]
      >`${this.auctionSelect()} where ea.public_id = ${publicId} and ea.mode = 'sealed_hosting_bid' limit 1`
    )[0];
    if (!row) this.fail('AUCTION_NOT_FOUND', 'Auction not found', HttpStatus.NOT_FOUND);
    return row;
  }

  private async requireAuctionForUpdate(sql: Query, publicId: string): Promise<AuctionRow> {
    await sql`select e.id from events e join event_auctions ea on ea.event_id = e.id
      where ea.public_id = ${publicId} and ea.mode = 'sealed_hosting_bid' for update of e`;
    const row = (
      await sql<
        AuctionRow[]
      >`${this.auctionSelect()} where ea.public_id = ${publicId} and ea.mode = 'sealed_hosting_bid' for update of ea limit 1`
    )[0];
    if (!row) this.fail('AUCTION_NOT_FOUND', 'Auction not found', HttpStatus.NOT_FOUND);
    return row;
  }

  private auctionSelect() {
    return this.database.sql`
      select ea.id, ea.public_id as "publicId", e.public_id as "eventPublicId", e.slug as "eventSlug",
        e.title as "eventTitle", e.status as "eventStatus", ea.status, ea.province_id as "provinceId",
        ea.approval_status as "approvalStatus", ea.approval_reason as "approvalReason", ea.reviewed_at as "reviewedAt",
        ea.district_id as "districtId", ea.scope, ea.minimum_capacity as "minimumCapacity",
        ea.financial_model as "financialModel", ea.required_participation_credits as "requiredParticipationCredits",
        (ea.participation_locked_at is not null) as "participationLocked",
        (ea.status <> 'draft' or exists (
          select 1 from auction_status_history h where h.auction_id = ea.id
            and (h.from_status = 'open' or h.to_status = 'open')
        ) or exists (select 1 from auction_bids b where b.auction_id = ea.id)) as "requirementsLocked",
        ea.opens_at as "opensAt", ea.closes_at as "closesAt", ea.payment_window_hours as "paymentWindowHours",
        ea.organization_description as "organizationDescription", ea.required_facilities as "requiredFacilities",
        e.starts_at as "eventStartsAt", e.ends_at as "eventEndsAt", e.venue_name as "venueName",
        e.address_text as "addressText", e.capacity as "eventCapacity",
        e.attendance_mode as "eventAttendanceMode", ec.slug as "eventCategorySlug",
        ec.name_key as "eventCategoryNameKey", p.name as "provinceName", d.name as "districtName",
        sb.public_id as "selectedBidPublicId", ea.winner_selected_at as "winnerSelectedAt",
        ea.payment_due_at as "paymentDueAt", ea.awarded_at as "awardedAt", ea.cancelled_at as "cancelledAt",
        ea.cancellation_reason as "cancellationReason", ea.created_by_user_id as "createdByUserId",
        ea.created_at as "createdAt", apo.public_id as "paymentObligationPublicId",
        apo.amount_due_kurus as "amountDueKurus", apo.due_at as "obligationDueAt",
        apo.status as "obligationStatus", apo.confirmed_at as "confirmedAt", apo.defaulted_at as "defaultedAt",
        wop.display_name as "winnerOrganizationName"
      from event_auctions ea
      join events e on e.id = ea.event_id
      join event_categories ec on ec.id = e.category_id
      join provinces p on p.id = ea.province_id
      left join districts d on d.id = ea.district_id
      left join auction_bids sb on sb.id = ea.selected_bid_id
      left join organization_profiles wop on wop.id = sb.organization_profile_id
      left join auction_payment_obligations apo on apo.auction_id = ea.id and apo.bid_id = ea.selected_bid_id
    `;
  }

  private bidSelect(reveal: boolean) {
    if (reveal) {
      return this.database.sql`
        select b.id, b.public_id as "publicId", b.auction_id as "auctionId",
          b.organization_profile_id as "organizationProfileId", op.public_id as "organizationProfilePublicId",
          op.display_name as "organizationDisplayName", b.amount_kurus as "amountKurus",
          b.status, b.revision_number as "revisionNumber", b.capacity_snapshot as "capacitySnapshot",
          b.amenity_snapshot_json as "amenitySnapshotJson", b.submitted_at as "submittedAt",
          b.updated_at as "updatedAt", b.withdrawn_at as "withdrawnAt",
          b.disqualification_reason as "disqualificationReason"
        from auction_bids b
        left join organization_profiles op on op.id = b.organization_profile_id
      `;
    }
    return this.database.sql`
      select b.id, b.public_id as "publicId", b.auction_id as "auctionId",
        b.organization_profile_id as "organizationProfileId", null::uuid as "organizationProfilePublicId",
        null::text as "organizationDisplayName", null::bigint as "amountKurus",
        b.status, b.revision_number as "revisionNumber", null::integer as "capacitySnapshot",
        null::jsonb as "amenitySnapshotJson", b.submitted_at as "submittedAt",
        b.updated_at as "updatedAt", b.withdrawn_at as "withdrawnAt",
        b.disqualification_reason as "disqualificationReason"
      from auction_bids b
    `;
  }

  private async requiredAmenities(
    auctionId: string,
    sql: Query = this.database.sql,
  ): Promise<{ slug: string; nameKey: string }[]> {
    return sql<{ slug: string; nameKey: string }[]>`
      select oa.slug, oa.name_key as "nameKey"
      from auction_required_amenities ara
      join organization_amenities oa on oa.id = ara.amenity_id
      where ara.auction_id = ${auctionId}
      order by oa.position asc, oa.slug asc
    `;
  }

  private async bestProfileForUser(
    userId: string,
    auction: AuctionRow,
  ): Promise<ProfileRow | null> {
    return (
      (
        await this.database.sql<ProfileRow[]>`
        ${this.profileSelect(userId)}
        where om.user_id = ${userId}
          and op.province_id = ${auction.provinceId}
          and (${auction.scope} = 'province' or op.district_id = ${auction.districtId})
        order by case when om.role in ('owner','admin') then 0 else 1 end, op.created_at asc
        limit 1
      `
      )[0] ?? null
    );
  }

  private async profileForPublicId(
    sql: Query,
    userId: string,
    publicId: string,
  ): Promise<ProfileRow | null> {
    return (
      (
        await sql<ProfileRow[]>`
        ${this.profileSelect(userId)}
        where om.user_id = ${userId} and op.public_id = ${publicId}
        limit 1
      `
      )[0] ?? null
    );
  }

  private profileSelect(userId: string | null = null) {
    return this.database.sql`
      select op.id, op.public_id as "publicId", op.display_name as "displayName",
        o.status as "organizationStatus", op.status as "profileStatus", o.type as "organizationType",
        om.role, op.province_id as "provinceId", op.district_id as "districtId",
        op.max_capacity as "maxCapacity",
        op.has_internet as "hasInternet", op.service_type as "serviceType",
        op.smoking_allowed as "smokingAllowed", op.has_kids_area as "hasKidsArea",
        op.has_alcohol_service as "hasAlcoholService",
        op.has_air_conditioning as "hasAirConditioning", op.has_music as "hasMusic",
        exists (
          select 1 from auction_penalties ap
          where ap.organization_profile_id = op.id and ap.status = 'active'
            and (ap.ends_at is null or ap.ends_at > now())
        ) as "activePenalty"
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      left join organization_memberships om on om.organization_id = o.id
        and (om.profile_id is null or om.profile_id = op.id)
        and (${userId}::uuid is null or om.user_id = ${userId})
        and om.status = 'active'
    `;
  }

  private async evaluateEligibility(
    auction: AuctionRow,
    profile: ProfileRow | null,
    now: Date,
    sql: Query = this.database.sql,
    options: { checkBidWindow?: boolean } = {},
  ): Promise<AuctionEligibility> {
    const checkBidWindow = options.checkBidWindow ?? true;
    const reasons: string[] = [];
    if (!profile) reasons.push('NO_BUSINESS_PROFILE');
    if (profile && profile.organizationType !== 'business')
      reasons.push('ORGANIZATION_NOT_BUSINESS');
    if (profile && (profile.organizationStatus !== 'active' || profile.profileStatus !== 'active'))
      reasons.push('ORGANIZATION_NOT_ACTIVE');
    if (profile && profile.role !== 'owner' && profile.role !== 'admin')
      reasons.push('MEMBERSHIP_ROLE_NOT_ALLOWED');
    if (profile && profile.provinceId !== auction.provinceId) reasons.push('LOCATION_MISMATCH');
    if (profile && auction.scope === 'district' && profile.districtId !== auction.districtId)
      reasons.push('LOCATION_MISMATCH');
    if (!profile?.maxCapacity || profile.maxCapacity < auction.minimumCapacity)
      reasons.push('CAPACITY_TOO_LOW');
    if (profile?.activePenalty) reasons.push('ACTIVE_AUCTION_PENALTY');
    if (auction.eventStatus === 'cancelled' || auction.eventStatus === 'suspended')
      reasons.push('EVENT_NOT_AVAILABLE');
    const submissionProblem = checkBidWindow ? hostingSubmissionProblem(auction, now) : null;
    if (submissionProblem) reasons.push(submissionProblem.code);
    const required = await this.requiredAmenities(auction.id);
    const owned = profile
      ? await sql<{ slug: string }[]>`
          select oa.slug
          from organization_profile_amenities opa
          join organization_amenities oa on oa.id = opa.amenity_id and oa.active = true
          where opa.organization_profile_id = ${profile.id}
        `
      : [];
    const ownedRows = owned as { slug: string }[];
    const ownedSlugs = new Set(ownedRows.map((item) => item.slug));
    const missingAmenitySlugs = required
      .filter((item: { slug: string }) => !ownedSlugs.has(item.slug))
      .map((item: { slug: string }) => item.slug);
    if (missingAmenitySlugs.length > 0) reasons.push('AMENITIES_MISSING');
    const { checks, missingFacilityKeys } = facilityChecks(auction, profile);
    if (missingFacilityKeys.length > 0) reasons.push('FACILITIES_MISSING');
    return {
      eligible: reasons.length === 0,
      reasons,
      organizationProfilePublicId: profile?.publicId ?? null,
      organizationDisplayName: profile?.displayName ?? null,
      maxCapacity: profile?.maxCapacity ?? null,
      missingAmenitySlugs,
      missingFacilityKeys,
      checks,
      activePenalty: profile?.activePenalty ?? false,
    };
  }

  private async snapshot(sql: Query, profileId: string) {
    const profile = (
      await sql<
        { max_capacity: number }[]
      >`select max_capacity from organization_profiles where id = ${profileId}`
    )[0];
    if (!profile)
      throwError(
        'ORGANIZATION_PROFILE_NOT_FOUND',
        'Organization profile not found',
        HttpStatus.NOT_FOUND,
      );
    const amenities = await sql<{ slug: string; nameKey: string }[]>`
      select oa.slug, oa.name_key as "nameKey"
      from organization_profile_amenities opa
      join organization_amenities oa on oa.id = opa.amenity_id and oa.active = true
      where opa.organization_profile_id = ${profileId}
      order by oa.position asc, oa.slug asc
    `;
    return { capacity: profile.max_capacity, amenities };
  }

  private async insertRevision(
    sql: Query,
    bidId: string,
    revision: number,
    amount: string,
    snapshots: {
      capacity: number;
      amenities: { slug: string; nameKey: string }[];
      participantBenefit: string;
      offerTerms: { facilityCommitments: string[] };
    },
    userId: string,
    idempotencyKey: string | undefined,
    payloadHash: string,
  ) {
    await sql`
      insert into auction_bid_revisions (
        bid_id, revision_number, amount_kurus, capacity_snapshot, amenity_snapshot_json,
        changed_by_user_id, idempotency_key, request_hash, participant_benefit, offer_terms_json
      )
      values (${bidId}, ${revision}, ${amount}, ${snapshots.capacity}, ${JSON.stringify(snapshots.amenities)}::jsonb, ${userId}, ${idempotencyKey ?? null}, ${payloadHash},
        ${snapshots.participantBenefit}, ${JSON.stringify(snapshots.offerTerms)}::jsonb)
    `;
  }

  private async requireBid(sql: Query, auctionId: string, bidPublicId: string): Promise<BidRow> {
    const bid = (
      await sql<
        BidRow[]
      >`${this.bidSelect(true)} where b.auction_id = ${auctionId} and b.public_id = ${bidPublicId} limit 1`
    )[0];
    if (!bid) this.fail('AUCTION_BID_NOT_FOUND', 'Bid not found', HttpStatus.NOT_FOUND);
    return bid;
  }

  private async changeStatus(
    auctionId: string,
    fromStatus: string,
    toStatus: string,
    actorUserId: string | null,
    reason: string | null,
  ): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      const changed = await sql`
        update event_auctions
        set status = ${toStatus}, updated_at = now()
        where id = ${auctionId} and status = ${fromStatus}
        returning id
      `;
      if (!changed.length) return;
      await sql`
        insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
        values (${auctionId}, ${fromStatus}, ${toStatus}, ${actorUserId}, ${reason})
      `;
    });
  }

  private async changeStatusByPublicId(
    publicId: string,
    fromStatus: string,
    toStatus: string,
    actorUserId: string | null,
    reason: string | null,
  ): Promise<void> {
    const auction = await this.requireAuction(publicId);
    if (auction.status !== fromStatus) return;
    await this.changeStatus(auction.id, fromStatus, toStatus, actorUserId, reason);
  }

  private async toBusinessAuction(row: AuctionRow, scope: ViewerScope): Promise<BusinessAuction> {
    const [requiredAmenities, myBid, eligibility, codeHolderBenefits] = await Promise.all([
      this.requiredAmenities(row.id),
      this.myBid(scope, row.publicId),
      this.eligibility(scope, row.publicId),
      this.codeHolderBenefits(row.id),
    ]);
    return {
      approvalStatus: row.approvalStatus,
      approvalReason: row.approvalReason,
      reviewedAt: nullableIso(row.reviewedAt),
      financialModel: row.financialModel,
      requiredParticipationCredits: row.requiredParticipationCredits,
      participationLocked: row.participationLocked,
      publicId: row.publicId,
      eventPublicId: row.eventPublicId,
      eventSlug: row.eventSlug,
      eventTitle: row.eventTitle,
      eventStatus: row.eventStatus,
      status: row.status,
      scope: row.scope,
      provinceId: row.provinceId,
      districtId: row.districtId,
      minimumCapacity: row.minimumCapacity,
      opensAt: iso(row.opensAt),
      closesAt: iso(row.closesAt),
      paymentWindowHours: row.paymentWindowHours,
      requiredAmenities,
      requiredFacilities: parseRequiredFacilities(row.requiredFacilities),
      organization: organizationDetails(row),
      codeHolderBenefits,
      myEligibility: eligibility,
      myBid,
      winnerOrganizationName: ['awarded', 'payment_pending', 'payment_defaulted'].includes(
        row.status,
      )
        ? row.winnerOrganizationName
        : null,
      paymentObligation: myBid?.status === 'selected' ? payment(row) : null,
      createdAt: iso(row.createdAt),
    };
  }

  private async toAdminAuction(row: AuctionRow): Promise<AdminAuction> {
    const [requiredAmenities, codeHolderBenefits] = await Promise.all([
      this.requiredAmenities(row.id),
      this.codeHolderBenefits(row.id),
    ]);
    const reveal = canRevealBids(row.status);
    const count = reveal
      ? Number(
          (
            await this.database.sql<
              { count: string }[]
            >`select count(*) from auction_bids where auction_id = ${row.id}`
          )[0]?.count ?? 0,
        )
      : null;
    return {
      requirementsLocked: row.requirementsLocked,
      approvalStatus: row.approvalStatus,
      approvalReason: row.approvalReason,
      reviewedAt: nullableIso(row.reviewedAt),
      financialModel: row.financialModel,
      requiredParticipationCredits: row.requiredParticipationCredits,
      participationLocked: row.participationLocked,
      publicId: row.publicId,
      eventPublicId: row.eventPublicId,
      eventSlug: row.eventSlug,
      eventTitle: row.eventTitle,
      eventStatus: row.eventStatus,
      status: row.status,
      scope: row.scope,
      provinceId: row.provinceId,
      districtId: row.districtId,
      minimumCapacity: row.minimumCapacity,
      opensAt: iso(row.opensAt),
      closesAt: iso(row.closesAt),
      paymentWindowHours: row.paymentWindowHours,
      requiredAmenities,
      requiredFacilities: parseRequiredFacilities(row.requiredFacilities),
      organization: organizationDetails(row),
      codeHolderBenefits,
      selectedBidPublicId: row.selectedBidPublicId,
      winnerOrganizationName: reveal ? row.winnerOrganizationName : null,
      winnerSelectedAt: nullableIso(row.winnerSelectedAt),
      paymentDueAt: nullableIso(row.paymentDueAt),
      awardedAt: nullableIso(row.awardedAt),
      cancelledAt: nullableIso(row.cancelledAt),
      cancellationReason: row.cancellationReason,
      createdByUserId: row.createdByUserId,
      bidSummaryVisible: reveal,
      bidCount: count,
      paymentObligation: payment(row),
      createdAt: iso(row.createdAt),
    };
  }

  private async toMyBid(row: BidRow, includeRevisions: boolean): Promise<MyAuctionBid> {
    const revisions = includeRevisions
      ? await this.database.sql<
          {
            revisionNumber: number;
            amountKurus: string | number;
            capacitySnapshot: number;
            amenitySnapshotJson: unknown;
            createdAt: Date | string;
          }[]
        >`
          select revision_number as "revisionNumber", amount_kurus as "amountKurus",
            capacity_snapshot as "capacitySnapshot", amenity_snapshot_json as "amenitySnapshotJson",
            created_at as "createdAt"
          from auction_bid_revisions
          where bid_id = ${row.id}
          order by revision_number asc
        `
      : [];
    return {
      publicId: row.publicId,
      amountKurus: row.amountKurus === null ? null : String(row.amountKurus),
      status: row.status,
      revisionNumber: row.revisionNumber,
      capacitySnapshot: row.capacitySnapshot,
      amenitySnapshot: amenities(row.amenitySnapshotJson),
      submittedAt: iso(row.submittedAt),
      updatedAt: iso(row.updatedAt),
      withdrawnAt: nullableIso(row.withdrawnAt),
      disqualificationReason: row.disqualificationReason,
      revisions: revisions.map((revision) => ({
        revisionNumber: revision.revisionNumber,
        amountKurus: revision.amountKurus === null ? null : String(revision.amountKurus),
        capacitySnapshot: revision.capacitySnapshot,
        amenitySnapshot: amenities(revision.amenitySnapshotJson),
        createdAt: iso(revision.createdAt),
      })),
    };
  }

  private toAdminBid(row: BidRow, reveal: boolean): AdminAuctionBid {
    return {
      publicId: row.publicId,
      organizationProfilePublicId: reveal ? row.organizationProfilePublicId : null,
      organizationDisplayName: reveal ? row.organizationDisplayName : null,
      status: row.status,
      revisionNumber: row.revisionNumber,
      amountKurus: reveal && row.amountKurus !== null ? String(row.amountKurus) : null,
      capacitySnapshot: reveal ? row.capacitySnapshot : null,
      amenitySnapshot: reveal ? amenities(row.amenitySnapshotJson) : null,
      submittedAt: iso(row.submittedAt),
      updatedAt: iso(row.updatedAt),
      disqualificationReason: row.disqualificationReason,
    };
  }

  private assertBidWindow(auction: AuctionRow, now: Date): void {
    const problem = hostingSubmissionProblem(auction, now);
    if (problem) this.fail(problem.code, problem.message);
  }

  private assertSuperAdmin(scope: ViewerScope): void {
    if (scope.platformRole !== 'super_admin')
      this.fail('SUPER_ADMIN_REQUIRED', 'Super admin required', HttpStatus.FORBIDDEN);
  }

  private async codeHolderBenefits(
    auctionId: string,
    sql: Query = this.database.sql,
  ): Promise<AuctionCodeHolderBenefit[]> {
    return sql<AuctionCodeHolderBenefit[]>`
      select title, description
      from auction_code_holder_benefits
      where auction_id = ${auctionId}
      order by position asc, id asc
    `;
  }

  private fail(code: string, message: string, status = HttpStatus.BAD_REQUEST): never {
    throwError(code, message, status);
  }
}

function throwError(code: string, message: string, status = HttpStatus.BAD_REQUEST): never {
  throw new HttpException({ code, message }, status);
}

function normalizeAmount(value: string | number): string {
  return typeof value === 'number' ? String(value) : value;
}

function canRevealBids(status: string): boolean {
  return !['draft', 'open'].includes(status);
}

function iso(value: Date | string): string {
  return new Date(value).toISOString();
}

function nullableIso(value: Date | string | null): string | null {
  return value ? iso(value) : null;
}

function amenities(value: unknown): { slug: string; nameKey: string }[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is { slug: string; nameKey: string } => {
    return typeof item === 'object' && item !== null && 'slug' in item && 'nameKey' in item;
  });
}

async function replaceAmenities(sql: Query, auctionId: string, slugs: string[]): Promise<void> {
  await sql`delete from auction_required_amenities where auction_id = ${auctionId}`;
  for (const slug of slugs) {
    await sql`
      insert into auction_required_amenities (auction_id, amenity_id)
      select ${auctionId}, id from organization_amenities where slug = ${slug} and active = true
      on conflict do nothing
    `;
  }
}

async function replaceCodeHolderBenefits(
  sql: Query,
  auctionId: string,
  benefits: AuctionCodeHolderBenefit[],
): Promise<void> {
  await sql`delete from auction_code_holder_benefits where auction_id = ${auctionId}`;
  for (const [index, benefit] of benefits.entries()) {
    await sql`
      insert into auction_code_holder_benefits (auction_id, position, title, description)
      values (${auctionId}, ${index}, ${benefit.title}, ${benefit.description})
    `;
  }
}

function parseRequiredFacilities(value: unknown): AuctionRequiredFacilities {
  const parsed = auctionRequiredFacilitiesSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : {};
}

function organizationDetails(row: AuctionRow): BusinessAuction['organization'] {
  return {
    description: row.organizationDescription,
    eventStartsAt: iso(row.eventStartsAt),
    eventEndsAt: iso(row.eventEndsAt),
    venueName: row.venueName,
    addressText: row.addressText,
    provinceName: row.provinceName,
    districtName: row.districtName,
    estimatedAttendees: row.eventCapacity,
    categorySlug: row.eventCategorySlug,
    categoryNameKey: row.eventCategoryNameKey,
    eventAttendanceMode: row.eventAttendanceMode,
  };
}

function facilityChecks(
  auction: AuctionRow,
  profile: ProfileRow | null,
): { checks: AuctionEligibilityCheck[]; missingFacilityKeys: string[] } {
  const required = parseRequiredFacilities(auction.requiredFacilities);
  const checks: AuctionEligibilityCheck[] = [
    {
      key: 'capacity',
      met: Boolean(profile?.maxCapacity && profile.maxCapacity >= auction.minimumCapacity),
      requiredValue: String(auction.minimumCapacity),
      actualValue: profile?.maxCapacity != null ? String(profile.maxCapacity) : null,
    },
  ];
  const booleanKeys = [
    'hasInternet',
    'smokingAllowed',
    'hasKidsArea',
    'hasAlcoholService',
    'hasAirConditioning',
    'hasMusic',
  ] as const;
  for (const key of booleanKeys) {
    if (required[key] !== true) continue;
    checks.push({
      key,
      met: profile?.[key] === true,
      requiredValue: 'true',
      actualValue: profile ? String(profile[key]) : null,
    });
  }
  if (required.serviceType) {
    checks.push({
      key: 'serviceType',
      met: profile?.serviceType === required.serviceType,
      requiredValue: required.serviceType,
      actualValue: profile?.serviceType ?? null,
    });
  }
  return {
    checks,
    missingFacilityKeys: checks
      .filter((item) => !item.met && item.key !== 'capacity')
      .map((item) => item.key),
  };
}

function payment(row: AuctionRow): AdminAuction['paymentObligation'] {
  if (
    !row.paymentObligationPublicId ||
    !row.amountDueKurus ||
    !row.obligationDueAt ||
    !row.obligationStatus
  )
    return null;
  return {
    publicId: row.paymentObligationPublicId,
    amountDueKurus: String(row.amountDueKurus),
    dueAt: iso(row.obligationDueAt),
    status: row.obligationStatus,
    confirmedAt: nullableIso(row.confirmedAt),
    defaultedAt: nullableIso(row.defaultedAt),
  };
}

function next<T extends { publicId: string }>(rows: T[], limit: number): string | null {
  return rows.length === limit ? (rows[rows.length - 1]?.publicId ?? null) : null;
}
