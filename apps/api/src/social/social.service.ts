import { coverUrl } from '../auth/cover-url.js';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import type {
  FriendRequest,
  FriendRequestsResponse,
  FriendsResponse,
  FriendshipStatus,
  PersonSocialContext,
  PublicUserProfile,
  UserSummary,
} from '@sosyospark/contracts';
import { avatarUrl } from '../auth/avatar-url.js';
import { normalizeUsername } from '../auth/lib/normalize-username.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { BadgesService } from '../badges/badges.service.js';
import {
  matchSocialProfiles,
  type SocialProfileInterest,
} from '../recommendations/social-profile-matching.js';
import {
  SocialRepository,
  type FriendRequestRow,
  type FriendSummaryRow,
  type UserRow,
} from './social.repository.js';

const CURSOR_VERSION = 1;

@Injectable()
export class SocialService {
  constructor(
    @Inject(SocialRepository) private readonly social: SocialRepository,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(BadgesService) private readonly badges: BadgesService,
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
  ) {}

  async getPublicProfile(viewerUserId: string, username: string): Promise<PublicUserProfile> {
    const user = await this.findUser(username);
    const relation =
      user.userId === viewerUserId
        ? null
        : await this.social.relationBetween(viewerUserId, user.userId);
    const blockedByViewer = relation?.blockedByViewer ?? false;
    const blocksViewer = relation?.blocksViewer ?? false;
    const areFriends = relation?.areFriends ?? false;
    const friendshipStatus =
      user.userId === viewerUserId
        ? 'self'
        : blockedByViewer
          ? 'blocked_by_viewer'
          : blocksViewer
            ? 'blocked_viewer'
            : areFriends
              ? 'friends'
              : relation?.incomingRequestId
                ? 'incoming_request'
                : relation?.outgoingRequestId
                  ? 'outgoing_request'
                  : 'none';

    const canSeeFriendCount =
      user.friendListVisibility === 'public' ||
      user.userId === viewerUserId ||
      (user.friendListVisibility === 'friends' && areFriends);
    const friendCount =
      canSeeFriendCount && !blocksViewer ? await this.social.friendCount(user.userId) : null;
    const minimal = blocksViewer;
    const socialContext =
      minimal || user.userId === viewerUserId
        ? null
        : toPersonContext((await this.social.personContexts(viewerUserId, [user.userId]))[0]);

    return {
      username: user.username,
      displayName: displayName(user),
      firstName: user.firstName,
      lastName: user.hideLastName || minimal ? null : user.lastName,
      bio: minimal ? null : user.bio,
      avatar: avatarFor(user),
      coverUrl: minimal ? null : coverUrl(user.userId, user.coverKey),
      memberSince: toIsoString(user.memberSince),
      location:
        minimal || !user.provinceSlug || !user.districtSlug
          ? null
          : {
              provinceSlug: user.provinceSlug,
              provinceName: user.provinceName ?? '',
              districtSlug: user.districtSlug,
              districtName: user.districtName ?? '',
            },
      friendshipStatus,
      outgoingRequestPublicId: relation?.outgoingRequestId ?? null,
      incomingRequestPublicId: relation?.incomingRequestId ?? null,
      viewer: {
        blockedByViewer,
        blocksViewer,
        mutedByViewer: relation?.mutedByViewer ?? false,
      },
      friendCount,
      socialContext,
      badges: minimal ? [] : await this.badges.listForUser(user.userId),
      interests: minimal ? [] : await this.listUserInterests(user.userId),
    };
  }

  private async listUserInterests(userId: string) {
    const rows = await this.database.sql<{ public_id: string; name: string; slug: string }[]>`
      select i.public_id, i.name, i.slug
      from user_interests ui
      join interests i on i.id = ui.interest_id
      where ui.user_id = ${userId} and i.active = true
      order by i.position asc, i.name asc
    `;
    return rows.map((row) => ({
      publicId: row.public_id,
      name: row.name,
      slug: row.slug,
    }));
  }

  async sendFriendRequest(viewerUserId: string, username: string): Promise<FriendRequest | null> {
    const target = await this.findTarget(viewerUserId, username);
    const request = await this.social.createFriendRequest(viewerUserId, target.userId, new Date());
    if (!request) {
      throw socialError('FRIEND_REQUEST_NOT_ALLOWED', HttpStatus.CONFLICT, 'Request not allowed');
    }
    await this.notifications.create({
      recipientUserId: target.userId,
      actorUserId: viewerUserId,
      type: 'friend_request_received',
      entityType: 'user',
      entityPublicId: viewerUserId,
      metadata: { requestId: request.publicId },
      dedupeKey: `friend_request_received:${request.publicId}`,
    });
    return toFriendRequest(request);
  }

