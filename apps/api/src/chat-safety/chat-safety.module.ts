import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { AdminChatRulesController } from './chat-safety.controller.js';
import { ChatSafetyService } from './chat-safety.service.js';

@Module({
  imports: [AuthModule, LocationsModule],
  controllers: [AdminChatRulesController],
  providers: [ChatSafetyService],
  exports: [ChatSafetyService],
})
export class ChatSafetyModule {}
