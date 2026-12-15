import { AndroidPolicyController } from './android-policy.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { MobileController, MobileEnabledGuard } from './mobile.controller.js';
import { MobilePushService } from './mobile-push.service.js';
import { FinanceModule } from '../finance/finance.module.js';
import { MobileStoreController } from './store.controller.js';
import { MobileStoreService } from './store.service.js';

@Module({
  imports: [AuthModule, RealtimeModule, FinanceModule],
  controllers: [MobileController, MobileStoreController, AndroidPolicyController],
  providers: [MobileEnabledGuard, MobilePushService, MobileStoreService],
})
export class MobileModule {}
