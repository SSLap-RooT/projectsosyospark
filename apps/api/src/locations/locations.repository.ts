import { Inject, Injectable } from '@nestjs/common';
import type { LocationChangeRequestStatus } from '@sosyospark/contracts';
import {
  districts,
  platformRoleAssignments,
  provinces,
  userLocationChangeRequests,
  userLocationHistory,
  userLocations,
  userProfiles,
  users,
  type Database,
  type DatabaseClient,
} from '@sosyospark/database';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DATABASE_CLIENT } from '../tokens.js';

export interface LocationRow {
  readonly userId: string;
  readonly provinceId: string;
  readonly districtId: string;
  readonly provinceSlug: string;
  readonly districtSlug: string;
  readonly provinceName: string;
  readonly districtName: string;
  readonly changedAt: Date;
}

export interface LocationChangeRequestRow {
  readonly id: string;
  readonly userId: string;
  readonly username: string;
  readonly displayName: string;
  readonly currentProvinceId: string;
  readonly currentDistrictId: string;
  readonly currentProvinceName: string;
  readonly currentDistrictName: string;
  readonly requestedProvinceId: string;
  readonly requestedDistrictId: string;
  readonly requestedProvinceName: string;
  readonly requestedDistrictName: string;
  readonly status: LocationChangeRequestStatus;
  readonly createdAt: Date;
  readonly reviewedAt: Date | null;
  readonly reviewedByUserId: string | null;
  readonly rejectionReason: string | null;
}

const currentProvinces = alias(provinces, 'location_request_current_provinces');
const currentDistricts = alias(districts, 'location_request_current_districts');
const requestedProvinces = alias(provinces, 'location_request_requested_provinces');
const requestedDistricts = alias(districts, 'location_request_requested_districts');

export interface ProvinceRow {
  readonly id: string;
  readonly code: number;
  readonly name: string;
  readonly slug: string;
}

export interface DistrictRow extends ProvinceRow {
  readonly provinceId: string;
}

