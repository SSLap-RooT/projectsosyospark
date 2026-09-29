import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  AdminLocationChangeRequest,
  LocationChangeRequest,
  LocationChangeRequestStatus,
  LocationSelectionRequest,
  SessionUser,
  UserLocation,
} from '@sosyospark/contracts';
import {
  LocationsRepository,
  type LocationChangeRequestRow,
  type LocationRow,
} from './locations.repository.js';
import type { ViewerScope } from './viewer-scope.js';

export const LOCATION_CHANGE_WAIT_DAYS = 30;
const LOCATION_CHANGE_WAIT_MS = LOCATION_CHANGE_WAIT_DAYS * 24 * 60 * 60 * 1000;

@Injectable()
export class LocationsService {
  constructor(@Inject(LocationsRepository) private readonly locations: LocationsRepository) {}

  listProvinces() {
    return this.locations.listProvinces();
  }

  listDistricts(provinceId: string) {
    return this.locations.listDistricts(provinceId);
  }

  async getProfileLocation(userId: string): Promise<UserLocation | null> {
    const row = await this.locations.findActiveUserLocation(userId);
    return row ? toUserLocation(row, new Date()) : null;
  }

  async selectInitialLocation(
    userId: string,
    input: LocationSelectionRequest,
  ): Promise<UserLocation> {
    const now = new Date();
    await this.locations.transaction(async (tx) => {
      const current = await this.locations.findActiveUserLocation(userId, tx);
      if (current) {
        throw locationError(
          'LOCATION_ALREADY_SET',
          HttpStatus.CONFLICT,
          'Location is already selected',
        );
      }

      const relationOk = await this.locations.assertDistrictInProvince(
        input.provinceId,
        input.districtId,
        tx,
      );
      if (!relationOk) {
        throw locationError(
          'LOCATION_RELATION_INVALID',
          HttpStatus.BAD_REQUEST,
          'District does not belong to province',
        );
      }

      await this.locations.createInitialLocation({
        tx,
        userId,
        provinceId: input.provinceId,
        districtId: input.districtId,
        now,
      });
    });

    const created = await this.getProfileLocation(userId);
    if (!created) {
      throw new Error('Initial location was not created');
    }
    return created;
  }

  async getPendingLocationChangeRequest(userId: string): Promise<LocationChangeRequest | null> {
    const row = await this.locations.findPendingLocationChangeRequest(userId);
    return row ? toLocationChangeRequest(row) : null;
  }

