import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CampaignsModule } from '../campaigns/campaigns.module.js';
import { EventsModule } from '../events/events.module.js';
import { GroupsModule } from '../groups/groups.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { SocialModule } from '../social/social.module.js';
import { DiscoverController } from './discover.controller.js';
import { DiscoverService } from './discover.service.js';

@Module({
  imports: [
    AuthModule,
    LocationsModule,
    SocialModule,
    EventsModule,
    GroupsModule,
    OrganizationsModule,
    CampaignsModule,
  ],
  controllers: [DiscoverController],
  providers: [DiscoverService],
})
export class DiscoverModule {}
