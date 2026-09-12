import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import { SocialController, PeopleController } from './social.controller.js';
import { SocialRepository } from './social.repository.js';
import { SocialService } from './social.service.js';

@Module({
  imports: [AuthModule, NotificationsModule, BadgesModule],
  controllers: [SocialController, PeopleController],
  providers: [SocialRepository, SocialService],
  exports: [SocialRepository, SocialService],
})
export class SocialModule {}