  async requestLocationChange(
    userId: string,
    input: LocationSelectionRequest,
  ): Promise<LocationChangeRequest> {
    try {
      return await this.locations.transaction(async (tx) => {
        const current = await this.locations.findActiveUserLocation(userId, tx, true);
        if (!current) {
          throw locationError('LOCATION_REQUIRED', HttpStatus.CONFLICT, 'Location is required');
        }
        if (current.provinceId === input.provinceId && current.districtId === input.districtId) {
          throw locationError(
            'LOCATION_CHANGE_REQUEST_SAME_LOCATION',
            HttpStatus.BAD_REQUEST,
            'Requested location must be different from the current location',
          );
        }

        const relationOk = await this.locations.assertDistrictInProvince(
          input.provinceId,
          input.districtId,
          tx,
        );
        if (!relationOk) {
          throw locationError(
            'LOCATION_RELATION_INVALID',
            HttpStatus.BAD_REQUEST,
            'District does not belong to province',
          );
        }

        if (await this.locations.findPendingLocationChangeRequest(userId, tx, true)) {
          throw locationError(
            'LOCATION_CHANGE_REQUEST_PENDING',
            HttpStatus.CONFLICT,
            'A pending location change request already exists',
          );
        }

        const requestId = await this.locations.createLocationChangeRequest({
          tx,
          userId,
          currentProvinceId: current.provinceId,
          currentDistrictId: current.districtId,
          requestedProvinceId: input.provinceId,
          requestedDistrictId: input.districtId,
          now: new Date(),
        });
        const created = await this.locations.findLocationChangeRequest(requestId, tx);
        if (!created) throw new Error('Location change request was not created');
        return toLocationChangeRequest(created);
      });
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw locationError(
          'LOCATION_CHANGE_REQUEST_PENDING',
          HttpStatus.CONFLICT,
          'A pending location change request already exists',
        );
      }
      throw error;
    }
  }

  async cancelPendingLocationChangeRequest(userId: string): Promise<LocationChangeRequest> {
    return this.locations.transaction(async (tx) => {
      const pending = await this.locations.findPendingLocationChangeRequest(userId, tx, true);
      if (!pending) {
        throw locationError(
          'LOCATION_CHANGE_REQUEST_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Pending location change request was not found',
        );
      }
      const changed = await this.locations.cancelLocationChangeRequest({
        tx,
        requestId: pending.id,
        userId,
        now: new Date(),
      });
      if (!changed) {
        throw locationError(
          'LOCATION_CHANGE_REQUEST_NOT_PENDING',
          HttpStatus.CONFLICT,
          'Location change request is no longer pending',
        );
      }
      const cancelled = await this.locations.findLocationChangeRequest(pending.id, tx);
      if (!cancelled) throw new Error('Cancelled location change request was not found');
      return toLocationChangeRequest(cancelled);
    });
  }

  async listAdminLocationChangeRequests(
    adminUserId: string,
    status?: LocationChangeRequestStatus,
  ): Promise<AdminLocationChangeRequest[]> {
    const scope = await this.buildViewerScope(adminUserId);
    assertAdmin(scope);
    const rows = await this.locations.listLocationChangeRequests({
      ...(status ? { status } : {}),
      ...((scope.platformRole === 'province_admin' || scope.platformRole === 'district_admin') &&
      scope.adminProvinceId
        ? { provinceId: scope.adminProvinceId }
        : {}),
      ...(scope.platformRole === 'district_admin' && scope.adminDistrictId
        ? { districtId: scope.adminDistrictId }
        : {}),
    });
    return rows.map(toAdminLocationChangeRequest);
  }

  async approveLocationChangeRequest(
    adminUserId: string,
    requestId: string,
  ): Promise<AdminLocationChangeRequest> {
    const scope = await this.buildViewerScope(adminUserId);
    assertAdmin(scope);

    return this.locations.transaction(async (tx) => {
      const request = await this.locations.findLocationChangeRequest(requestId, tx, true);
      assertReviewableRequest(scope, request);

      const current = await this.locations.findActiveUserLocation(request.userId, tx, true);
      if (!current) {
        throw locationError('LOCATION_REQUIRED', HttpStatus.CONFLICT, 'User location is required');
      }

      // 30 gün kuralı burada uygulanır: `PATCH /profile/location` yalnızca talebi kuyruklar,
      // aktif konumu değiştiren tek yol bu onay adımıdır. Kural talep anında değil, değişimin
      // fiilen gerçekleştiği anda uygulanır; aksi hâlde 30 gün dolmadan yapılan bir talep
      // onaylandığında değişim gerçekleşmiş olurdu.
      const nextChangeAt = nextLocationChangeAt(current.changedAt);
      const remainingWaitMs = nextChangeAt.getTime() - Date.now();
      if (remainingWaitMs > 0) {
        throw locationError(
          'LOCATION_CHANGE_WAIT_REQUIRED',
          HttpStatus.CONFLICT,
          'Location change wait period has not elapsed',
          {
            remainingWaitSeconds: Math.ceil(remainingWaitMs / 1000),
            nextLocationChangeAt: nextChangeAt.toISOString(),
            waitDays: Math.ceil(remainingWaitMs / (24 * 60 * 60 * 1000)),
          },
        );
      }

      const relationOk = await this.locations.assertDistrictInProvince(
        request.requestedProvinceId,
        request.requestedDistrictId,
        tx,
      );
      if (!relationOk) {
        throw locationError(
          'LOCATION_RELATION_INVALID',
          HttpStatus.CONFLICT,
          'Requested district no longer belongs to the province',
        );
      }

      await this.locations.changeLocation({
        tx,
        userId: request.userId,
        fromProvinceId: current.provinceId,
        fromDistrictId: current.districtId,
        toProvinceId: request.requestedProvinceId,
        toDistrictId: request.requestedDistrictId,
        now: new Date(),
        metadata: { locationChangeRequestId: request.id, approvedByUserId: adminUserId },
      });
      const reviewed = await this.locations.reviewLocationChangeRequest({
        tx,
        requestId: request.id,
        reviewerUserId: adminUserId,
        status: 'approved',
        now: new Date(),
      });
      if (!reviewed) {
        throw locationError(
          'LOCATION_CHANGE_REQUEST_NOT_PENDING',
          HttpStatus.CONFLICT,
          'Location change request is no longer pending',
        );
      }
      const approved = await this.locations.findLocationChangeRequest(request.id, tx);
      if (!approved) throw new Error('Approved location change request was not found');
      return toAdminLocationChangeRequest(approved);
    });
  }

  async rejectLocationChangeRequest(
    adminUserId: string,
    requestId: string,
    rejectionReason?: string,
  ): Promise<AdminLocationChangeRequest> {
    const scope = await this.buildViewerScope(adminUserId);
    assertAdmin(scope);
    const trimmedRejectionReason = rejectionReason?.trim();

    return this.locations.transaction(async (tx) => {
      const request = await this.locations.findLocationChangeRequest(requestId, tx, true);
      assertReviewableRequest(scope, request);
      const reviewed = await this.locations.reviewLocationChangeRequest({
        tx,
        requestId: request.id,
        reviewerUserId: adminUserId,
        status: 'rejected',
        ...(trimmedRejectionReason ? { rejectionReason: trimmedRejectionReason } : {}),
        now: new Date(),
      });
      if (!reviewed) {
        throw locationError(
          'LOCATION_CHANGE_REQUEST_NOT_PENDING',
          HttpStatus.CONFLICT,
          'Location change request is no longer pending',
        );
      }
      const rejected = await this.locations.findLocationChangeRequest(request.id, tx);
      if (!rejected) throw new Error('Rejected location change request was not found');
      return toAdminLocationChangeRequest(rejected);
    });
  }

  async buildViewerScope(userId: string): Promise<ViewerScope> {
    const row = await this.locations.findActiveUserLocation(userId);
    if (!row) {
      throw locationError('LOCATION_REQUIRED', HttpStatus.CONFLICT, 'Location is required');
    }
    const platformRole = await this.locations.findActivePlatformRole(userId);
    return {
      userId: row.userId,
      provinceId: row.provinceId,
      districtId: row.districtId,
      provinceSlug: row.provinceSlug,
      districtSlug: row.districtSlug,
      locationChangedAt: row.changedAt,
      nextLocationChangeAt: nextLocationChangeAt(row.changedAt),
      platformRole: platformRole?.role ?? 'standard_user',
      adminProvinceId: platformRole?.provinceId ?? null,
      adminDistrictId: platformRole?.districtId ?? null,
    };
  }

  async buildViewerScopeFromSession(user: SessionUser): Promise<ViewerScope> {
    if (!user.location) {
      throw locationError('LOCATION_REQUIRED', HttpStatus.CONFLICT, 'Location is required');
    }
    if (user.platformRole !== 'standard_user') {
      return this.buildViewerScope(user.id);
    }
    return {
      userId: user.id,
      provinceId: user.location.provinceId,
      districtId: user.location.districtId,
      provinceSlug: user.location.provinceSlug,
      districtSlug: user.location.districtSlug,
      locationChangedAt: new Date(user.location.locationChangedAt),
      nextLocationChangeAt: new Date(user.location.nextLocationChangeAt),
      platformRole: user.platformRole,
      adminProvinceId: null,
      adminDistrictId: null,
    };
  }
}

