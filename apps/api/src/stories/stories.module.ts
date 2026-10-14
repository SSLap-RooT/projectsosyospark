import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { PremiumModule } from '../premium/premium.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { StoriesController } from './stories.controller.js';
import { StoriesService } from './stories.service.js';

@Module({
  imports: [
    AuthModule,
    LocationsModule,
    ModerationModule,
    StorageModule,
    RealtimeModule,
    PremiumModule,
  ],
  controllers: [StoriesController],
  providers: [StoriesService],
})
export class StoriesModule {}
