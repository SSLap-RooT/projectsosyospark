import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { SystemMessagesModule } from '../system-messages/system-messages.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AdminCampaignsController, CampaignsController } from './campaigns.controller.js';
import { CampaignsService } from './campaigns.service.js';

@Module({
  imports: [
    AuthModule,
    LocationsModule,
    StorageModule,
    SystemMessagesModule,
    BadgesModule,
    NotificationsModule,
    ModerationModule,
  ],
  controllers: [CampaignsController, AdminCampaignsController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
