import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { SystemMessagesModule } from '../system-messages/system-messages.module.js';
import {
  AdminCommunityApplicationsController,
  CommunityApplicationsController,
} from './governance.controller.js';
import { GovernanceRepository } from './governance.repository.js';
import { GovernanceService } from './governance.service.js';

@Module({
  imports: [AuthModule, LocationsModule, ModerationModule, SystemMessagesModule],
  controllers: [CommunityApplicationsController, AdminCommunityApplicationsController],
  providers: [GovernanceRepository, GovernanceService],
  exports: [GovernanceRepository, GovernanceService],
})
export class GovernanceModule {}
