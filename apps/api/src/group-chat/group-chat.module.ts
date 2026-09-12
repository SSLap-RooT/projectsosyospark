import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { ChatSafetyModule } from '../chat-safety/chat-safety.module.js';
import { GroupChatController } from './group-chat.controller.js';
import { GroupChatService } from './group-chat.service.js';

@Module({
  imports: [AuthModule, ModerationModule, RealtimeModule, ChatSafetyModule],
  controllers: [GroupChatController],
  providers: [GroupChatService],
  exports: [GroupChatService],
})
export class GroupChatModule {}
