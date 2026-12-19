import { ShopierService } from './shopier.service.js';
import { ShopierAdminController, ShopierCheckoutController } from './shopier.controller.js';
import { Module } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { AuthModule } from '../auth/auth.module.js';
import type { AppLogger } from '../logging/logger.js';
import { API_ENV, APP_LOGGER, DATABASE_CLIENT } from '../tokens.js';
import type { DatabaseClient } from '@sosyospark/database';
import { DirectPurchasesService } from './direct-purchases.service.js';
import {
  DirectPurchasesController,
  ParticipationRightsController,
} from './direct-purchases.controller.js';
import {
  AdminFinanceController,
  PaymentCallbacksController,
  PaymentWebhooksController,
} from './finance.controller.js';
import { FinanceService, FinancialLedgerService } from './finance.service.js';
import { IyzicoProvider } from './iyzico-provider.js';

@Module({
  imports: [AuthModule],
  controllers: [
    ShopierAdminController,
    ShopierCheckoutController,
    DirectPurchasesController,
    ParticipationRightsController,
    PaymentCallbacksController,
    PaymentWebhooksController,
    AdminFinanceController,
  ],
  providers: [
    ShopierService,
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
    {
      provide: DirectPurchasesService,
      inject: [DATABASE_CLIENT, API_ENV, FinancialLedgerService, IyzicoProvider],
      useFactory: (
        db: DatabaseClient,
        env: ApiEnv,
        ledger: FinancialLedgerService,
        iyzico: IyzicoProvider,
      ) => new DirectPurchasesService(db, env, ledger, iyzico),
    },
  ],
  exports: [FinancialLedgerService, FinanceService, ShopierService],
})
export class FinanceModule {}
