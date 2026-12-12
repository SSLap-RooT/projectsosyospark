import { Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import {
  districts,
  organizationMemberships,
  organizationProfiles,
  organizations,
  platformRoleAssignments,
  provinces,
  sessions,
  userLocations,
  userProfiles,
  users,
  type DatabaseClient,
} from '@sosyospark/database';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import { emailNotVerified, unauthorized } from './auth.errors.js';
import {
  computeSessionExpiry,
  isSessionExpired,
  nextIdleExpiry,
  shouldUpdateLastSeen,
} from './lib/session-expiry.js';
import { toPrivateProfileDto } from './lib/profile-dto.js';
import {
  PREMIUM_DAILY_STORY_LIMIT,
  STANDARD_DAILY_STORY_LIMIT,
} from '../premium/premium.service.js';
import {
  generateSessionToken,
  hashIp,
  hashSessionToken,
  summarizeUserAgent,
} from './lib/session-token.js';
import type { ManagedOrganization, SessionUser } from '@sosyospark/contracts';

export interface CreatedSession {
  token: string;
  sessionId: string;
  user: SessionUser;
}

export interface ResolvedSession {
  sessionId: string;
  user: SessionUser;
}

@Injectable()
export class SessionService {
  private readonly inFlightResolutions = new Map<string, Promise<ResolvedSession>>();

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async createSession(params: {
    userId: string;
    userAgent?: string | undefined;
    ip?: string | undefined;
  }): Promise<CreatedSession> {
    const now = new Date();
    const { absoluteExpiresAt, idleExpiresAt } = computeSessionExpiry(
      now,
      this.env.SESSION_ABSOLUTE_TTL_SECONDS,
      this.env.SESSION_IDLE_TTL_SECONDS,
    );
    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token, this.env.SESSION_SECRET);

    const [row] = await this.database.db
      .insert(sessions)
      .values({
        userId: params.userId,
        tokenHash,
        expiresAt: idleExpiresAt,
        absoluteExpiresAt,
        createdAt: now,
        lastSeenAt: now,
        userAgentSummary: summarizeUserAgent(params.userAgent),
        ipHash: hashIp(params.ip, this.env.SESSION_SECRET),
      })
      .returning({ id: sessions.id });

    if (!row) {
      throw new Error('Failed to create session');
    }

    const user = await this.loadSessionUser(params.userId);
    return { token, sessionId: row.id, user };
  }

  async resolveSession(
    token: string | undefined,
    options: { allowUnverifiedAccount?: boolean } = {},
  ): Promise<ResolvedSession> {
    if (!token) {
      throw unauthorized();
    }

    const tokenHash = hashSessionToken(token, this.env.SESSION_SECRET);
    const resolutionKey = `${tokenHash}:${options.allowUnverifiedAccount ? 'allow' : 'verified'}`;
    const current = this.inFlightResolutions.get(resolutionKey);
    if (current) return current;

    const pending = this.resolveSessionUncached(tokenHash, options).finally(() => {
      if (this.inFlightResolutions.get(resolutionKey) === pending) {
        this.inFlightResolutions.delete(resolutionKey);
      }
    });
    this.inFlightResolutions.set(resolutionKey, pending);
    return pending;
  }

  private async resolveSessionUncached(
    tokenHash: string,
    options: { allowUnverifiedAccount?: boolean },
  ): Promise<ResolvedSession> {
    const now = new Date();

    const rows = await this.database.db
      .select({
        sessionId: sessions.id,
        userId: sessions.userId,
        expiresAt: sessions.expiresAt,
        absoluteExpiresAt: sessions.absoluteExpiresAt,
        lastSeenAt: sessions.lastSeenAt,
        revokedAt: sessions.revokedAt,
        status: users.status,
        accountKind: users.accountKind,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw unauthorized();
    }

    if (
      isSessionExpired({
        now,
        expiresAt: row.expiresAt,
        absoluteExpiresAt: row.absoluteExpiresAt,
        revokedAt: row.revokedAt,
      })
    ) {
      throw unauthorized();
    }

    if (row.status !== 'active') {
      throw unauthorized('ACCOUNT_UNAVAILABLE');
    }
    if (!row.emailVerifiedAt && !options.allowUnverifiedAccount) {
      throw emailNotVerified();
    }

    if (shouldUpdateLastSeen(row.lastSeenAt, now, this.env.SESSION_LAST_SEEN_THROTTLE_SECONDS)) {
      const expiresAt = nextIdleExpiry(
        now,
        row.absoluteExpiresAt,
        this.env.SESSION_IDLE_TTL_SECONDS,
      );
      await this.database.db
        .update(sessions)
        .set({ lastSeenAt: now, expiresAt })
        .where(and(eq(sessions.id, row.sessionId), isNull(sessions.revokedAt)));
    }

    const user = await this.loadSessionUser(row.userId);
    return { sessionId: row.sessionId, user };
  }

  async revokeSession(sessionId: string, reason: string): Promise<void> {
    const now = new Date();
    await this.database.db
      .update(sessions)
      .set({ revokedAt: now, revokeReason: reason })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  }

  async revokeOtherSessions(userId: string, keepSessionId: string, reason: string): Promise<void> {
    const now = new Date();
    await this.database.db
      .update(sessions)
      .set({ revokedAt: now, revokeReason: reason })
      .where(
        and(
          eq(sessions.userId, userId),
          ne(sessions.id, keepSessionId),
          isNull(sessions.revokedAt),
        ),
      );
  }

  async loadSessionUser(userId: string): Promise<SessionUser> {
    const rows = await this.database.db
      .select({
        id: users.id,
        email: users.email,
        status: users.status,
        emailVerifiedAt: users.emailVerifiedAt,
        accountKind: users.accountKind,
        username: userProfiles.username,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        hideLastName: userProfiles.hideLastName,
        friendListVisibility: userProfiles.friendListVisibility,
        bio: userProfiles.bio,
        avatarKey: userProfiles.avatarKey,
        coverKey: userProfiles.coverKey,
        themePreference: userProfiles.themePreference,
        profileCreatedAt: userProfiles.createdAt,
        interestSurveyCompletedAt: userProfiles.interestSurveyCompletedAt,
        interestSurveyRequired: userProfiles.interestSurveyRequired,
        provinceId: userLocations.provinceId,
        districtId: userLocations.districtId,
        provinceSlug: provinces.slug,
        districtSlug: districts.slug,
        provinceName: provinces.name,
        districtName: districts.name,
        locationChangedAt: userLocations.changedAt,
      })
      .from(users)
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .leftJoin(
        userLocations,
        and(eq(userLocations.userId, users.id), eq(userLocations.isActive, true)),
      )
      .leftJoin(provinces, eq(provinces.id, userLocations.provinceId))
      .leftJoin(districts, eq(districts.id, userLocations.districtId))
      .where(eq(users.id, userId))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw unauthorized();
    }

    const hasLocation =
      row.provinceId != null &&
      row.districtId != null &&
      row.provinceSlug != null &&
      row.districtSlug != null &&
      row.provinceName != null &&
      row.districtName != null &&
      row.locationChangedAt != null;
    const location = hasLocation
      ? toSessionLocation({
          userId: row.id,
          provinceId: row.provinceId!,
          districtId: row.districtId!,
          provinceSlug: row.provinceSlug!,
          districtSlug: row.districtSlug!,
          provinceName: row.provinceName!,
          districtName: row.districtName!,
          changedAt: row.locationChangedAt!,
        })
      : null;
    const [premium, managedOrganization, platformRoleRow] = await Promise.all([
      this.loadPremiumEntitlements(row.id),
      this.loadManagedOrganization(row.id, row.accountKind),
      this.database.db
        .select({ role: platformRoleAssignments.role })
        .from(platformRoleAssignments)
        .where(
          and(
            eq(platformRoleAssignments.userId, row.id),
            eq(platformRoleAssignments.active, true),
            isNull(platformRoleAssignments.revokedAt),
          ),
        )
        .orderBy(
          sql`case ${platformRoleAssignments.role} when 'super_admin' then 1 when 'province_admin' then 2 else 3 end`,
        )
        .limit(1),
    ]);

    return {
      id: row.id,
      email: row.email,
      status: row.status,
      emailVerified: row.emailVerifiedAt != null,
      hasLocation,
      location,
      profile: toPrivateProfileDto(
        {
          userId: row.id,
          username: row.username,
          firstName: row.firstName,
          lastName: row.lastName,
          hideLastName: row.hideLastName,
          friendListVisibility: row.friendListVisibility,
          bio: row.bio,
          avatarKey: row.avatarKey,
          coverKey: row.coverKey,
          createdAt: row.profileCreatedAt,
          themePreference: row.themePreference,
        },
        row.email,
      ),
      premium,
      accountKind: row.accountKind,
      managedOrganization,
      platformRole: platformRoleRow[0]?.role ?? 'standard_user',
      interestSurveyCompleted: row.interestSurveyCompletedAt != null,
      interestSurveyRequired: row.interestSurveyRequired,
    };
  }

  private async loadManagedOrganization(
    userId: string,
    accountKind: SessionUser['accountKind'],
  ): Promise<ManagedOrganization | null> {
    if (accountKind !== 'business' && accountKind !== 'institution') {
      return null;
    }

    const rows = await this.database.db
      .select({
        publicId: organizations.publicId,
        type: organizations.type,
        legalName: organizations.legalName,
        status: organizations.status,
        rejectionReason: organizations.rejectionReason,
        displayName: organizationProfiles.displayName,
        profilePublicId: organizationProfiles.publicId,
        viewerRole: organizationMemberships.role,
      })
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizations.id, organizationMemberships.organizationId))
      .innerJoin(organizationProfiles, eq(organizationProfiles.organizationId, organizations.id))
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.status, 'active'),
          eq(organizationMemberships.role, 'owner'),
        ),
      )
      .orderBy(organizations.createdAt)
      .limit(1);

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      publicId: row.publicId,
      profilePublicId: row.profilePublicId,
      type: row.type,
      legalName: row.legalName,
      displayName: row.displayName,
      status: row.status,
      rejectionReason: row.rejectionReason,
      viewerRole: row.viewerRole,
    };
  }

  private async loadPremiumEntitlements(userId: string) {
    await this.database.sql`
      update user_premium_subscriptions
      set status = 'expired', updated_at = now()
      where user_id = ${userId} and status = 'active' and expires_at <= now()
    `;
    const settings = (
      await this.database.sql<
        {
          standard_group_creation_limit: number;
          premium_group_creation_limit: number;
          standard_post_media_limit: number;
          premium_post_media_limit: number;
          showcase_enabled?: boolean;
        }[]
      >`
        select standard_group_creation_limit, premium_group_creation_limit,
          standard_post_media_limit, premium_post_media_limit, showcase_enabled
        from premium_entitlement_settings where id = true
      `
    )[0] ?? {
      standard_group_creation_limit: 3,
      premium_group_creation_limit: 10,
      standard_post_media_limit: 4,
      premium_post_media_limit: 4,
      showcase_enabled: true,
    };
    const active = (
      await this.database.sql<{ expires_at: Date | string }[]>`
        select expires_at from user_premium_subscriptions
        where user_id = ${userId} and status = 'active' and expires_at > now()
        limit 1
      `
    )[0];
    const isPremium = Boolean(active);
    return {
      isPremium,
      premiumExpiresAt: active ? iso(active.expires_at) : null,
      groupCreationLimit: isPremium
        ? settings.premium_group_creation_limit
        : settings.standard_group_creation_limit,
      postMediaLimit: isPremium
        ? settings.premium_post_media_limit
        : settings.standard_post_media_limit,
      standardGroupCreationLimit: settings.standard_group_creation_limit,
      premiumGroupCreationLimit: settings.premium_group_creation_limit,
      standardPostMediaLimit: settings.standard_post_media_limit,
      premiumPostMediaLimit: settings.premium_post_media_limit,
      showcaseEnabled: isPremium ? (settings.showcase_enabled ?? true) : false,
      dailyStoryLimit: isPremium ? PREMIUM_DAILY_STORY_LIMIT : STANDARD_DAILY_STORY_LIMIT,
      adFree: isPremium,
    };
  }

  /** Test helper: force-expire a session by rewriting timestamps. */
  async forceExpireSession(sessionId: string): Promise<void> {
    const past = new Date(Date.now() - 60_000);
    await this.database.db
      .update(sessions)
      .set({ expiresAt: past, absoluteExpiresAt: past })
      .where(eq(sessions.id, sessionId));
  }

  async getSessionTokenHash(sessionId: string): Promise<string | null> {
    const rows = await this.database.db
      .select({ tokenHash: sessions.tokenHash })
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);
    return rows[0]?.tokenHash ?? null;
  }

  async countActiveSessions(userId: string): Promise<number> {
    const rows = await this.database.db
      .select({ count: sql<number>`count(*)::int` })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
    return rows[0]?.count ?? 0;
  }
}

const LOCATION_CHANGE_WAIT_MS = 30 * 24 * 60 * 60 * 1000;

function toSessionLocation(row: {
  userId: string;
  provinceId: string;
  districtId: string;
  provinceSlug: string;
  districtSlug: string;
  provinceName: string;
  districtName: string;
  changedAt: Date;
}) {
  const now = new Date();
  const nextChange = new Date(row.changedAt.getTime() + LOCATION_CHANGE_WAIT_MS);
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

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
