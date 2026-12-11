import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { MobileController, MobileEnabledGuard } from './mobile.controller.js';
import { MobilePushService } from './mobile-push.service.js';

@Module({
  imports: [AuthModule, RealtimeModule],
  controllers: [MobileController],
  providers: [MobileEnabledGuard, MobilePushService],
})
export class MobileModule {}
