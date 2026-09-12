import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ChatSafetyModule } from '../chat-safety/chat-safety.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { PremiumModule } from '../premium/premium.module.js';
import { ShowcaseConversationService } from './showcase-conversation.service.js';
import { ShowcaseController } from './showcase.controller.js';
import { ShowcaseService } from './showcase.service.js';

@Module({
  imports: [
    AuthModule,
    LocationsModule,
    StorageModule,
    PremiumModule,
    ModerationModule,
    ChatSafetyModule,
    NotificationsModule,
  ],
  controllers: [ShowcaseController],
  providers: [ShowcaseService, ShowcaseConversationService],
  exports: [ShowcaseService, ShowcaseConversationService],
})
export class ShowcaseModule {}
