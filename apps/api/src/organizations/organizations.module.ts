import { BusinessLocationService } from './business-location.service.js';
import {
  BusinessLocationController,
  BusinessLocationReviewController,
} from './business-location.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { SystemMessagesModule } from '../system-messages/system-messages.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AnnouncementsService } from './announcements.service.js';
import { BusinessProfileService } from './business-profile.service.js';
import { BoostsService } from './boosts.service.js';
import {
  AdminOrganizationDocumentsController,
  AdminOrganizationsController,
  OrganizationInvitationsController,
  OrganizationsController,
} from './organizations.controller.js';
import { OrganizationsRepository } from './organizations.repository.js';
import { OrganizationsService } from './organizations.service.js';
import { PublicBusinessCatalogController } from './public-business-catalog.controller.js';

@Module({
  imports: [
    AuthModule,
    LocationsModule,
    PostsModule,
    ModerationModule,
    SystemMessagesModule,
    NotificationsModule,
  ],
  controllers: [
    BusinessLocationController,
    BusinessLocationReviewController,
    PublicBusinessCatalogController,
    OrganizationsController,
    OrganizationInvitationsController,
    AdminOrganizationsController,
    AdminOrganizationDocumentsController,
  ],
  providers: [
    BusinessLocationService,
    OrganizationsRepository,
    OrganizationsService,
    AnnouncementsService,
    BusinessProfileService,
    BoostsService,
  ],
  exports: [BusinessLocationService, OrganizationsRepository, OrganizationsService],
})
export class OrganizationsModule {}
