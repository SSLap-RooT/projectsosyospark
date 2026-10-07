import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { AdminEventHostingController, EventHostingController } from './event-hosting.controller.js';
import { EventHostingService } from './event-hosting.service.js';

@Module({
  imports: [AuthModule, FinanceModule, LocationsModule, NotificationsModule],
  controllers: [EventHostingController, AdminEventHostingController],
  providers: [EventHostingService],
  exports: [EventHostingService],
})
export class EventHostingModule {}