export interface ActivePlatformRoleRow {
  readonly role: 'super_admin' | 'province_admin' | 'district_admin';
  readonly provinceId: string | null;
  readonly districtId: string | null;
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class LocationsRepository {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  listProvinces(): Promise<ProvinceRow[]> {
    return this.database.db
      .select({
        id: provinces.id,
        code: provinces.code,
        name: provinces.name,
        slug: provinces.slug,
      })
      .from(provinces)
      .orderBy(asc(provinces.code));
  }

  listDistricts(provinceId: string): Promise<DistrictRow[]> {
    return this.database.db
      .select({
        id: districts.id,
        provinceId: districts.provinceId,
        code: districts.code,
        name: districts.name,
        slug: districts.slug,
      })
      .from(districts)
      .where(eq(districts.provinceId, provinceId))
      .orderBy(asc(districts.name));
  }

  async findActiveUserLocation(userId: string, tx: Tx | Database = this.database.db, lock = false) {
    const query = tx
      .select({
        userId: userLocations.userId,
        provinceId: userLocations.provinceId,
        districtId: userLocations.districtId,
        provinceSlug: provinces.slug,
        districtSlug: districts.slug,
        provinceName: provinces.name,
        districtName: districts.name,
        changedAt: userLocations.changedAt,
      })
      .from(userLocations)
      .innerJoin(provinces, eq(provinces.id, userLocations.provinceId))
      .innerJoin(districts, eq(districts.id, userLocations.districtId))
      .where(and(eq(userLocations.userId, userId), eq(userLocations.isActive, true)))
      .limit(1);

    const rows = lock ? await query.for('update', { of: userLocations }) : await query;
    return rows[0] ?? null;
  }

  async findActivePlatformRole(userId: string): Promise<ActivePlatformRoleRow | null> {
    const rows = await this.database.db
      .select({
        role: platformRoleAssignments.role,
        provinceId: platformRoleAssignments.provinceId,
        districtId: platformRoleAssignments.districtId,
      })
      .from(platformRoleAssignments)
      .where(
        and(
          eq(platformRoleAssignments.userId, userId),
          eq(platformRoleAssignments.active, true),
          isNull(platformRoleAssignments.revokedAt),
        ),
      )
      .orderBy(
        sql`case ${platformRoleAssignments.role} when 'super_admin' then 1 when 'province_admin' then 2 else 3 end`,
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async assertDistrictInProvince(provinceId: string, districtId: string, tx: Tx | Database) {
    const rows = await tx
      .select({ id: districts.id })
      .from(districts)
      .where(and(eq(districts.id, districtId), eq(districts.provinceId, provinceId)))
      .limit(1);
    return rows.length > 0;
  }

  async findPendingLocationChangeRequest(
    userId: string,
    tx: Tx | Database = this.database.db,
    lock = false,
  ): Promise<LocationChangeRequestRow | null> {
    const query = this.locationChangeRequestQuery(tx)
      .where(
        and(
          eq(userLocationChangeRequests.userId, userId),
          eq(userLocationChangeRequests.status, 'pending'),
        ),
      )
      .limit(1);
    const rows = lock ? await query.for('update', { of: userLocationChangeRequests }) : await query;
    return rows[0] ?? null;
  }

  async findLocationChangeRequest(
    requestId: string,
    tx: Tx | Database = this.database.db,
    lock = false,
  ): Promise<LocationChangeRequestRow | null> {
    const query = this.locationChangeRequestQuery(tx)
      .where(eq(userLocationChangeRequests.id, requestId))
      .limit(1);
    const rows = lock ? await query.for('update', { of: userLocationChangeRequests }) : await query;
    return rows[0] ?? null;
  }

  async listLocationChangeRequests(params: {
    status?: LocationChangeRequestStatus;
    provinceId?: string;
    districtId?: string;
  }): Promise<LocationChangeRequestRow[]> {
    const conditions = [];
    if (params.status) conditions.push(eq(userLocationChangeRequests.status, params.status));
    if (params.provinceId) {
      conditions.push(eq(userLocationChangeRequests.currentProvinceId, params.provinceId));
    }
    if (params.districtId) {
      conditions.push(eq(userLocationChangeRequests.currentDistrictId, params.districtId));
    }

    return this.locationChangeRequestQuery(this.database.db)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(
        sql`case ${userLocationChangeRequests.status} when 'pending' then 0 else 1 end`,
        desc(userLocationChangeRequests.createdAt),
      )
      .limit(100);
  }

  async createLocationChangeRequest(params: {
    tx: Tx;
    userId: string;
    currentProvinceId: string;
    currentDistrictId: string;
    requestedProvinceId: string;
    requestedDistrictId: string;
    now: Date;
  }): Promise<string> {
    const rows = await params.tx
      .insert(userLocationChangeRequests)
      .values({
        userId: params.userId,
        currentProvinceId: params.currentProvinceId,
        currentDistrictId: params.currentDistrictId,
        requestedProvinceId: params.requestedProvinceId,
        requestedDistrictId: params.requestedDistrictId,
        status: 'pending',
        createdAt: params.now,
      })
      .returning({ id: userLocationChangeRequests.id });
    const id = rows[0]?.id;
    if (!id) throw new Error('Location change request was not created');
    return id;
  }

  async cancelLocationChangeRequest(params: {
    tx: Tx;
    requestId: string;
    userId: string;
    now: Date;
  }): Promise<boolean> {
    const rows = await params.tx
      .update(userLocationChangeRequests)
      .set({ status: 'cancelled', reviewedAt: params.now })
      .where(
        and(
          eq(userLocationChangeRequests.id, params.requestId),
          eq(userLocationChangeRequests.userId, params.userId),
          eq(userLocationChangeRequests.status, 'pending'),
        ),
      )
      .returning({ id: userLocationChangeRequests.id });
    return rows.length === 1;
  }

  async reviewLocationChangeRequest(params: {
    tx: Tx;
    requestId: string;
    reviewerUserId: string;
    status: 'approved' | 'rejected';
    rejectionReason?: string;
    now: Date;
  }): Promise<boolean> {
    const rows = await params.tx
      .update(userLocationChangeRequests)
      .set({
        status: params.status,
        reviewedAt: params.now,
        reviewedByUserId: params.reviewerUserId,
        rejectionReason: params.status === 'rejected' ? (params.rejectionReason ?? null) : null,
      })
      .where(
        and(
          eq(userLocationChangeRequests.id, params.requestId),
          eq(userLocationChangeRequests.status, 'pending'),
        ),
      )
      .returning({ id: userLocationChangeRequests.id });
    return rows.length === 1;
  }

  transaction<T>(callback: (tx: Tx) => Promise<T>): Promise<T> {
    return this.database.db.transaction(callback);
  }

  async createInitialLocation(params: {
    tx: Tx;
    userId: string;
    provinceId: string;
    districtId: string;
    now: Date;
  }): Promise<void> {
    const [user] = await params.tx
      .select({ createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, params.userId));
    if (!user) throw new Error('Location user was not found');
    await params.tx.insert(userLocations).values({
      userId: params.userId,
      provinceId: params.provinceId,
      districtId: params.districtId,
      isActive: true,
      selectedAt: params.now,
      changedAt: user.createdAt,
      createdAt: params.now,
      updatedAt: params.now,
    });

    await params.tx.insert(userLocationHistory).values({
      userId: params.userId,
      previousProvinceId: null,
      previousDistrictId: null,
      newProvinceId: params.provinceId,
      newDistrictId: params.districtId,
      reason: 'initial_selection',
      changedAt: params.now,
      metadata: {},
    });
  }

  async changeLocation(params: {
    tx: Tx;
    userId: string;
    fromProvinceId: string;
    fromDistrictId: string;
    toProvinceId: string;
    toDistrictId: string;
    now: Date;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await params.tx
      .update(userLocations)
      .set({ isActive: false, updatedAt: params.now })
      .where(and(eq(userLocations.userId, params.userId), eq(userLocations.isActive, true)));

    await params.tx
      .execute(sql`update neighborhood_changes set status='cancelled', reviewed_at=now()
      where user_id=${params.userId} and status='pending'`);
    await params.tx.insert(userLocations).values({
      userId: params.userId,
      provinceId: params.toProvinceId,
      districtId: params.toDistrictId,
      isActive: true,
      selectedAt: params.now,
      changedAt: params.now,
      createdAt: params.now,
      updatedAt: params.now,
    });

    await params.tx.insert(userLocationHistory).values({
      userId: params.userId,
      previousProvinceId: params.fromProvinceId,
      previousDistrictId: params.fromDistrictId,
      newProvinceId: params.toProvinceId,
      newDistrictId: params.toDistrictId,
      reason: 'user_change',
      changedAt: params.now,
      metadata: params.metadata ?? {},
    });
  }

  private locationChangeRequestQuery(tx: Tx | Database) {
    return tx
      .select({
        id: userLocationChangeRequests.id,
        userId: userLocationChangeRequests.userId,
        username: userProfiles.username,
        displayName: sql<string>`concat(${userProfiles.firstName}, ' ', ${userProfiles.lastName})`,
        currentProvinceId: userLocationChangeRequests.currentProvinceId,
        currentDistrictId: userLocationChangeRequests.currentDistrictId,
        currentProvinceName: currentProvinces.name,
        currentDistrictName: currentDistricts.name,
        requestedProvinceId: userLocationChangeRequests.requestedProvinceId,
        requestedDistrictId: userLocationChangeRequests.requestedDistrictId,
        requestedProvinceName: requestedProvinces.name,
        requestedDistrictName: requestedDistricts.name,
        status: userLocationChangeRequests.status,
        createdAt: userLocationChangeRequests.createdAt,
        reviewedAt: userLocationChangeRequests.reviewedAt,
        reviewedByUserId: userLocationChangeRequests.reviewedByUserId,
        rejectionReason: userLocationChangeRequests.rejectionReason,
      })
      .from(userLocationChangeRequests)
      .innerJoin(userProfiles, eq(userProfiles.userId, userLocationChangeRequests.userId))
      .innerJoin(
        currentProvinces,
        eq(currentProvinces.id, userLocationChangeRequests.currentProvinceId),
      )
      .innerJoin(
        currentDistricts,
        eq(currentDistricts.id, userLocationChangeRequests.currentDistrictId),
      )
      .innerJoin(
        requestedProvinces,
        eq(requestedProvinces.id, userLocationChangeRequests.requestedProvinceId),
      )
      .innerJoin(
        requestedDistricts,
        eq(requestedDistricts.id, userLocationChangeRequests.requestedDistrictId),
      );
  }

  async countActiveLocations(userId: string): Promise<number> {
    const rows = await this.database.db
      .select({ count: sql<number>`count(*)::int` })
      .from(userLocations)
      .where(and(eq(userLocations.userId, userId), eq(userLocations.isActive, true)));
    return rows[0]?.count ?? 0;
  }

  async countLocationHistory(userId: string): Promise<number> {
    const rows = await this.database.db
      .select({ count: sql<number>`count(*)::int` })
      .from(userLocationHistory)
      .where(eq(userLocationHistory.userId, userId));
    return rows[0]?.count ?? 0;
  }
}
