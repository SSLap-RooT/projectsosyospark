import { RealtimeModule } from '../realtime/realtime.module.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import {
  AdminController,
  AdminModerationController,
  AppealsController,
  ReportsController,
} from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';
import { BadgesModule } from '../badges/badges.module.js';
import { PremiumModule } from '../premium/premium.module.js';
import { SystemMessagesModule } from '../system-messages/system-messages.module.js';
import { PostsRepository } from '../posts/posts.repository.js';
import { StorageModule } from '../posts/storage.module.js';

@Module({
  imports: [
    AuthModule,
    RealtimeModule,
    LocationsModule,
    PremiumModule,
    SystemMessagesModule,
    BadgesModule,
    StorageModule,
  ],
  controllers: [
    ReportsController,
    AppealsController,
    AdminController,
    AdminModerationController,
    AdminUsersController,
  ],
  providers: [ModerationService, AdminUsersService, PostsRepository],
  exports: [ModerationService],
})
export class ModerationModule {}
