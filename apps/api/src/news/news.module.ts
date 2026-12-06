import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { NewsController } from './news.controller.js';
import { NewsRepository } from './news.repository.js';
import { EditorialAgentsController } from './editorial-agents.controller.js';
import { EditorialAgentsService } from './editorial-agents.service.js';
import { EditorialAutomationService } from './editorial-automation.service.js';
import { EditorialNewsController } from './editorial-news.controller.js';
import { EditorialNewsService } from './editorial-news.service.js';
import { EditorialSettingsService } from './editorial-settings.service.js';
import { PublicNewsController } from './public-news.controller.js';
import { PublicNewsService } from './public-news.service.js';

@Module({
  imports: [AuthModule, LocationsModule, StorageModule, RealtimeModule],
  controllers: [
    NewsController,
    EditorialNewsController,
    EditorialAgentsController,
    PublicNewsController,
  ],
  providers: [
    NewsRepository,
    EditorialNewsService,
    EditorialSettingsService,
    EditorialAgentsService,
    EditorialAutomationService,
    PublicNewsService,
  ],
})
export class NewsModule {}
