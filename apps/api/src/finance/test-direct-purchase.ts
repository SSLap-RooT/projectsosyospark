import { randomUUID } from 'node:crypto';
import type { DatabaseClient } from '@sosyospark/database';
import type { DirectPurchase } from '@sosyospark/contracts/finance';
import { DirectPurchasesService } from './direct-purchases.service.js';
import { FinancialLedgerService } from './finance.service.js';
import type { IyzicoBuyer, IyzicoProvider, IyzicoVerifiedPayment } from './iyzico-provider.js';

type WithoutBuyer<T> = T extends unknown ? Omit<T, 'iyzicoBuyer'> : never;
export type TestPurchaseProduct = WithoutBuyer<DirectPurchase>;

// Mock only the external checkout provider. Pricing, authorization, settlement,
// ledger entries and credit movements use the real services and PostgreSQL.
export function directPurchaseFixture(db: DatabaseClient) {
  const provider = {
    initialize: async (input: { intentPublicId: string }) => ({
      token: `fixture:${input.intentPublicId}`,
      paymentPageUrl: `https://sandbox-cpp.iyzipay.com/pay/${input.intentPublicId}`,
    }),
  } as unknown as IyzicoProvider;
  const service = new DirectPurchasesService(
    db,
    { APP_ORIGIN: 'http://127.0.0.1:3000' } as never,
    new FinancialLedgerService(db),
    provider,
  );
  const buyer: IyzicoBuyer = {
    id: randomUUID(),
    name: 'Test',
    surname: 'Buyer',
    identityNumber: '11111111111',
    email: 'buyer@example.test',
    gsmNumber: '+905551112233',
    registrationAddress: 'Test billing address',
    city: 'Antalya',
    country: 'Turkey',
    ip: '127.0.0.1',
    registrationDate: '2026-01-01 00:00:00',
  };
  const supplement = {
    identityNumber: buyer.identityNumber,
    gsmNumber: buyer.gsmNumber,
    registrationAddress: buyer.registrationAddress,
  };
  let previous: { enabled: boolean; environment: string } | undefined;
  return {
    service,
    buyer,
    supplement,
    async setup() {
      [previous] = await db.sql<{ enabled: boolean; environment: string }[]>`
        select enabled, environment from payment_provider_configs where provider = 'iyzico'`;
      await db.sql`insert into payment_provider_configs(provider, enabled, environment)
        values ('iyzico', true, 'test') on conflict (provider) do update set enabled = true, environment = 'test'`;
    },
    async restore() {
      if (previous)
        await db.sql`update payment_provider_configs set enabled = ${previous.enabled},
        environment = ${previous.environment} where provider = 'iyzico'`;
      else
        await db.sql`update payment_provider_configs set enabled = false where provider = 'iyzico'`;
    },
    async prepare(userId: string, product: TestPurchaseProduct) {
      const purchase = await service.create(
        userId,
        { ...product, iyzicoBuyer: supplement } as DirectPurchase,
        buyer,
      );
      const verified: IyzicoVerifiedPayment = {
        providerEventId: `fixture:${purchase.publicId}`,
        providerReference: `fixture:${purchase.publicId}`,
        paymentId: `payment:${purchase.publicId}`,
        status: 'succeeded',
        amountKurus: purchase.amountKurus,
        currency: 'TRY',
        conversationId: purchase.publicId,
        basketId: `purchase:${purchase.publicId}`,
      };
      return {
        purchase,
        verified,
        settle: () => db.sql.begin((sql) => service.settle(sql, verified)),
      };
    },
    async credits(userId: string, profilePublicId: string, quantity: 1 | 3 | 5 | 10 = 10) {
      const result = await this.prepare(userId, {
        purpose: 'participation_purchase',
        organizationProfilePublicId: profilePublicId,
        quantity,
        idempotencyKey: randomUUID(),
      });
      await result.settle();
      return result;
    },
  };
}
