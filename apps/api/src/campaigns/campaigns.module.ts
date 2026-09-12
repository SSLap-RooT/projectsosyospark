import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { SystemMessagesModule } from '../system-messages/system-messages.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import { AdminCampaignsController, CampaignsController } from './campaigns.controller.js';
import { CampaignsService } from './campaigns.service.js';

@Module({
  imports: [AuthModule, LocationsModule, StorageModule, SystemMessagesModule, BadgesModule],
  controllers: [CampaignsController, AdminCampaignsController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
