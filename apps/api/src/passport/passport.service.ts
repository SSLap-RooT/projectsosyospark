import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { PassportResponse, PassportVisibility } from '@sosyospark/contracts';
import { avatarUrl } from '../auth/avatar-url.js';
import { badgeIconUrl } from '../badges/badge-icon-url.js';
import { SocialRepository } from '../social/social.repository.js';
import { PassportRepository } from './passport.repository.js';

export function canReadPassport(input: {
  owner: boolean;
  visibility: PassportVisibility;
  superAdmin: boolean;
  friends: boolean;
  blocked: boolean;
}) {
  if (input.owner) return true;
  if (input.blocked) return false;
  return (
    input.superAdmin ||
    input.visibility === 'public' ||
    (input.visibility === 'friends' && input.friends)
  );
}

@Injectable()
export class PassportService {
  constructor(
    @Inject(PassportRepository) private readonly repository: PassportRepository,
    @Inject(SocialRepository) private readonly social: SocialRepository,
  ) {}

  async get(
    viewer: { id: string; platformRole: string },
    username: string,
  ): Promise<PassportResponse> {
    const profile = await this.repository.profile(username);
    if (!profile) throw this.notFound();
    const owner = viewer.id === profile.userId;
    const relation = owner
      ? undefined
      : await this.social.relationBetween(viewer.id, profile.userId);
    if (
      !canReadPassport({
        owner,
        visibility: profile.visibility,
        superAdmin: viewer.platformRole === 'super_admin',
        friends: relation?.areFriends ?? false,
        blocked: !!(relation?.blockedByViewer || relation?.blocksViewer),
      })
    )
      throw this.notFound();
    const rows = await this.repository.stamps(profile.userId, owner);
    const [badges, attendance, share] = await Promise.all([
      this.repository.badges(profile.userId),
      owner ? this.repository.attendance(profile.userId) : Promise.resolve([]),
      owner ? this.repository.shareState(profile.userId) : Promise.resolve(undefined),
    ]);
    return {
      profile: {
        userId: profile.userId,
        username: profile.username,
        displayName: profile.hideLastName
          ? profile.firstName
          : `${profile.firstName} ${profile.lastName}`,
        avatarUrl: avatarUrl(profile.userId, profile.avatarKey),
        memberSince: new Date(profile.memberSince).toISOString(),
        ...(owner
          ? { birthDate: profile.birthDate, province: profile.province, district: profile.district }
          : {}),
      },
      visibility: profile.visibility,
      isOwner: owner,
      stamps: rows.map((row) => ({
        code: row.code,
        title: row.title,
        description: row.description,
        iconKey: row.iconKey,
        category: row.category,
        earnedAt: row.earnedAt ? new Date(row.earnedAt).toISOString() : null,
      })),
      stats: { earnedStampCount: rows.filter((row) => row.earnedAt).length },
      badges: badges.map((badge) => ({
        slug: badge.slug,
        title: badge.title,
        earnedAt: new Date(badge.earnedAt).toISOString(),
        iconUrl: badgeIconUrl(badge.slug, badge.iconKey),
      })),
      attendance: attendance.map((entry) => ({
        title: entry.title,
        startsAt: new Date(entry.startsAt).toISOString(),
        verifiedAt: new Date(entry.verifiedAt).toISOString(),
        venueName: entry.venueName,
        province: entry.province,
        district: entry.district,
      })),
      ...(owner ? { share } : {}),
    };
  }

  async setVisibility(userId: string, visibility: PassportVisibility) {
    await this.repository.setVisibility(userId, visibility);
    return { visibility };
  }

  private notFound() {
    return new HttpException(
      { code: 'PASSPORT_NOT_FOUND', message: 'Pasaport görüntülenemiyor.' },
      HttpStatus.NOT_FOUND,
    );
  }
}
