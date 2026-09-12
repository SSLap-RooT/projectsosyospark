import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { AdminPremiumController, PremiumController } from './premium.controller.js';
import { PremiumService } from './premium.service.js';

@Module({
  imports: [AuthModule, FinanceModule],
  controllers: [PremiumController, AdminPremiumController],
  providers: [PremiumService],
  exports: [PremiumService],
})
export class PremiumModule {}
