import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CampaignsModule } from '../campaigns/campaigns.module.js';
import { EventsModule } from '../events/events.module.js';
import { GroupsModule } from '../groups/groups.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { SavedController } from './saved.controller.js';
import { SavedService } from './saved.service.js';

@Module({
  imports: [
    AuthModule,
    LocationsModule,
    PostsModule,
    EventsModule,
    GroupsModule,
    OrganizationsModule,
    CampaignsModule,
  ],
  controllers: [SavedController],
  providers: [SavedService],
  exports: [SavedService],
})
export class SavedModule {}
