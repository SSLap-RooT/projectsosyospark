import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SystemMessagesController } from './system-messages.controller.js';
import { SystemMessagesService } from './system-messages.service.js';

@Module({
  imports: [AuthModule, RealtimeModule],
  controllers: [SystemMessagesController],
  providers: [SystemMessagesService],
  exports: [SystemMessagesService],
})
export class SystemMessagesModule {}
