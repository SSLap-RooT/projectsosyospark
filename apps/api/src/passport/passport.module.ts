import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SocialModule } from '../social/social.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PassportRepository } from './passport.repository.js';
import { PassportAchievementService } from './passport-achievement.service.js';
import { PassportService } from './passport.service.js';
import { PassportController } from './passport.controller.js';

@Module({
  imports: [AuthModule, SocialModule, NotificationsModule],
  controllers: [PassportController],
  providers: [PassportRepository, PassportAchievementService, PassportService],
  exports: [PassportAchievementService],
})
export class PassportModule {}
