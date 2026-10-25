import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { publicPassportResponseSchema } from '@sosyospark/contracts';
import { badgeIconUrl } from '../badges/badge-icon-url.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { isMissingPassportShareColumn, PassportRepository } from './passport.repository.js';

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class PassportShareService {
  constructor(
    @Inject(PassportRepository) private readonly repository: PassportRepository,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
  ) {}

  async setShare(userId: string, enabled: boolean) {
    try {
      const result = await this.repository.setShare(userId, enabled);
      if (!result) throw this.notFound();
      return result;
    } catch (error) {
      if (!isMissingPassportShareColumn(error)) throw error;
      throw new HttpException(
        {
          code: 'PASSPORT_SHARE_UNAVAILABLE',
          message: 'Pasaport paylaşımı şu anda kullanılamıyor.',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  private async profile(shareId: string) {
    if (!uuidV4.test(shareId)) throw this.notFound();
    const profile = await this.repository.sharedProfile(shareId);
    if (!profile) throw this.notFound();
    return profile;
  }

  async get(shareId: string) {
    const profile = await this.profile(shareId);
    const [badges, attendance] = await Promise.all([
      this.repository.badges(profile.userId),
      this.repository.attendance(profile.userId),
    ]);
    // Açık allowlist. Raw UUID avatar URL'sinde bile dışarı çıkmaz.
    return publicPassportResponseSchema.parse({
      profile: {
        displayName: profile.displayName,
        memberSince: new Date(profile.memberSince).toISOString(),
        avatarUrl: profile.avatarKey ? `/api/v1/passport/share/${shareId}/avatar` : null,
      },
      badges: badges.map((badge) => ({
        slug: badge.slug,
        title: badge.title,
        earnedAt: new Date(badge.earnedAt).toISOString(),
        iconUrl: badgeIconUrl(
          badge.slug,
          badge.iconKey,
          `/api/v1/passport/share/${shareId}/badges`,
        ),
      })),
      attendance: attendance.map((entry) => ({
        title: entry.shareDetails ? entry.title : 'Doğrulanmış etkinlik katılımı',
        startsAt: new Date(entry.startsAt).toISOString(),
        verifiedAt: new Date(entry.verifiedAt).toISOString(),
        venueName: null,
        province: entry.shareDetails ? entry.province : null,
        district: null,
      })),
    });
  }

  async media(shareId: string, badgeSlug?: string) {
    const profile = await this.profile(shareId);
    const key =
      badgeSlug === undefined
        ? profile.avatarKey
        : (await this.repository.badges(profile.userId)).find((badge) => badge.slug === badgeSlug)
            ?.iconKey;
    if (!key) throw this.notFound();
    try {
      return await this.storage.getObject(key);
    } catch {
      throw this.notFound();
    }
  }

  private notFound() {
    return new HttpException(
      { code: 'PASSPORT_NOT_FOUND', message: 'Pasaport görüntülenemiyor.' },
      HttpStatus.NOT_FOUND,
    );
  }
}
