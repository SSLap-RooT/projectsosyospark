import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SocialModule } from '../social/social.module.js';
import { SystemMessagesModule } from '../system-messages/system-messages.module.js';
import { ChatSafetyModule } from '../chat-safety/chat-safety.module.js';
import { MessagingController } from './messaging.controller.js';
import { MessagingService } from './messaging.service.js';

@Module({
  imports: [
    AuthModule,
    SocialModule,
    ModerationModule,
    RealtimeModule,
    SystemMessagesModule,
    ChatSafetyModule,
  ],
  controllers: [MessagingController],
  providers: [MessagingService],
  exports: [MessagingService],
})
export class MessagingModule {}