  async cancelRequest(viewerUserId: string, publicId: string): Promise<void> {
    const ok = await this.social.cancelRequest(viewerUserId, publicId, new Date());
    if (!ok) throw socialNotFound();
  }

  async acceptRequest(viewerUserId: string, publicId: string): Promise<void> {
    const request = await this.social.findRequestByPublicId(publicId);
    const ok = await this.social.acceptRequest(viewerUserId, publicId, new Date());
    if (!ok) throw socialNotFound();
    if (request) {
      await this.notifications.create({
        recipientUserId: request.requesterUserId,
        actorUserId: viewerUserId,
        type: 'friend_request_accepted',
        entityType: 'user',
        entityPublicId: viewerUserId,
        dedupeKey: `friend_request_accepted:${publicId}`,
      });
      await Promise.all([
        this.badges.evaluateAfterFriendship(viewerUserId),
        this.badges.evaluateAfterFriendship(request.requesterUserId),
      ]);
    }
  }

  async rejectRequest(viewerUserId: string, publicId: string): Promise<void> {
    const ok = await this.social.rejectRequest(viewerUserId, publicId, new Date());
    if (!ok) throw socialNotFound();
  }

  async removeFriend(viewerUserId: string, username: string): Promise<void> {
    const target = await this.findUser(username);
    await this.social.removeFriend(viewerUserId, target.userId);
  }

  async blockUser(viewerUserId: string, username: string): Promise<void> {
    const target = await this.findTarget(viewerUserId, username);
    await this.assertNotBlockedByTarget(viewerUserId, target.userId);
    await this.social.blockUser(viewerUserId, target.userId, new Date());
  }

  async unblockUser(viewerUserId: string, username: string): Promise<void> {
    const target = await this.findUser(username);
    await this.social.unblockUser(viewerUserId, target.userId);
  }

  async muteUser(viewerUserId: string, username: string): Promise<void> {
    const target = await this.findTarget(viewerUserId, username);
    await this.assertNotBlockedByTarget(viewerUserId, target.userId);
    await this.social.muteUser(viewerUserId, target.userId, new Date());
  }

  async unmuteUser(viewerUserId: string, username: string): Promise<void> {
    const target = await this.findUser(username);
    await this.social.unmuteUser(viewerUserId, target.userId);
  }

  async listRequests(
    kind: 'incoming' | 'outgoing',
    viewerUserId: string,
    limit: number,
    cursor?: string,
  ): Promise<FriendRequestsResponse> {
    const decoded = cursor ? decodeRequestCursor(cursor) : undefined;
    const rows = await this.social.listRequests(kind, viewerUserId, limit + 1, decoded);
    const pageRows = rows.slice(0, limit);
    return {
      requests: pageRows.map(toFriendRequest),
      nextCursor: rows.length > limit ? encodeRequestCursor(pageRows[pageRows.length - 1]) : null,
    };
  }

  async listOwnFriends(
    viewerUserId: string,
    limit: number,
    cursor?: string,
  ): Promise<FriendsResponse> {
    const rows = await this.social.listFriends(viewerUserId, limit + 1, cursor);
    const pageRows = rows.slice(0, limit);
    const contexts = await this.contextByUserId(
      viewerUserId,
      pageRows.map((row) => row.userId),
    );
    return {
      friends: pageRows.map((row) => toSummary(row, contexts.get(row.userId))),
      nextCursor: rows.length > limit ? (pageRows[pageRows.length - 1]?.username ?? null) : null,
    };
  }

  async listUserFriends(
    viewerUserId: string,
    username: string,
    limit: number,
    cursor?: string,
  ): Promise<FriendsResponse> {
    const user = await this.findUser(username);
    const relation =
      user.userId === viewerUserId
        ? { areFriends: true, blocksViewer: false }
        : await this.social.relationBetween(viewerUserId, user.userId);
    const allowed =
      !relation?.blocksViewer &&
      (user.friendListVisibility === 'public' ||
        user.userId === viewerUserId ||
        (user.friendListVisibility === 'friends' && relation?.areFriends));
    if (!allowed) throw socialNotFound();
    const rows = await this.social.listFriends(user.userId, limit + 1, cursor);
    const pageRows = rows.slice(0, limit);
    const contexts = await this.contextByUserId(
      viewerUserId,
      pageRows.map((row) => row.userId),
    );
    return {
      friends: pageRows.map((row) => toSummary(row, contexts.get(row.userId))),
      nextCursor: rows.length > limit ? (pageRows[pageRows.length - 1]?.username ?? null) : null,
    };
  }

