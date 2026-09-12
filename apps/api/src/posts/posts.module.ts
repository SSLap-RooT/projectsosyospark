import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { AdsModule } from '../ads/ads.module.js';
import { PremiumModule } from '../premium/premium.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import { FeedController, MentionsController, PostsController } from './posts.controller.js';
import { PostsRepository } from './posts.repository.js';
import { PostsService } from './posts.service.js';
import { StorageModule } from './storage.module.js';

@Module({
  imports: [
    AuthModule,
    LocationsModule,
    PremiumModule,
    AdsModule,
    ModerationModule,
    NotificationsModule,
    RealtimeModule,
    StorageModule,
    BadgesModule,
  ],
  controllers: [PostsController, MentionsController, FeedController],
  providers: [PostsRepository, PostsService],
  exports: [StorageModule, PostsService],
})
export class PostsModule {}
