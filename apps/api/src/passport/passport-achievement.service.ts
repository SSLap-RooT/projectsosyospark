import { Inject, Injectable, Logger } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PassportRepository } from './passport.repository.js';

@Injectable()
export class PassportAchievementService {
  private readonly logger = new Logger(PassportAchievementService.name);
  constructor(
    @Inject(PassportRepository) private readonly repository: PassportRepository,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async sync(userId: string, options: { dryRun?: boolean; notify?: boolean } = {}) {
    const awarded = await this.repository.sync(userId, options.dryRun ?? false);
    if (!options.dryRun && options.notify !== false) {
      for (const stamp of awarded) {
        try {
          await this.notifications.create({
            recipientUserId: userId,
            type: 'system_message',
            metadata: {
              subject: 'Yeni Sosyal Pasaport damgası kazandın',
              body: stamp.title,
              senderLabel: 'SosyoSpark',
              ctaPath: '/pasaport',
            },
            dedupeKey: `passport:${stamp.definitionId}`,
          });
        } catch {
          this.logger.warn('Pasaport bildirimi gönderilemedi; kazanım korunuyor.');
        }
      }
    }
    return awarded;
  }

  // Called only after committed business actions. Never propagate an award failure.
  async syncSafely(userId: string) {
    try {
      await this.sync(userId);
    } catch {
      this.logger.warn('Pasaport eşitlemesi ertelendi; backfill ile tamamlanabilir.');
    }
  }
}