  async discover(
    viewerUserId: string,
    filter: 'nearby' | 'same_district' | 'surrounding' | 'same_province' | 'event_coattendees',
    limit: number,
    cursor?: string,
  ) {
    const rows = await this.social.discoverPeople(viewerUserId, filter, limit + 1, cursor);
    const candidateRows = rows.slice(0, limit);
    const userIds = candidateRows.map((row) => row.userId);
    const [relations, contexts, profileRows] = await Promise.all([
      this.social.relationsFor(viewerUserId, userIds),
      this.contextByUserId(viewerUserId, userIds),
      this.social.socialProfileInterests(viewerUserId, userIds),
    ]);
    const relationByUserId = new Map(relations.map((row) => [row.userId, row]));
    const profiles = new Map<string, SocialProfileInterest[]>();
    for (const row of profileRows) {
      const profile = profiles.get(row.userId) ?? [];
      profile.push({
        interestId: row.interestId,
        name: row.interestName,
        scoreMillis: row.scoreMillis,
      });
      profiles.set(row.userId, profile);
    }
    const viewerProfile = profiles.get(viewerUserId) ?? [];
    const matched = candidateRows
      .map((row) => ({
        row,
        match: matchSocialProfiles(viewerProfile, profiles.get(row.userId) ?? []),
      }))
      .sort(
        (left, right) =>
          right.match.similarity - left.match.similarity ||
          (left.row.username < right.row.username
            ? -1
            : left.row.username > right.row.username
              ? 1
              : 0),
      );
    return {
      people: matched.map(({ row, match }) => {
        const relation = relationByUserId.get(row.userId);
        return {
          ...toSummary(row, contexts.get(row.userId)),
          sharedEvent:
            row.sharedEventSlug && row.sharedEventTitle
              ? { slug: row.sharedEventSlug, title: row.sharedEventTitle }
              : null,
          friendshipStatus: friendshipStatusFromRelation(relation),
          incomingRequestPublicId: relation?.incomingRequestId ?? null,
          outgoingRequestPublicId: relation?.outgoingRequestId ?? null,
          compatibility: match.compatibility,
        };
      }),
      nextCursor: rows.length > limit ? (candidateRows.at(-1)?.username ?? null) : null,
    };
  }

  async publicGroups(viewerUserId: string, username: string, limit: number) {
    const user = await this.findUser(username);
    await this.assertNotBlockedByTarget(viewerUserId, user.userId);
    return {
      groups: await this.social.listPublicGroupsForUser(
        viewerUserId,
        normalizeUsername(username),
        limit,
      ),
    };
  }

  async publicEvents(viewerUserId: string, username: string, limit: number) {
    const user = await this.findUser(username);
    await this.assertNotBlockedByTarget(viewerUserId, user.userId);
    return {
      events: (
        await this.social.listPublicEventsForUser(viewerUserId, normalizeUsername(username), limit)
      ).map((event) => ({
        slug: event.slug,
        title: event.title,
        startsAt: toIsoString(event.startsAt),
        attendanceLevel:
          event.attendanceLevel === 'self_present' || event.attendanceLevel === 'verified'
            ? event.attendanceLevel
            : 'none',
      })),
    };
  }

  private async findUser(username: string): Promise<UserRow> {
    const user = await this.social.findUserByUsername(normalizeUsername(username));
    if (!user) throw socialNotFound();
    return user;
  }

  private async findTarget(viewerUserId: string, username: string): Promise<UserRow> {
    const target = await this.findUser(username);
    if (target.userId === viewerUserId) {
      throw socialError(
        'SELF_RELATION_NOT_ALLOWED',
        HttpStatus.BAD_REQUEST,
        'Self relation denied',
      );
    }
    return target;
  }

  private async contextByUserId(viewerUserId: string, userIds: string[]) {
    const rows = await this.social.personContexts(viewerUserId, userIds);
    return new Map(rows.map((row) => [row.userId, toPersonContext(row)]));
  }

  private async assertNotBlockedByTarget(
    viewerUserId: string,
    targetUserId: string,
  ): Promise<void> {
    const relation = await this.social.relationBetween(viewerUserId, targetUserId);
    if (relation?.blocksViewer) {
      throw socialNotFound();
    }
  }
}

