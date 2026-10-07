import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { AdminAdsController, AdsController } from './ads.controller.js';
import { AdsService } from './ads.service.js';
import { ManualAdsController } from './manual-ads.controller.js';
import { ManualAdsService } from './manual-ads.service.js';

@Module({
  imports: [AuthModule, FinanceModule, LocationsModule, StorageModule, NotificationsModule],
  controllers: [AdsController, AdminAdsController, ManualAdsController],
  providers: [AdsService, ManualAdsService],
  exports: [AdsService],
})
export class AdsModule {}
