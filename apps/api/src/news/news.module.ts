import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { NewsController } from './news.controller.js';
import { NewsRepository } from './news.repository.js';

@Module({
  imports: [AuthModule, LocationsModule, StorageModule, RealtimeModule],
  controllers: [NewsController],
  providers: [NewsRepository],
})
export class NewsModule {}