function assertAdmin(scope: ViewerScope): void {
  if (scope.platformRole === 'standard_user') {
    throw locationError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Admin authorization is required');
  }
}

function assertReviewableRequest(
  scope: ViewerScope,
  request: LocationChangeRequestRow | null,
): asserts request is LocationChangeRequestRow {
  if (!request) {
    throw locationError(
      'LOCATION_CHANGE_REQUEST_NOT_FOUND',
      HttpStatus.NOT_FOUND,
      'Location change request was not found',
    );
  }
  if (request.status !== 'pending') {
    throw locationError(
      'LOCATION_CHANGE_REQUEST_NOT_PENDING',
      HttpStatus.CONFLICT,
      'Location change request is no longer pending',
    );
  }

  const inScope =
    scope.platformRole === 'super_admin' ||
    (scope.platformRole === 'province_admin' &&
      scope.adminProvinceId === request.currentProvinceId) ||
    (scope.platformRole === 'district_admin' &&
      scope.adminProvinceId === request.currentProvinceId &&
      scope.adminDistrictId === request.currentDistrictId);
  if (!inScope) {
    throw locationError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN, 'Request is outside admin scope');
  }
}

function toLocationChangeRequest(row: LocationChangeRequestRow): LocationChangeRequest {
  return {
    id: row.id,
    userId: row.userId,
    current: {
      provinceId: row.currentProvinceId,
      districtId: row.currentDistrictId,
      provinceName: row.currentProvinceName,
      districtName: row.currentDistrictName,
    },
    requested: {
      provinceId: row.requestedProvinceId,
      districtId: row.requestedDistrictId,
      provinceName: row.requestedProvinceName,
      districtName: row.requestedDistrictName,
    },
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewedBy: row.reviewedByUserId,
    rejectionReason: row.rejectionReason,
  };
}

