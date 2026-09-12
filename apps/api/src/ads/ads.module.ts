import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { StorageModule } from '../posts/storage.module.js';
import { AdminAdsController, AdsController } from './ads.controller.js';
import { AdsService } from './ads.service.js';

@Module({
  imports: [AuthModule, FinanceModule, LocationsModule, StorageModule],
  controllers: [AdsController, AdminAdsController],
  providers: [AdsService],
  exports: [AdsService],
})
export class AdsModule {}
