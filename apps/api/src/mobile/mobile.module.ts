import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AndroidPolicyController } from './android-policy.controller.js';
import { MapController, NativeMapGuard } from './map.controller.js';
import { LiveMapService } from './map.service.js';
import { LocationsModule } from '../locations/locations.module.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { MobileController, MobileEnabledGuard } from './mobile.controller.js';
import { MobilePushService } from './mobile-push.service.js';
import { FinanceModule } from '../finance/finance.module.js';
import { MobileStoreController } from './store.controller.js';
import { MobileStoreService } from './store.service.js';

@Module({
  imports: [OrganizationsModule, LocationsModule, AuthModule, RealtimeModule, FinanceModule],
  controllers: [MapController, MobileController, MobileStoreController, AndroidPolicyController],
  providers: [
    LiveMapService,
    NativeMapGuard,
    MobileEnabledGuard,
    MobilePushService,
    MobileStoreService,
  ],
})
export class MobileModule {}