function toFriendRequest(row: FriendRequestRow): FriendRequest {
  return {
    publicId: row.publicId,
    status: row.status,
    createdAt: toIsoString(row.createdAt),
    respondedAt: row.respondedAt ? toIsoString(row.respondedAt) : null,
    requester: toSummary({
      username: row.requesterUsername,
      firstName: row.requesterFirstName,
      lastName: row.requesterLastName,
      hideLastName: row.requesterHideLastName,
      avatarKey: row.requesterAvatarKey,
      userId: row.requesterUserId,
      provinceName: row.requesterProvinceName,
      districtName: row.requesterDistrictName,
    }),
    recipient: toSummary({
      username: row.recipientUsername,
      firstName: row.recipientFirstName,
      lastName: row.recipientLastName,
      hideLastName: row.recipientHideLastName,
      avatarKey: row.recipientAvatarKey,
      userId: row.recipientUserId,
      provinceName: row.recipientProvinceName,
      districtName: row.recipientDistrictName,
    }),
  };
}

function toSummary(row: FriendSummaryRow, socialContext?: PersonSocialContext | null): UserSummary {
  const display = row.hideLastName ? row.firstName : `${row.firstName} ${row.lastName}`;
  return {
    username: row.username,
    displayName: display,
    avatar: avatarFor({
      firstName: row.firstName,
      lastName: row.lastName,
      userId: row.userId,
      avatarKey: row.avatarKey,
    }),
    location:
      row.provinceName && row.districtName
        ? { provinceName: row.provinceName, districtName: row.districtName }
        : null,
    ...(socialContext ? { socialContext } : {}),
  };
}

function toPersonContext(
  row:
    | {
        mutualFriendsCount: number;
        sharedGroupsCount: number;
        sharedEventsCount: number;
        sharedEventTitle: string | null;
      }
    | undefined,
): PersonSocialContext | null {
  if (!row) return null;
  return {
    mutualFriendsCount: Number(row.mutualFriendsCount),
    sharedGroupsCount: Number(row.sharedGroupsCount),
    sharedEventsCount: Number(row.sharedEventsCount),
    sharedEventTitle: row.sharedEventTitle,
  };
}

function displayName(user: Pick<UserRow, 'firstName' | 'lastName' | 'hideLastName'>): string {
  if (!user.hideLastName) return `${user.firstName} ${user.lastName}`;
  const trimmed = user.lastName.trim();
  const masked = trimmed
    ? `${trimmed.charAt(0)}${'*'.repeat(Math.max(1, trimmed.length - 1))}`
    : '';
  return `${user.firstName} ${masked}`.trim();
}

function avatarFor(user: Pick<UserRow, 'userId' | 'firstName' | 'lastName' | 'avatarKey'>) {
  return {
    kind: 'placeholder' as const,
    initials: `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toLocaleUpperCase('tr-TR'),
    avatarKey: null,
    avatarUrl: avatarUrl(user.userId, user.avatarKey),
  };
}

function encodeRequestCursor(row: FriendRequestRow | undefined): string | null {
  if (!row) return null;
  return Buffer.from(
    JSON.stringify({
      v: CURSOR_VERSION,
      createdAt: toIsoString(row.createdAt),
      publicId: row.publicId,
    }),
  ).toString('base64url');
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function friendshipStatusFromRelation(relation?: {
  areFriends: boolean;
  blockedByViewer: boolean;
  blocksViewer: boolean;
  outgoingRequestId: string | null;
  incomingRequestId: string | null;
}): FriendshipStatus {
  if (!relation) return 'none';
  if (relation.blockedByViewer) return 'blocked_by_viewer';
  if (relation.blocksViewer) return 'blocked_viewer';
  if (relation.areFriends) return 'friends';
  if (relation.incomingRequestId) return 'incoming_request';
  if (relation.outgoingRequestId) return 'outgoing_request';
  return 'none';
}

function decodeRequestCursor(cursor: string): { createdAt: Date; publicId: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      v?: unknown;
      createdAt?: unknown;
      publicId?: unknown;
    };
    if (
      parsed.v !== CURSOR_VERSION ||
      typeof parsed.createdAt !== 'string' ||
      typeof parsed.publicId !== 'string'
    ) {
      throw new Error('Invalid cursor');
    }
    return { createdAt: new Date(parsed.createdAt), publicId: parsed.publicId };
  } catch {
    throw socialError('SOCIAL_CURSOR_INVALID', HttpStatus.BAD_REQUEST, 'Cursor is invalid');
  }
}

function socialNotFound(): HttpException {
  return socialError('SOCIAL_NOT_FOUND', HttpStatus.NOT_FOUND, 'Not found');
}

function socialError(code: string, status: HttpStatus, message: string): HttpException {
  return new HttpException({ code, message }, status);
}
