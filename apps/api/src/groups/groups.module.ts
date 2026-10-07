import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { PremiumModule } from '../premium/premium.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { SocialModule } from '../social/social.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import {
  AdminGroupCategoriesController,
  AdminGroupsController,
  GroupsController,
} from './groups.controller.js';
import { GroupsRepository } from './groups.repository.js';
import { GroupsService } from './groups.service.js';

@Module({
  imports: [
    NotificationsModule,
    AuthModule,
    LocationsModule,
    PostsModule,
    StorageModule,
    PremiumModule,
    ModerationModule,
    SocialModule,
    BadgesModule,
  ],
  controllers: [GroupsController, AdminGroupsController, AdminGroupCategoriesController],
  providers: [GroupsRepository, GroupsService],
  exports: [GroupsRepository, GroupsService],
})
export class GroupsModule {}
