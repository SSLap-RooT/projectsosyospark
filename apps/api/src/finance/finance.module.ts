import { Module } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { AuthModule } from '../auth/auth.module.js';
import type { AppLogger } from '../logging/logger.js';
import { API_ENV, APP_LOGGER } from '../tokens.js';
import {
  AdminFinanceController,
  OrganizationWalletController,
  PaymentCallbacksController,
  PaymentWebhooksController,
  WalletController,
} from './finance.controller.js';
import { FinanceService, FinancialLedgerService } from './finance.service.js';
import { IyzicoProvider } from './iyzico-provider.js';

@Module({
  imports: [AuthModule],
  controllers: [
    WalletController,
    OrganizationWalletController,
    PaymentCallbacksController,
    PaymentWebhooksController,
    AdminFinanceController,
  ],
  providers: [
    FinancialLedgerService,
    {
      provide: IyzicoProvider,
      inject: [API_ENV, APP_LOGGER],
      useFactory: (env: ApiEnv, logger: AppLogger) =>
        new IyzicoProvider(
          {
            apiKey: env.IYZICO_API_KEY,
            secretKey: env.IYZICO_SECRET_KEY,
            baseUrl: env.IYZICO_BASE_URL,
          },
          undefined,
          logger,
        ),
    },
    FinanceService,
  ],
  exports: [FinancialLedgerService, FinanceService],
})
export class FinanceModule {}