function toAdminLocationChangeRequest(row: LocationChangeRequestRow): AdminLocationChangeRequest {
  return {
    ...toLocationChangeRequest(row),
    username: row.username,
    displayName: row.displayName.trim(),
  };
}

function isUniqueConstraintViolation(error: unknown): boolean {
  let candidate: unknown = error;
  for (let depth = 0; depth < 4 && candidate && typeof candidate === 'object'; depth += 1) {
    const record = candidate as { code?: unknown; cause?: unknown };
    if (record.code === '23505') return true;
    candidate = record.cause;
  }
  return false;
}

export function nextLocationChangeAt(changedAt: Date): Date {
  return new Date(changedAt.getTime() + LOCATION_CHANGE_WAIT_MS);
}

export function toUserLocation(row: LocationRow, now: Date): UserLocation {
  const nextChange = nextLocationChangeAt(row.changedAt);
  const remainingWaitSeconds = Math.max(
    0,
    Math.ceil((nextChange.getTime() - now.getTime()) / 1000),
  );

  return {
    userId: row.userId,
    provinceId: row.provinceId,
    districtId: row.districtId,
    provinceSlug: row.provinceSlug,
    districtSlug: row.districtSlug,
    provinceName: row.provinceName,
    districtName: row.districtName,
    locationChangedAt: row.changedAt.toISOString(),
    nextLocationChangeAt: nextChange.toISOString(),
    canChangeLocation: remainingWaitSeconds === 0,
    remainingWaitSeconds,
  };
}

function locationError(
  code:
    | 'ADMIN_FORBIDDEN'
    | 'LOCATION_ALREADY_SET'
    | 'LOCATION_CHANGE_REQUEST_NOT_FOUND'
    | 'LOCATION_CHANGE_REQUEST_NOT_PENDING'
    | 'LOCATION_CHANGE_REQUEST_PENDING'
    | 'LOCATION_CHANGE_REQUEST_SAME_LOCATION'
    | 'LOCATION_CHANGE_WAIT_REQUIRED'
    | 'LOCATION_NOT_FOUND'
    | 'LOCATION_RELATION_INVALID'
    | 'LOCATION_REQUIRED',
  status: HttpStatus,
  message: string,
  details?: Record<string, unknown>,
): HttpException {
  return new HttpException({ code, message, ...(details ? { details } : {}) }, status);
}
