import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { NewsController } from './news.controller.js';
import { NewsRepository } from './news.repository.js';
import { EditorialNewsController } from './editorial-news.controller.js';
import { EditorialNewsService } from './editorial-news.service.js';

@Module({
  imports: [AuthModule, LocationsModule, StorageModule, RealtimeModule],
  controllers: [NewsController, EditorialNewsController],
  providers: [NewsRepository, EditorialNewsService],
})
export class NewsModule {}
