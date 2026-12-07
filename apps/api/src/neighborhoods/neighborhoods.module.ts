import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import {
  NeighborhoodController,
  AdminNeighborhoodController,
  PublicWeeklyController,
} from './neighborhoods.controller.js';
import { NeighborhoodsService } from './neighborhoods.service.js';
import { WeeklyService } from './weekly.service.js';
@Module({
  imports: [AuthModule, LocationsModule, ModerationModule],
  providers: [NeighborhoodsService, WeeklyService],
  controllers: [NeighborhoodController, AdminNeighborhoodController, PublicWeeklyController],
})
export class NeighborhoodsModule {}
