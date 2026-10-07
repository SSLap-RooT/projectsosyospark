import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PassportModule } from '../passport/passport.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { SocialModule } from '../social/social.module.js';
import { BadgesModule } from '../badges/badges.module.js';
import { EventHostingService } from '../event-hosting/event-hosting.service.js';
import { FinanceModule } from '../finance/finance.module.js';
import {
  AdminEventCategoriesController,
  AdminEventsController,
  EventsController,
  TicketsController,
} from './events.controller.js';
import { EventsRepository } from './events.repository.js';
import { EventsService } from './events.service.js';

@Module({
  imports: [
    PassportModule,
    AuthModule,
    LocationsModule,
    ModerationModule,
    PostsModule,
    StorageModule,
    SocialModule,
    BadgesModule,
    FinanceModule,
    NotificationsModule,
  ],
  controllers: [
    EventsController,
    TicketsController,
    AdminEventsController,
    AdminEventCategoriesController,
  ],
  providers: [EventsRepository, EventsService, EventHostingService],
  exports: [EventsRepository, EventsService],
})
export class EventsModule {}
