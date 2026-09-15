import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SocialModule } from '../social/social.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PassportRepository } from './passport.repository.js';
import { PassportAchievementService } from './passport-achievement.service.js';
import { PassportService } from './passport.service.js';
import { PassportController } from './passport.controller.js';
import { PassportShareController } from './passport-share.controller.js';
import { PassportShareService } from './passport-share.service.js';
import { StorageModule } from '../posts/storage.module.js';

@Module({
  imports: [AuthModule, SocialModule, NotificationsModule, StorageModule],
  controllers: [PassportController, PassportShareController],
  providers: [
    PassportRepository,
    PassportAchievementService,
    PassportService,
    PassportShareService,
  ],
  exports: [PassportAchievementService],
})
export class PassportModule {}
