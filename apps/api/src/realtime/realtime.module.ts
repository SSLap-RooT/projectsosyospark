import { PresenceService } from './presence.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeService } from './realtime.service.js';

@Module({
  imports: [AuthModule, LocationsModule],
  controllers: [RealtimeController],
  providers: [RealtimeService, PresenceService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
